// Sello externo con OpenTimestamps: el hash del registro se envía a calendarios públicos que lo
// agrupan en una transacción de Bitcoin. Nosotros no podemos alterar esa fecha.
const O = require('opentimestamps');
const db = require('./db');
const tsa = require('./tsa');
const sign = require('./sign');
const mail = require('./mail');
const settings = require('./settings');

const attestations = (det) => [...det.timestamp.allAttestations().values()];
const bitcoinOf = (det) => attestations(det).find((a) => a instanceof O.Notary.BitcoinBlockHeaderAttestation);
const fromBuf = (buf) => O.DetachedTimestampFile.deserialize(Buffer.from(buf));

async function stamp(entryHashHex) {
  const det = O.DetachedTimestampFile.fromHash(new O.Ops.OpSHA256(), Buffer.from(entryHashHex, 'hex'));
  await O.stamp(det);
  if (!attestations(det).length) throw new Error('ningún calendario aceptó el sello');
  return Buffer.from(det.serializeToBytes());
}

// Intenta completar la prueba con la confirmación de Bitcoin
async function upgrade(buf) {
  const det = fromBuf(buf);
  let changed = false;
  try { changed = await O.upgrade(det); } catch { /* aún sin confirmar */ }
  const btc = bitcoinOf(det);
  return { buf: Buffer.from(det.serializeToBytes()), changed, height: btc ? btc.height : null };
}

let running = false;
async function runOnce(log = console) {
  if (running) return; running = true;
  try {
    const [fresh] = await db.query("SELECT id, entry_hash FROM registrations WHERE ots IS NULL AND anchor_tries < 20 ORDER BY id LIMIT 20");
    for (const r of fresh) {
      try { await db.query('UPDATE registrations SET ots=?, anchor_at=UTC_TIMESTAMP(), anchor_tries=anchor_tries+1 WHERE id=?', [await stamp(r.entry_hash), r.id]); }
      catch (e) { await db.query('UPDATE registrations SET anchor_tries=anchor_tries+1 WHERE id=?', [r.id]); log.warn('sello falló:', r.id, e.message); }
    }
    await sign.signPending(); await sign.checkpoint();
    const [tfresh] = await db.query('SELECT id, entry_hash FROM registrations WHERE tsr IS NULL AND tsa_tries < 10 ORDER BY id LIMIT 20');
    for (const r of tfresh) {
      try { const s = await tsa.stamp(r.entry_hash); await db.query('UPDATE registrations SET tsr=?, tsa_name=?, tsa_time=?, tsa_tries=tsa_tries+1 WHERE id=?', [s.tsr, s.name, s.time, r.id]); }
      catch (e) { await db.query('UPDATE registrations SET tsa_tries=tsa_tries+1 WHERE id=?', [r.id]); log.warn('sello RFC3161 falló:', r.id, e.message); }
    }
    const [open] = await db.query("SELECT id, ots FROM registrations WHERE ots IS NOT NULL AND anchor_status='pendiente' AND anchor_at < (UTC_TIMESTAMP() - INTERVAL 30 MINUTE) ORDER BY id LIMIT 20");
    for (const r of open) {
      const u = await upgrade(r.ots);
      if (u.height) {
        await db.query("UPDATE registrations SET ots=?, anchor_status='anclado', anchor_ref=? WHERE id=?", [u.buf, 'Bitcoin · bloque ' + u.height, r.id]);
        try {
          const [[n]] = await db.query('SELECT u.email, w.title, g.code, g.anchor_ref FROM registrations g JOIN works w ON w.id=g.work_id JOIN users u ON u.id=g.user_id WHERE g.id=?', [r.id]);
          if (n) await mail.notifyAnchored(settings.pub(await settings.all()), (process.env.BASE_URL || '').replace(/\/$/, ''), n);
        } catch (e) { log.warn('aviso de anclaje:', e.message); }
      }
      else if (u.changed) await db.query('UPDATE registrations SET ots=? WHERE id=?', [u.buf, r.id]);
      await db.query('UPDATE registrations SET anchor_at=UTC_TIMESTAMP() WHERE id=? AND anchor_status=\'pendiente\'', [r.id]);
    }
  } catch (e) { log.warn('anclaje:', e.message); } finally { running = false; }
}
function start() {
  if (process.env.ANCHOR === 'off') return;
  setTimeout(runOnce, 15e3); setInterval(runOnce, 5 * 60e3).unref();
}
module.exports = { stamp, upgrade, runOnce, start };
