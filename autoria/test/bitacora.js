// Bitácora de creación: entradas encadenadas, inmutables, selladas como un registro del libro, y el texto descargable reproduce la huella del certificado
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b'; process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's'; process.env.BASE_URL = 'http://localhost';
const assert = require('assert'); const crypto = require('crypto');
const db = require('../lib/db'); const bit = require('../lib/bitacora'); const { createRegistration } = require('../lib/register');
(async () => {
  const [u] = await db.query("INSERT INTO users (email,name,password_hash,plan_id,plan_until) VALUES (?,?,?,'pro',DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY))", [`bit${Date.now()}@ex.co`, 'Bit', 'x']); const uid = u.insertId;
  const { workId } = await createRegistration({ uid, fileHash: crypto.randomBytes(32).toString('hex'), ctx: { ip: '1.1.1.1' }, file: { filename: 'a.mp3', mime: 'audio/mpeg', size: 1 }, work: { title: 'Obra con IA', type: 'musica' } });
  const [[w]] = await db.query('SELECT * FROM works WHERE id=?', [workId]);
  await assert.rejects(bit.add(w.id, uid, { kind: 'otro', body: 'x' }), /tipo/); await assert.rejects(bit.add(w.id, uid, { kind: 'prompt', body: '   ' }), /contenido/);
  await bit.add(w.id, uid, { kind: 'prompt', tool: 'Claude', body: 'Escribe una letra\r\nsobre el mar' }); await bit.add(w.id, uid, { kind: 'edicion', body: 'Cambié el estribillo' });
  const l = await bit.list(w.id); assert.strictEqual(l.length, 2); assert.strictEqual(l[1].prev_hash, l[0].entry_hash, 'entradas encadenadas'); assert.ok(!l[0].body.includes('\r'), 'saltos de línea normalizados');
  assert.strictEqual(await bit.sealedText(w), null, 'sin sellar no hay texto sellado');
  const code = await bit.seal(w, uid, { ip: '1.1.1.1' });
  const [[rg]] = await db.query('SELECT file_hash FROM registrations WHERE code=?', [code]); const t = await bit.sealedText(w);
  assert.strictEqual(crypto.createHash('sha256').update(t, 'utf8').digest('hex'), rg.file_hash, 'el texto descargable reproduce la huella del certificado');
  assert.ok(t.includes('Obra con IA') && t.includes('Cambié el estribillo'));
  await assert.rejects(bit.seal(w, uid, { ip: '1.1.1.1' }), /No hay entradas nuevas/);
  await bit.add(w.id, uid, { kind: 'nota', body: 'Versión final' }); const c2 = await bit.seal(w, uid, { ip: '1.1.1.1' }); assert.notStrictEqual(c2, code);
  const [[r2]] = await db.query('SELECT file_hash FROM registrations WHERE code=?', [c2]); assert.strictEqual(crypto.createHash('sha256').update(await bit.sealedText(w), 'utf8').digest('hex'), r2.file_hash, 'segundo sello también se reproduce');
  console.log('✔ bitácora: entradas encadenadas, sello y texto verificable'); console.log('\nTODO OK (bitacora)'); process.exit(0);
})().catch((e) => { console.error('✖', e); process.exit(1); });
