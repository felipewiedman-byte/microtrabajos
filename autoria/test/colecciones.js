// Colecciones: crear (con aviso), duplicado, mover obras en lote, no tocar obras ajenas.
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
  const mk = async (tag) => { const c = client(base); const t = await c.csrf(); const email = `c${tag}${Date.now()}@ex.co`; await c.req('POST', '/crear-cuenta', { _csrf: t, name: 'Col ' + tag, email, password: '12345678', acepto: '1' }); const [[u]] = await db.query('SELECT id FROM users WHERE email=?', [email]); return { c, u, t: await c.csrf() }; };
  const a = await mk('a'), b = await mk('b');
  const mkw = async (u, n) => (await db.query("INSERT INTO works (user_id,title,type) VALUES (?,?, 'otro')", [u.id, n]))[0].insertId;
  const w1 = await mkw(a.u, 'W1'), w2 = await mkw(a.u, 'W2'), wb = await mkw(b.u, 'WB');
  await a.c.req('POST', '/colecciones', { _csrf: a.t, name: '' });
  assert.ok((await (await a.c.req('GET', '/panel')).text()).includes('Escribe un nombre'), 'avisa si está vacío');
  await a.c.req('POST', '/colecciones', { _csrf: a.t, name: 'Singles' });
  assert.ok((await (await a.c.req('GET', '/panel')).text()).includes('creada'), 'avisa que se creó');
  await a.c.req('POST', '/colecciones', { _csrf: a.t, name: 'Singles' });
  assert.ok((await (await a.c.req('GET', '/panel')).text()).includes('Ya tienes'), 'avisa duplicado');
  const [[col]] = await db.query('SELECT id FROM collections WHERE user_id=? AND name=?', [a.u.id, 'Singles']);
  const mv = await a.c.req('POST', '/colecciones/mover', { _csrf: a.t, collection_id: String(col.id), ids: [String(w1), String(w2), String(wb)] });
  assert.strictEqual(mv.status, 302);
  const [rows] = await db.query('SELECT id, collection_id FROM works WHERE id IN (?,?,?)', [w1, w2, wb]);
  const by = Object.fromEntries(rows.map(r => [r.id, r.collection_id]));
  assert.strictEqual(by[w1], col.id); assert.strictEqual(by[w2], col.id); assert.strictEqual(by[wb], null, 'no toca obras ajenas');
  const bad = await b.c.req('POST', '/colecciones/mover', { _csrf: b.t, collection_id: String(col.id), ids: [String(wb)] });
  assert.strictEqual((await db.query('SELECT collection_id FROM works WHERE id=?', [wb]))[0][0].collection_id, null, 'no usa colección ajena');
  assert.strictEqual((await a.c.req('POST', '/colecciones/mover', { collection_id: '', ids: [String(w1)] })).status, 403, 'CSRF');
  await a.c.req('POST', '/colecciones/mover', { _csrf: a.t, collection_id: '', ids: [String(w1)] });
  assert.strictEqual((await db.query('SELECT collection_id FROM works WHERE id=?', [w1]))[0][0].collection_id, null, 'sacar de colección');
  console.log('TODO OK'); await db.end(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
