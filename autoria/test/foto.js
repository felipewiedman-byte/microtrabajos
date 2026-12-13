// Foto de perfil: valida el formato, la reduce, es privada (solo dueña o admin) y se puede quitar.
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
  const mk = async (tag) => { const c = client(base); const t = await c.csrf(); const email = `f${tag}${Date.now()}@ex.co`; await c.req('POST', '/crear-cuenta', { _csrf: t, name: 'Foto ' + tag, email, password: '12345678', acepto: '1' }); const [[u]] = await db.query('SELECT id FROM users WHERE email=?', [email]); return { c, u, t: await c.csrf() }; };
  const a = await mk('a'), b = await mk('b');
  const png = await sharp({ create: { width: 900, height: 500, channels: 3, background: '#3a7' } }).png().toBuffer();
  const up = (x, body, type = 'image/png', csrf = x.t) => x.c.req('POST', '/cuenta/foto', body, { 'content-type': type, 'x-csrf': csrf });
  assert.strictEqual((await up(a, png, 'image/png', 'malo')).status, 403, 'sin token CSRF válido no sube');
  assert.strictEqual((await up(a, Buffer.from('<?php echo 1;'), 'image/png')).status, 400, 'un archivo que no es imagen se rechaza');
  assert.strictEqual((await up(a, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'), 'image/svg+xml')).status, 400, 'SVG no se acepta');
  const ok = await up(a, png); assert.strictEqual(ok.status, 200); assert.strictEqual((await ok.json()).v, 1);
  const meta = await sharp(store.get('avatars/' + a.u.id + '.webp').b).metadata(); assert.strictEqual(meta.format, 'webp'); assert.strictEqual(meta.width, 256); assert.strictEqual(meta.height, 256);
  const mine = await a.c.req('GET', '/cuenta/foto/' + a.u.id); assert.strictEqual(mine.status, 200); assert.strictEqual(mine.headers.get('content-type'), 'image/webp'); assert.ok(/private/.test(mine.headers.get('cache-control')));
  assert.strictEqual((await b.c.req('GET', '/cuenta/foto/' + a.u.id)).status, 404, 'otra persona no la ve');
  assert.strictEqual((await fetch(base + '/cuenta/foto/' + a.u.id, { redirect: 'manual' })).status !== 200, true, 'sin sesión no se ve');
  const hdr = await (await a.c.req('GET', '/panel')).text(); assert.ok(hdr.includes('/cuenta/foto/' + a.u.id + '?v=1'), 'el menú muestra la foto');
  await db.query('UPDATE users SET is_admin=1 WHERE id=?', [b.u.id]); dropUserState(b.u.id);
  assert.strictEqual((await b.c.req('GET', '/cuenta/foto/' + a.u.id)).status, 200, 'el admin sí la ve');
  const q = await a.c.req('POST', '/cuenta/foto/quitar', { _csrf: a.t }); assert.strictEqual(q.status, 302); assert.ok(!store.has('avatars/' + a.u.id + '.webp'));
  assert.strictEqual((await a.c.req('GET', '/cuenta/foto/' + a.u.id)).status, 404);
  console.log('TODO OK'); await db.end(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
