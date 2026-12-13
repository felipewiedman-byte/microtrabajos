// Estudio: registrar a nombre de artistas, marca del sello en el certificado y reporte CSV (y que Pro/Gratis no tengan lo de Estudio).
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b'; process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's';
const assert = require('assert'); const sharp = require('sharp'); const { Readable } = require('stream');
const r2 = require('../lib/r2'); const store = new Map();
r2.putBuffer = async (k, b, t) => { store.set(k, { b, t }); }; r2.remove = async (k) => { store.delete(k); };
r2.getObject = async (k) => { const o = store.get(k); if (!o) throw new Error('no'); return { Body: Readable.from([o.b]), ContentType: o.t }; };
const db = require('../lib/db'); const app = require('../server'); const { dropUserState } = require('../lib/util');
function client(base) { let cookie = ''; const req = async (m, p, b, h = {}) => { const r = await fetch(base + p, { method: m, redirect: 'manual', headers: { cookie, ...(b && typeof b === 'object' && !Buffer.isBuffer(b) ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...h }, body: b ? (Buffer.isBuffer(b) ? b : new URLSearchParams(b).toString()) : undefined }); const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; '); return r; };
  return { req, csrf: async () => (await (await req('GET', '/')).text()).match(/name="csrf" content="([0-9a-f]+)"/)[1] }; }
(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port;
  const mk = async (tag, plan) => { const c = client(base); const t = await c.csrf(); const email = `e${tag}${Date.now()}@ex.co`; await c.req('POST', '/crear-cuenta', { _csrf: t, name: 'Sello ' + tag, email, password: '12345678', acepto: '1' }); const [[u]] = await db.query('SELECT id FROM users WHERE email=?', [email]); await db.query("UPDATE users SET plan_id=?, plan_until=DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY) WHERE id=?", [plan, u.id]); dropUserState(u.id); return { c, u, t: await c.csrf() }; };
  const E = await mk('est', 'estudio'), P = await mk('pro', 'pro');
  const png = await sharp({ create: { width: 900, height: 400, channels: 4, background: '#3a7' } }).png().toBuffer();
  const up = (x, body, csrf = x.t) => x.c.req('POST', '/cuenta/marca', body, { 'content-type': 'image/png', 'x-csrf': csrf });
  // Marca: solo planes con la función
  assert.strictEqual((await up(P, png)).status, 403, 'Pro no tiene marca');
  assert.strictEqual((await up(E, png, 'malo')).status, 403, 'sin CSRF no sube');
  assert.strictEqual((await up(E, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).status, 400, 'SVG no se acepta');
  assert.strictEqual((await up(E, png)).status, 200); const m = await sharp(store.get('brands/' + E.u.id + '.png').b).metadata(); assert.ok(m.width <= 600 && m.height <= 240 && m.format === 'png', 'logo reducido a PNG');
  await E.c.req('POST', '/cuenta/marca/nombre', { _csrf: E.t, brand_name: 'Luna Records' });
  await P.c.req('POST', '/cuenta/marca/nombre', { _csrf: P.t, brand_name: 'Intento Pro' });
  assert.strictEqual((await db.query('SELECT brand_name FROM users WHERE id=?', [P.u.id]))[0][0].brand_name, null, 'Pro no guarda marca');
  // Registrar a nombre de un artista (Estudio) y que Pro lo ignore
  const reg = async (x, extra) => { const t = await x.c.csrf(); const h = 'a'.repeat(63) + String(Math.floor(Math.random() * 10)) ; const hash = require('crypto').createHash('sha256').update(String(Math.random())).digest('hex');
    const r = await x.c.req('POST', '/registrar', { _csrf: t, file_hash: hash, filename: 'a.mp3', mime: 'audio/mpeg', size: '10', title: 'Tema ' + Math.random(), type: 'musica', declara: '1', ...extra }); return r; };
  await reg(E, { author_name: 'Luna Rivas' }); await reg(P, { author_name: 'Otra Persona' });
  const [[we]] = await db.query('SELECT w.id, w.author_name, w.brand_name, r.code FROM works w JOIN registrations r ON r.work_id=w.id WHERE w.user_id=? ORDER BY w.id DESC LIMIT 1', [E.u.id]);
  const [[wp]] = await db.query('SELECT w.author_name, w.brand_name FROM works w WHERE w.user_id=? ORDER BY w.id DESC LIMIT 1', [P.u.id]);
  assert.ok(we, 'Estudio registró'); assert.strictEqual(we.author_name, 'Luna Rivas'); assert.strictEqual(we.brand_name, 'Luna Records');
  assert.ok(wp && wp.author_name === null && wp.brand_name === null, 'Pro no puede registrar a nombre de otros ni usar marca');
  // Certificado público: autor, representante, marca y logo
  const cert = await (await fetch(base + '/v/' + we.code)).text();
  assert.ok(cert.includes('Luna Rivas') && cert.includes('Registrado por') && cert.includes('Luna Records'), 'el certificado muestra autor, representante y marca');
  assert.strictEqual((await fetch(base + '/v/' + we.code + '/marca')).status, 200, 'logo del sello público');
  const pdf = await fetch(base + '/v/' + we.code + '/pdf'); assert.strictEqual(pdf.status, 200); assert.ok((await pdf.arrayBuffer()).byteLength > 2000, 'PDF generado con marca');
  // Reporte CSV
  assert.strictEqual((await E.c.req('GET', '/panel/reporte.csv')).status, 200);
  await db.query("UPDATE works SET title='=HYPERLINK(\"x\")' WHERE id=?", [we.id]);
  const csv = await (await E.c.req('GET', '/panel/reporte.csv')).text(); assert.ok(csv.includes("\"'=HYPERLINK"), 'CSV neutraliza fórmulas'); assert.ok(csv.includes('Luna Rivas') && csv.includes(we.code));
  const other = await P.c.req('GET', '/panel/reporte.csv'); assert.strictEqual(other.status, 200, 'Pro sí tiene reporte'); assert.ok(!(await other.text()).includes(we.code), 'no filtra datos de otra cuenta');
  const g = await mk('gr', 'gratis'); assert.strictEqual((await g.c.req('GET', '/panel/reporte.csv')).status, 403, 'Gratis sin reporte');
  console.log('TODO OK'); await db.end(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
