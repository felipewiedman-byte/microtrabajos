// Avisos de anclaje agrupados: pocas obras -> un correo por obra; muchas -> un solo resumen; nada mientras sigan pendientes.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b'; process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's';
const assert = require('assert'); const crypto = require('crypto'); const db = require('../lib/db'); const mail = require('../lib/mail'); const anchor = require('../lib/anchor'); const cr = require('../lib/register').createRegistration;
const ind = [], res = [];
mail.notifyAnchored = async (S, b, r) => { ind.push(r.code); }; mail.notifyAnchoredResumen = async (S, b, x) => { res.push(x); };
(async () => {
  const mk = async (tag, n) => { const email = `av${tag}${Date.now()}@ex.co`; await db.query("INSERT INTO users (email,name,password_hash) VALUES (?,?,?)", [email, 'Av', 'x']); const [[u]] = await db.query('SELECT id FROM users WHERE email=?', [email]); const ids = [];
    for (let i = 0; i < n; i++) { const r = await cr({ uid: u.id, work: { title: 'Obra ' + i, type: 'musica' }, file: { filename: 'a.mp3', mime: 'audio/mpeg', size: 1 }, fileHash: crypto.createHash('sha256').update(tag + i + Date.now()).digest('hex') }); ids.push(r.regId || r.id); }
    return { u, ids }; };
  const a = await mk('a', 2), b = await mk('b', 5);
  const [regsA] = await db.query('SELECT id FROM registrations WHERE user_id=?', [a.u.id]); const [regsB] = await db.query('SELECT id FROM registrations WHERE user_id=?', [b.u.id]);
  await db.query("UPDATE registrations SET anchor_status='anclado', anchor_mail=0, anchor_at=UTC_TIMESTAMP() WHERE user_id IN (?,?)", [a.u.id, b.u.id]);
  // usuario B con una obra aún pendiente (reciente): se espera, no se manda nada de B
  await db.query("UPDATE registrations SET anchor_status='pendiente', anchor_mail=1, ots=?, anchor_at=UTC_TIMESTAMP() WHERE id=?", [Buffer.from('x'), regsB[0].id]);
  await anchor.avisos();
  assert.strictEqual(ind.length, 2, 'A (2 obras) recibe un correo por obra'); assert.strictEqual(res.length, 0, 'B espera mientras tenga pendientes');
  // B termina: ahora UN solo resumen
  await db.query("UPDATE registrations SET anchor_status='anclado', anchor_mail=0 WHERE id=?", [regsB[0].id]);
  await anchor.avisos();
  assert.strictEqual(res.length, 1, 'un solo resumen'); assert.strictEqual(res[0].n, 5); assert.strictEqual(ind.length, 2, 'B no genera correos individuales');
  await anchor.avisos(); assert.strictEqual(res.length, 1, 'no se repite'); assert.strictEqual(ind.length, 2);
  const [[p]] = await db.query('SELECT COUNT(*) n FROM registrations WHERE user_id IN (?,?) AND anchor_mail=0', [a.u.id, b.u.id]); assert.strictEqual(p.n, 0);
  console.log('TODO OK'); await db.end(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
