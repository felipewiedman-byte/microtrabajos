// Obras públicas: interruptor por obra, ajuste de cuenta, indexación en Google, sitemap y página del autor.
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
  const A = await mk('pa', 'creador'), B = await mk('pb', 'creador');
  const reg = async (x, extra) => { const t = await x.c.csrf(); const hash = require('crypto').createHash('sha256').update(String(Math.random())).digest('hex');
    return x.c.req('POST', '/registrar', { _csrf: t, file_hash: hash, filename: 'a.mp3', mime: 'audio/mpeg', size: '10', title: 'Tema ' + Math.random().toString(36).slice(2, 7), type: 'musica', declara: '1', ...extra }); };
  const last = async (x) => (await db.query('SELECT w.id, w.title, w.is_public, r.code FROM works w JOIN registrations r ON r.work_id=w.id WHERE w.user_id=? ORDER BY w.id DESC LIMIT 1', [x.u.id]))[0][0];
  const robots = async (path) => (await fetch(base + path, { redirect: 'manual' })).headers.get('x-robots-tag');
  const sitemap = async () => (await fetch(base + '/sitemap.xml')).text();
  // Por defecto todo nace privado
  await reg(A, {}); let w1 = await last(A);
  assert.strictEqual(w1.is_public, 0, 'nace privada');
  assert.ok(/noindex/.test(await robots('/v/' + w1.code)), 'privada: Google no la indexa');
  assert.ok(!(await sitemap()).includes('/v/' + w1.code), 'privada: no está en el sitemap');
  assert.strictEqual((await fetch(base + '/autor/' + A.u.id, { redirect: 'manual' })).status, 404, 'sin obras públicas no hay página de autor');
  // Un usuario ajeno no puede cambiarla; sin CSRF tampoco
  assert.strictEqual((await B.c.req('POST', '/obras/' + w1.id + '/publico', { _csrf: B.t, publico: '1' })).status, 404);
  assert.ok((await A.c.req('POST', '/obras/' + w1.id + '/publico', { _csrf: 'malo', publico: '1' })).status >= 400);
  assert.strictEqual((await last(A)).is_public, 0, 'sigue privada');
  // El dueño la hace pública
  const r = await A.c.req('POST', '/obras/' + w1.id + '/publico', { _csrf: A.t, publico: '1' }); assert.ok([302, 303].includes(r.status));
  assert.strictEqual((await last(A)).is_public, 1);
  const rob = await robots('/v/' + w1.code); assert.ok(!rob || !/noindex/.test(rob), 'pública: Google puede indexarla');
  const cert = await (await fetch(base + '/v/' + w1.code)).text(); assert.ok(cert.includes('<title>' + w1.title + ' | '), 'título de Google: obra | autor'); assert.ok(cert.includes('Registro de autoría con huella digital'), 'descripción para Google');
  assert.ok(/noindex/.test(await robots('/v/' + w1.code + '/og.png')), 'los archivos auxiliares siguen sin indexarse');
  const sm = await sitemap(); assert.ok(sm.includes('/v/' + w1.code), 'pública: entra al sitemap'); assert.ok(sm.includes('/autor/' + A.u.id + '-'), 'el autor entra al sitemap');
  // Página del autor: redirige a la dirección canónica y lista solo lo público
  const rd = await fetch(base + '/autor/' + A.u.id, { redirect: 'manual' }); assert.strictEqual(rd.status, 301); const canon = rd.headers.get('location');
  const pg = await fetch(base + canon); assert.strictEqual(pg.status, 200); const html = await pg.text(); assert.ok(html.includes(w1.title) && html.includes('/v/' + w1.code), 'lista la obra pública');
  assert.ok(!/noindex/.test(pg.headers.get('x-robots-tag') || ''), 'la página del autor se indexa');
  await reg(A, {}); const w2 = await last(A); assert.ok(!(await (await fetch(base + canon)).text()).includes(w2.title), 'las privadas no aparecen');
  // Ajuste de cuenta: nuevas públicas
  assert.ok([302, 303].includes((await A.c.req('POST', '/cuenta/publico', { _csrf: A.t, nuevas: '1' })).status));
  await reg(A, {}); assert.strictEqual((await last(A)).is_public, 1, 'la nueva nace pública');
  // Todas privadas / todas públicas
  await A.c.req('POST', '/cuenta/publico/todas', { _csrf: A.t, todas: '0' }); const [[c0]] = await db.query('SELECT SUM(is_public) p FROM works WHERE user_id=?', [A.u.id]); assert.strictEqual(Number(c0.p), 0);
  await A.c.req('POST', '/cuenta/publico/todas', { _csrf: A.t, todas: '1' }); const [[c1]] = await db.query('SELECT COUNT(*) n, SUM(is_public) p FROM works WHERE user_id=?', [A.u.id]); assert.strictEqual(Number(c1.p), Number(c1.n));
  const [[cb]] = await db.query('SELECT COUNT(*) n FROM works WHERE user_id=? AND is_public=1', [B.u.id]); assert.strictEqual(Number(cb.n), 0, 'no toca las obras de otros');
  // Pantallas
  const pan = await (await A.c.req('GET', '/panel')).text(); assert.ok(pan.includes('Pública'));
  const ob = await (await A.c.req('GET', '/obras/' + w1.id)).text(); assert.ok(ob.includes('Visibilidad en Google'));
  const cu = await (await A.c.req('GET', '/cuenta?s=datos')).text(); assert.ok(cu.includes('Visibilidad en Google') && cu.includes('Hacer públicas todas'));
  console.log('TODO OK'); await db.end(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
