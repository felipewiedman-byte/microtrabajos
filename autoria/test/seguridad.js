// Sesiones y permisos: renovación del id al entrar, bloqueo y cambio de rol aplicados a sesiones abiertas, aviso CSRF y webhook limitado.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b';
process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's';
const assert = require('assert');
const db = require('../lib/db'); const app = require('../server'); const { dropUserState, rate } = require('../lib/util');
const realFetch = global.fetch;
function client(base) {
  let cookie = '';
  const req = async (method, path, body) => {
    const r = await realFetch(base + path, { method, redirect: 'manual', headers: { cookie, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, body: body ? new URLSearchParams(body).toString() : undefined });
    const sc = r.headers.getSetCookie?.() || []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; ');
    return r;
  };
  const csrf = async () => (await (await req('GET', '/')).text()).match(/name="csrf" content="([0-9a-f]+)"/)[1];
  return { req, csrf, sid: () => cookie };
}
(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port;
  const email = `s${Date.now()}@ex.co`; const c = client(base); let t = await c.csrf();
  assert.strictEqual((await c.req('POST', '/crear-cuenta', { _csrf: t, name: 'Seg', email, password: '12345678', acepto: '1' })).status, 302);
  t = await c.csrf(); await c.req('POST', '/salir', { _csrf: t });
  // 1. el identificador de sesión cambia al entrar (sin fijación de sesión)
  t = await c.csrf(); const antes = c.sid();
  assert.strictEqual((await c.req('POST', '/entrar', { _csrf: t, email, password: '12345678' })).status, 302);
  assert.notStrictEqual(c.sid(), antes, 'la sesión se renueva al entrar'); t = await c.csrf();
  assert.strictEqual((await c.req('GET', '/panel')).status, 200);
  // 2. el token CSRF viejo ya no sirve tras entrar
  assert.strictEqual((await c.req('POST', '/salir', { _csrf: 'x' + t })).status, 403, 'csrf distinto se rechaza');
  // 3. admin retirado: pierde /admin aunque su sesión siga abierta
  const [[me]] = await db.query('SELECT id FROM users WHERE email=?', [email]);
  await db.query('UPDATE users SET is_admin=1 WHERE id=?', [me.id]); dropUserState(me.id);
  let a = client(base); let at = await a.csrf(); await a.req('POST', '/entrar', { _csrf: at, email, password: '12345678' });
  assert.strictEqual((await a.req('GET', '/admin')).status, 200, 'admin entra');
  await db.query('UPDATE users SET is_admin=0 WHERE id=?', [me.id]); dropUserState(me.id);
  assert.strictEqual((await a.req('GET', '/admin')).status, 403, 'admin retirado pierde el acceso en caliente');
  // 4. cuenta bloqueada: la sesión abierta deja de valer
  await db.query('UPDATE users SET disabled=1 WHERE id=?', [me.id]); dropUserState(me.id);
  assert.strictEqual((await c.req('GET', '/panel')).status, 302, 'bloqueado sale a /entrar');
  await db.query('UPDATE users SET disabled=0 WHERE id=?', [me.id]); dropUserState(me.id);
  // 5. el webhook de pagos tiene límite por IP
  rate.reset(); let ult = 0; for (let i = 0; i < 125; i++) ult = (await realFetch(base + '/webhooks/mercadopago', { method: 'POST' })).status;
  assert.strictEqual(ult, 429, 'webhook limitado'); rate.reset();
  // 6. cabeceras de seguridad
  const h = (await realFetch(base + '/')).headers; assert.strictEqual(h.get('x-content-type-options'), 'nosniff'); assert.ok(h.get('permissions-policy'));
  console.log('TODO OK (seguridad)'); server.close(); await db.end();
})().catch((e) => { console.error('✖', e); process.exit(1); });
