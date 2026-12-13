// Modo real/prueba de Mercado Pago desde Ajustes: cada modo usa sus claves y nunca se mezclan ni se pisan.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b'; process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's';
const assert = require('assert'); const db = require('../lib/db'); const app = require('../server'); const settings = require('../lib/settings'); const { dropUserState } = require('../lib/util');
const realFetch = global.fetch; const llamadas = [];
global.fetch = async (url, o) => {
  if (String(url).startsWith('https://api.mercadopago.com/checkout/preferences')) { llamadas.push(o.headers.Authorization); return new Response(JSON.stringify({ init_point: 'https://mp.test/pagar' }), { status: 201 }); }
  return realFetch(url, o);
};
function client(base) { let cookie = ''; const req = async (m, p, b) => { const r = await realFetch(base + p, { method: m, redirect: 'manual', headers: { cookie, ...(b ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, body: b ? new URLSearchParams(b).toString() : undefined }); const sc = r.headers.getSetCookie?.() || []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; '); return r; };
  return { req, csrf: async () => (await (await req('GET', '/')).text()).match(/name="csrf" content="([0-9a-f]+)"/)[1] }; }
(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port; const c = client(base); let t = await c.csrf();
  const email = `m${Date.now()}@ex.co`; await c.req('POST', '/crear-cuenta', { _csrf: t, name: 'Modo', email, password: '12345678', acepto: '1' });
  const [[u]] = await db.query('SELECT id FROM users WHERE email=?', [email]); await db.query('UPDATE users SET is_admin=1 WHERE id=?', [u.id]); dropUserState(u.id);
  await settings.set('mp_enabled', '1'); await settings.set('mp_public_key', 'APP_USR-real'); await settings.set('mp_access_token', 'APP_USR-token-real'); await settings.set('mp_test_public_key', ''); await settings.set('mp_test_access_token', ''); await settings.set('mp_mode', 'real');
  const pagar = async () => { t = await c.csrf(); return c.req('POST', '/pagar/creador/mercadopago', { _csrf: t }); };
  // real: usa la clave real
  assert.strictEqual((await pagar()).status, 302); assert.strictEqual(llamadas.pop(), 'Bearer APP_USR-token-real', 'modo real usa la clave real');
  // prueba sin claves de prueba: no se cobra ni se llama a Mercado Pago, y jamás cae a la clave real
  await settings.set('mp_mode', 'prueba'); const antes = llamadas.length; const r = await pagar(); assert.strictEqual(r.status, 400, 'prueba sin claves no disponible'); assert.strictEqual(llamadas.length, antes, 'no usa la clave real en modo prueba');
  // prueba con claves de prueba
  await settings.set('mp_test_access_token', 'TEST-token'); await settings.set('mp_test_public_key', 'TEST-pub'); assert.strictEqual((await pagar()).status, 302); assert.strictEqual(llamadas.pop(), 'Bearer TEST-token', 'modo prueba usa la clave de prueba');
  // guardar el formulario de Ajustes en modo prueba no pisa las claves reales
  t = await c.csrf(); const pg = await (await c.req('GET', '/admin/ajustes/pagos')).text(); assert.ok(pg.includes('modo PRUEBA'), 'aviso de modo prueba visible');
  await c.req('POST', '/admin/ajustes/pagos', { _csrf: t, mp_enabled: '1', mp_mode: 'prueba', mp_public_key: 'APP_USR-real', mp_test_public_key: 'TEST-pub', mp_access_token: '', mp_test_access_token: '' });
  const S = await settings.all(); assert.strictEqual(S.mp_public_key, 'APP_USR-real'); assert.strictEqual(S.mp_access_token, 'APP_USR-token-real'); assert.strictEqual(S.mp_test_access_token, 'TEST-token', 'claves intactas al guardar');
  // volver a real
  t = await c.csrf(); await c.req('POST', '/admin/ajustes/pagos', { _csrf: t, mp_enabled: '1', mp_mode: 'real' }); assert.strictEqual((await pagar()).status, 302); assert.strictEqual(llamadas.pop(), 'Bearer APP_USR-token-real', 'de vuelta a real');
  // lo público nunca ve claves ni el modo
  assert.ok(!Object.keys(settings.pub(await settings.all())).some((k) => /^mp_(mode|test|access|public)/.test(k)));
  await settings.set('mp_enabled', '0'); await settings.set('mp_access_token', ''); await settings.set('mp_public_key', '');
  console.log('TODO OK (modo mp)'); server.close(); await db.end();
})().catch((e) => { console.error('✖', e); process.exit(1); });
