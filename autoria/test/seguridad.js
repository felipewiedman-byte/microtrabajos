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
  // 4b. IDOR: otra cuenta no puede ver ni tocar la obra de alguien más
  const { createRegistration } = require('../lib/register');
  const { workId, code } = await createRegistration({ uid: me.id, work: { title: 'Privada', type: 'otro' }, file: { filename: 'a.txt', mime: 'text/plain', size: 1 }, fileHash: 'a'.repeat(64) });
  const em2 = `o${Date.now()}@ex.co`; const o = client(base); let ot = await o.csrf();
  await o.req('POST', '/crear-cuenta', { _csrf: ot, name: 'Otra', email: em2, password: '12345678', acepto: '1' }); ot = await o.csrf();
  for (const [m, u] of [['GET', ''], ['GET', '/archivo'], ['GET', '/bitacora.txt'], ['GET', '/version'], ['POST', '/editar'], ['POST', '/bitacora'], ['POST', '/bitacora/sellar'], ['POST', '/coautores'], ['POST', '/licencia'], ['POST', '/version']]) {
    const r = await o.req(m, '/obras/' + workId + u, m === 'POST' ? { _csrf: ot, title: 'x', texto: 'x' } : undefined);
    assert.ok([403, 404].includes(r.status), `IDOR ${m} /obras/${workId}${u} → ${r.status}`);
  }
  assert.strictEqual((await db.query('SELECT title FROM works WHERE id=?', [workId]))[0][0].title, 'Privada', 'la obra no se modificó');
  const anon = client(base); assert.strictEqual((await anon.req('GET', '/obras/' + workId)).status, 302, 'sin sesión se redirige');
  // 4c. restablecer la contraseña cierra las sesiones abiertas de esa cuenta
  const { killSessions } = require('../lib/util');
  assert.strictEqual((await a.req('GET', '/panel')).status, 200, 'sesión abierta antes');
  await killSessions(me.id); assert.strictEqual((await a.req('GET', '/panel')).status, 302, 'sesión cerrada tras cambio de contraseña');
  const [[otra]] = await db.query('SELECT id FROM users WHERE email=?', [em2]); assert.strictEqual((await o.req('GET', '/panel')).status, 200, 'otra cuenta no se ve afectada'); void otra;
  // 4c2. el admin edita a otro usuario: sin cambiar contraseña NO se le cierra la sesión; con contraseña nueva, sí
  const adm = client(base); let amt = await adm.csrf(); const emA = `a${Date.now()}@ex.co`;
  await adm.req('POST', '/crear-cuenta', { _csrf: amt, name: 'Adm', email: emA, password: '12345678', acepto: '1' });
  const [[ad]] = await db.query('SELECT id FROM users WHERE email=?', [emA]); await db.query('UPDATE users SET is_admin=1 WHERE id=?', [ad.id]); dropUserState(ad.id);
  const vic = client(base); let vt = await vic.csrf(); const emV = `v${Date.now()}@ex.co`;
  await vic.req('POST', '/crear-cuenta', { _csrf: vt, name: 'Vic', email: emV, password: '12345678', acepto: '1' }); const [[vu]] = await db.query('SELECT id FROM users WHERE email=?', [emV]);
  amt = await adm.csrf(); await adm.req('POST', '/admin/usuarios/' + vu.id, { _csrf: amt, plan_id: 'gratis', days: '0' });
  assert.strictEqual((await vic.req('GET', '/panel')).status, 200, 'editar sin contraseña no desloguea al usuario');
  amt = await adm.csrf(); await adm.req('POST', '/admin/usuarios/' + vu.id, { _csrf: amt, plan_id: 'gratis', days: '0', new_password: 'otraclave99' });
  assert.strictEqual((await vic.req('GET', '/panel')).status, 302, 'con contraseña nueva se cierran sus sesiones');
  // 4d. firma del webhook de Mercado Pago: válida, alterada y sin clave configurada
  const { mpSignature } = require('../lib/pagos'); const cr = require('crypto');
  const mk = (secret, id, rid, ts, v1) => ({ get: (n) => ({ 'x-signature': `ts=${ts},v1=${v1 ?? cr.createHmac('sha256', secret).update(`id:${id};request-id:${rid};ts:${ts};`).digest('hex')}`, 'x-request-id': rid })[n.toLowerCase()], query: { 'data.id': id } });
  assert.strictEqual(mpSignature('clave', mk('clave', '123', 'r1', '1700000000')), true, 'firma válida');
  assert.strictEqual(mpSignature('clave', mk('clave', '123', 'r1', '1700000000', 'ab'.repeat(32))), false, 'firma alterada');
  assert.strictEqual(mpSignature('otra', mk('clave', '123', 'r1', '1700000000')), false, 'clave distinta');
  assert.strictEqual(mpSignature('', mk('clave', '123', 'r1', '1700000000')), null, 'sin clave configurada no se valida');
  // 4e. un aviso con firma mala se registra en el log (con datos de diagnóstico, sin la clave) y aun así se responde bien
  await require('../lib/settings').set('mp_webhook_secret', 'clave-de-prueba-123');
  const logs = []; const ow = console.warn; console.warn = (...a) => { logs.push(a.join(' ')); };
  const rw = await realFetch(base + '/webhooks/mercadopago?data.id=999&type=payment', { method: 'POST', headers: { 'x-signature': 'ts=1700000000,v1=' + 'ab'.repeat(32), 'x-request-id': 'r' } });
  console.warn = ow; assert.strictEqual(rw.status, 200, 'aviso con mala firma igual se atiende');
  assert.ok(logs.some((l) => l.includes('no coincide') && l.includes('"v1len":64') && l.includes('"claveLen":19')), 'log de diagnóstico'); assert.ok(!logs.join(' ').includes('clave-de-prueba-123'), 'el log no muestra la clave');
  await require('../lib/settings').set('mp_webhook_secret', '');
  // 5. el webhook de pagos tiene límite por IP
  rate.reset(); let ult = 0; for (let i = 0; i < 125; i++) ult = (await realFetch(base + '/webhooks/mercadopago', { method: 'POST' })).status;
  assert.strictEqual(ult, 429, 'webhook limitado'); rate.reset();
  // 6. cabeceras de seguridad
  const h = (await realFetch(base + '/')).headers; assert.strictEqual(h.get('x-content-type-options'), 'nosniff'); assert.ok(h.get('permissions-policy'));
  // 7. CSP: cabecera con nonce que coincide con el de los scripts en línea; ningún manejador en línea; bots sin sesión
  const r7 = await realFetch(base + '/'); const csp = r7.headers.get('content-security-policy'); const html7 = await r7.text();
  const nonce = /'nonce-([^']+)'/.exec(csp)[1]; assert.ok(/script-src 'self' 'nonce-/.test(csp) && /object-src 'none'/.test(csp));
  const inl = html7.match(/<script(?![^>]*src=)[^>]*>/g) || []; assert.ok(inl.length > 0 && inl.every((x) => x.includes('nonce="' + nonce + '"') || x.includes('ld+json')), 'todo script en línea lleva el nonce de la respuesta');
  assert.ok(!/\son(click|submit|change|load|error)=/i.test(html7), 'sin manejadores en línea');
  const nonce2 = /'nonce-([^']+)'/.exec((await realFetch(base + '/')).headers.get('content-security-policy'))[1]; assert.notStrictEqual(nonce, nonce2, 'el nonce cambia en cada respuesta');
  const antesS = (await db.query('SELECT COUNT(*) n FROM sessions'))[0][0].n;
  const rb = await realFetch(base + '/', { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' } }); await rb.text();
  assert.ok(!rb.headers.get('set-cookie'), 'un robot no recibe cookie'); assert.strictEqual((await db.query('SELECT COUNT(*) n FROM sessions'))[0][0].n, antesS, 'un robot no crea sesión');
  const rh = await realFetch(base + '/', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/120' } }); await rh.text(); assert.ok(rh.headers.get('set-cookie'), 'un visitante normal sí recibe sesión');
  console.log('TODO OK (seguridad)'); server.close(); await db.end();
})().catch((e) => { console.error('✖', e); process.exit(1); });
