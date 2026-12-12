// Firma digital del servicio (Ed25519). Cada registro y cada corte del libro llevan una firma que
// cualquiera puede verificar con la llave pública publicada; la llave privada nunca sale del servidor.
const crypto = require('crypto');
const db = require('./db');
const settings = require('./settings');

let keys = null;
async function getKeys() {
  if (keys) return keys;
  const S = await settings.all(); let priv = S.sign_key;
  if (!priv) {
    const kp = crypto.generateKeyPairSync('ed25519');
    priv = kp.privateKey.export({ type: 'pkcs8', format: 'pem' });
    await settings.set('sign_key', priv);
    await settings.set('sign_pub', kp.publicKey.export({ type: 'spki', format: 'pem' }));
  }
  const privateKey = crypto.createPrivateKey(priv);
  const publicKey = crypto.createPublicKey(privateKey);
  const pem = publicKey.export({ type: 'spki', format: 'pem' });
  const kid = crypto.createHash('sha256').update(pem).digest('hex').slice(0, 16);
  keys = { privateKey, publicKey, pem, kid };
  return keys;
}
const sign = async (msg) => { const k = await getKeys(); return { sig: crypto.sign(null, Buffer.from(msg), k.privateKey).toString('base64'), kid: k.kid }; };
const verify = async (msg, sigB64) => { const k = await getKeys(); return crypto.verify(null, Buffer.from(msg), k.publicKey, Buffer.from(sigB64, 'base64')); };

// Texto exacto que se firma (también se publica en el paquete de evidencia)
const regMessage = (r) => ['autoria:v1', r.code, r.entry_hash, r.file_hash, new Date(r.registered_at).toISOString()].join('|');
const cpMessage = (day, entries, head) => ['autoria:corte:v1', day, entries, head].join('|');

async function signPending(limit = 50, code = null) {
  const [rows] = code ? await db.query('SELECT id, code, entry_hash, file_hash, registered_at FROM registrations WHERE code=? AND sig IS NULL', [code])
    : await db.query('SELECT id, code, entry_hash, file_hash, registered_at FROM registrations WHERE sig IS NULL ORDER BY id LIMIT ?', [limit]);
  for (const r of rows) { const s = await sign(regMessage(r)); await db.query('UPDATE registrations SET sig=?, sig_kid=? WHERE id=?', [s.sig, s.kid, r.id]); }
}

// Un corte firmado por día: cuántos registros hay y cuál es la huella de la cabeza del libro
async function checkpoint() {
  const day = new Date().toISOString().slice(0, 10);
  const [[ex]] = await db.query('SELECT id FROM ledger_checkpoints WHERE day=?', [day]); if (ex) return false;
  const [[head]] = await db.query('SELECT entry_hash FROM registrations ORDER BY id DESC LIMIT 1'); if (!head) return false;
  const [[n]] = await db.query('SELECT COUNT(*) c FROM registrations');
  const s = await sign(cpMessage(day, n.c, head.entry_hash));
  await db.query('INSERT IGNORE INTO ledger_checkpoints (day,entries,head_hash,sig,kid) VALUES (?,?,?,?,?)', [day, n.c, head.entry_hash, s.sig, s.kid]);
  return true;
}
module.exports = { getKeys, sign, verify, regMessage, cpMessage, signPending, checkpoint };
