// Pagos de punta a punta sobre el código real (rutas, webhook, worker de recuperación), con Mercado Pago y PayPal simulados.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b';
process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's'; process.env.BASE_URL = 'http://localhost';
const assert = require('assert');
const db = require('../lib/db'); const app = require('../server'); const settings = require('../lib/settings');
const pagos = require('../lib/pagos');

const realFetch = global.fetch;
const mp = { prefs: {}, pays: {}, down: false };          // preferencias creadas y pagos "en Mercado Pago"
const pp = { orders: {}, n: 0 };                           // órdenes "en PayPal"
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
global.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.startsWith('https://api.mercadopago.com/checkout/preferences')) {
    const b = JSON.parse(o.body); const id = 'pref' + Object.keys(mp.prefs).length; mp.prefs[b.external_reference] = { amount: b.items[0].unit_price };
    return J({ init_point: 'https://mp.test/' + id }, 201);
  }
  if (url.startsWith('https://api.mercadopago.com/v1/payments/search')) {
    const ref = new URL(url).searchParams.get('external_reference');
    return J({ results: Object.entries(mp.pays).filter(([, p]) => p.external_reference === ref).map(([id, p]) => ({ id: Number(id), status: p.status })) });
  }
  if (url.startsWith('https://api.mercadopago.com/v1/payments/')) {
    if (mp.down) return J({ message: 'down' }, 503);
    const p = mp.pays[url.split('/').pop()]; return p ? J(p) : J({ message: 'not found' }, 404);
  }
  if (url.includes('/v1/oauth2/token')) return J({ access_token: 'T' });
  if (url.endsWith('/v2/checkout/orders') && o.method === 'POST') {
    const b = JSON.parse(o.body); const id = 'ORD' + (++pp.n);
    pp.orders[id] = { status: 'CREATED', ref: b.purchase_units[0].reference_id, value: b.purchase_units[0].amount.value, captured: false };
    return J({ id, links: [{ rel: 'approve', href: 'https://pp.test/' + id }] }, 201);
  }
  let m = /\/v2\/checkout\/orders\/(ORD\d+)\/capture$/.exec(url);
  if (m) {
    const od = pp.orders[m[1]];
    if (od.captured) return J({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'ORDER_ALREADY_CAPTURED' }] }, 422);
    if (od.status !== 'APPROVED') return J({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'ORDER_NOT_APPROVED' }] }, 422);
    od.captured = true; od.status = 'COMPLETED'; return J(ppBody(od), 201);
  }
  m = /\/v2\/checkout\/orders\/(ORD\d+)$/.exec(url);
  if (m) { const od = pp.orders[m[1]]; return od ? J(od.status === 'COMPLETED' ? ppBody(od) : { id: m[1], status: od.status }) : J({}, 404); }
  return realFetch(url, o);
};
const ppBody = (od) => ({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ status: 'COMPLETED', amount: { currency_code: 'USD', value: od.paid || od.value } }] } }] });

function client(base) {
  let cookie = '';
  const req = async (method, path, body, headers = {}) => {
    const r = await realFetch(base + path, { method, redirect: 'manual', headers: { cookie, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...headers }, body: body ? new URLSearchParams(body).toString() : undefined });
    const sc = r.headers.getSetCookie?.() || []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; ');
    return r;
  };
  const csrf = async () => (await (await req('GET', '/')).text()).match(/name="csrf" content="([0-9a-f]+)"/)[1];
  return { req, csrf };
}
const DAY = 864e5;
const days = (d) => Math.round((new Date(d) - Date.now()) / DAY);

(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port; const stamp = Date.now();
  await db.query("UPDATE plans SET price=25000, price_usd=6, active=1 WHERE id='creador'");
  await db.query("UPDATE plans SET price=49900, price_usd=12, active=1 WHERE id='pro'");
  await settings.set('mp_enabled', '1'); await settings.set('mp_access_token', 'TEST-x');
  await settings.set('paypal_enabled', '1'); await settings.set('paypal_client_id', 'cid'); await settings.set('paypal_secret', 'sec'); await settings.set('paypal_mode', 'sandbox');

  const mkUser = async (tag) => {
    require('../lib/util').rate.reset();
    const c = client(base); let t = await c.csrf(); const email = `p${tag}${stamp}@ex.co`;
    assert.strictEqual((await c.req('POST', '/crear-cuenta', { _csrf: t, name: 'Pagador ' + tag, email, password: '12345678', acepto: '1' })).status, 302);
    const [[u]] = await db.query('SELECT id FROM users WHERE email=?', [email]); return { c, t: await c.csrf(), id: u.id };
  };
  const plan = async (id) => (await db.query('SELECT plan_id, plan_until FROM users WHERE id=?', [id]))[0][0];
  const payRow = async (id) => (await db.query('SELECT * FROM payments WHERE user_id=? ORDER BY id DESC LIMIT 1', [id]))[0][0];
  const mpStart = async (U, p) => { const r = await U.c.req('POST', `/pagar/${p}/mercadopago`, { _csrf: U.t }); assert.strictEqual(r.status, 302, 'inicia MP ' + p); return payRow(U.id); };
  const hook = (id, q = '') => realFetch(base + '/webhooks/mercadopago' + q, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'payment', data: { id: String(id) } }) });
  let mpid = 9000;
  const mpPay = (row, over = {}) => { const id = ++mpid; mp.pays[id] = { status: 'approved', external_reference: 'AUT-' + row.id, currency_id: 'COP', transaction_amount: Number(row.amount), ...over }; return id; };

  // 1. Mercado Pago: el aviso activa el plan automáticamente, una sola vez
  let U = await mkUser('a'); let row = await mpStart(U, 'creador'); assert.strictEqual(row.status, 'pendiente');
  let id = mpPay(row);
  assert.strictEqual((await hook(id)).status, 200);
  let us = await plan(U.id); assert.strictEqual(us.plan_id, 'creador'); assert.ok(days(us.plan_until) >= 29 && days(us.plan_until) <= 30);
  assert.strictEqual((await payRow(U.id)).status, 'aprobado');
  await hook(id); await hook(id, '?data.id=' + id);
  assert.strictEqual(+new Date((await plan(U.id)).plan_until), +new Date(us.plan_until), 'avisos repetidos no suman días');
  console.log('✔ MP: aviso activa el plan y es idempotente');

  // 2. Avisos simultáneos del mismo pago: se aplica una sola vez
  U = await mkUser('b'); row = await mpStart(U, 'creador'); id = mpPay(row);
  await Promise.all([1, 2, 3, 4, 5, 6].map(() => hook(id)));
  assert.ok(days((await plan(U.id)).plan_until) <= 30, 'seis avisos a la vez = 30 días');
  console.log('✔ MP: avisos simultáneos no duplican');

  // 3. Monto o moneda incorrectos: no se activa
  U = await mkUser('c'); row = await mpStart(U, 'creador');
  await hook(mpPay(row, { transaction_amount: 100 })); await hook(mpPay(row, { currency_id: 'USD' }));
  assert.strictEqual((await plan(U.id)).plan_id, 'gratis'); assert.strictEqual((await payRow(U.id)).status, 'pendiente');
  await hook(mpPay(row, { status: 'rejected' })); assert.strictEqual((await payRow(U.id)).status, 'rechazado');
  console.log('✔ MP: monto/moneda inválidos no activan; rechazado queda rechazado');

  // 4. Mercado Pago caído: el aviso responde 500 (para que reintente) y el worker lo recupera después
  U = await mkUser('d'); row = await mpStart(U, 'creador'); id = mpPay(row);
  mp.down = true; assert.strictEqual((await hook(id)).status, 500); mp.down = false;
  assert.strictEqual((await plan(U.id)).plan_id, 'gratis');
  // La BD de pruebas acumula pendientes de corridas anteriores y reconcile mira solo los 50 más viejos: se descartan para no depender de eso
  await db.query("UPDATE payments SET status='rechazado' WHERE status='pendiente' AND id<>?", [row.id]);
  await db.query('UPDATE payments SET created_at = created_at - INTERVAL 10 MINUTE WHERE id=?', [row.id]);
  assert.ok(await pagos.reconcile({ warn() {} }) >= 1); us = await plan(U.id);
  assert.strictEqual(us.plan_id, 'creador'); assert.strictEqual((await payRow(U.id)).status, 'aprobado');
  console.log('✔ MP: si el aviso se pierde, el worker activa el plan solo');

  // 4b. Un pago de OTRO sitio con la misma cuenta (referencia sin prefijo o con id coincidente) no activa nada
  U = await mkUser('o'); row = await mpStart(U, 'creador');
  await hook(mpPay(row, { external_reference: String(row.id) })); await hook(mpPay(row, { external_reference: 'otro-' + row.id }));
  assert.strictEqual((await plan(U.id)).plan_id, 'gratis'); console.log('✔ pagos de otros sitios en la misma cuenta se ignoran');

  // 5. El comprador vuelve a la web de resultado (sin aviso): también activa
  U = await mkUser('e'); row = await mpStart(U, 'creador'); id = mpPay(row);
  const rs = await (await U.c.req('GET', `/pago/resultado?payment_id=${id}&status=approved`)).text();
  assert.ok(rs.includes('Pago recibido')); assert.strictEqual((await plan(U.id)).plan_id, 'creador');
  console.log('✔ MP: regreso del comprador activa el plan');

  // 6. La URL no puede falsear el resultado
  U = await mkUser('f'); const fake = await (await U.c.req('GET', '/pago/resultado?estado=ok')).text();
  assert.ok(!fake.includes('Pago recibido') && fake.includes('confirmando')); assert.strictEqual((await plan(U.id)).plan_id, 'gratis');
  console.log('✔ /pago/resultado?estado=ok no muestra éxito falso');

  // 7. PayPal: el comprador aprueba y vuelve → captura y activa; al recargar no se duplica
  U = await mkUser('g'); let r = await U.c.req('POST', '/pagar/creador/paypal', { _csrf: U.t }); assert.strictEqual(r.status, 302);
  row = await payRow(U.id); assert.strictEqual(row.currency, 'USD'); assert.ok(row.provider_ref);
  pp.orders[row.provider_ref].status = 'APPROVED';
  r = await U.c.req('GET', '/pago/paypal/ok?token=' + row.provider_ref); assert.strictEqual(r.status, 302);
  assert.ok((await (await U.c.req('GET', '/pago/resultado')).text()).includes('Pago recibido'));
  us = await plan(U.id); assert.strictEqual(us.plan_id, 'creador');
  await U.c.req('GET', '/pago/paypal/ok?token=' + row.provider_ref);
  assert.ok((await (await U.c.req('GET', '/pago/resultado')).text()).includes('Pago recibido'), 'recargar sigue mostrando éxito');
  assert.strictEqual(+new Date((await plan(U.id)).plan_until), +new Date(us.plan_until), 'recargar no duplica');
  console.log('✔ PayPal: captura, activa y tolera recargar la página');

  // 8. PayPal: el comprador aprobó pero cerró la ventana → el worker captura y activa
  U = await mkUser('h'); await U.c.req('POST', '/pagar/pro/paypal', { _csrf: U.t }); row = await payRow(U.id);
  pp.orders[row.provider_ref].status = 'APPROVED';
  await db.query('UPDATE payments SET created_at = created_at - INTERVAL 10 MINUTE WHERE id=?', [row.id]);
  await pagos.reconcile({ warn() {} });
  assert.strictEqual((await plan(U.id)).plan_id, 'pro'); assert.strictEqual((await payRow(U.id)).status, 'aprobado');
  console.log('✔ PayPal: pago aprobado sin volver a la web se completa solo');

  // 9. PayPal: orden sin aprobar no activa; monto capturado menor no activa
  U = await mkUser('i'); await U.c.req('POST', '/pagar/creador/paypal', { _csrf: U.t }); row = await payRow(U.id);
  await U.c.req('GET', '/pago/paypal/ok?token=' + row.provider_ref);
  assert.strictEqual((await plan(U.id)).plan_id, 'gratis');
  pp.orders[row.provider_ref].status = 'APPROVED'; pp.orders[row.provider_ref].paid = '1.00';
  await U.c.req('GET', '/pago/paypal/ok?token=' + row.provider_ref);
  assert.strictEqual((await plan(U.id)).plan_id, 'gratis');
  const other = await mkUser('j'); await other.c.req('GET', '/pago/paypal/ok?token=' + row.provider_ref);
  assert.strictEqual((await plan(other.id)).plan_id, 'gratis', 'otra cuenta no puede usar la orden');
  console.log('✔ PayPal: sin aprobar, monto menor u orden ajena no activan');

  // 10. Renovar el mismo plan acumula; mejorar de plan convierte los días que quedaban
  U = await mkUser('k'); for (let i = 0; i < 2; i++) { row = await mpStart(U, 'creador'); await hook(mpPay(row)); }
  us = await plan(U.id); assert.ok(days(us.plan_until) >= 59 && days(us.plan_until) <= 60, 'renovación suma 30 días: ' + days(us.plan_until));
  await db.query('UPDATE users SET plan_until = UTC_TIMESTAMP() + INTERVAL 30 DAY WHERE id=?', [U.id]);
  row = await mpStart(U, 'pro'); await hook(mpPay(row)); us = await plan(U.id);
  assert.strictEqual(us.plan_id, 'pro'); assert.ok(days(us.plan_until) >= 44 && days(us.plan_until) <= 45, 'mejora conserva valor: ' + days(us.plan_until));
  const before = (await db.query('SELECT COUNT(*) n FROM payments WHERE user_id=?', [U.id]))[0][0].n;
  r = await U.c.req('POST', '/pagar/creador/mercadopago', { _csrf: U.t }); assert.strictEqual(r.status, 400, 'no se puede bajar con plan vigente');
  assert.strictEqual((await db.query('SELECT COUNT(*) n FROM payments WHERE user_id=?', [U.id]))[0][0].n, before, 'no crea cobro');
  console.log('✔ renovar acumula, mejorar conserva días, bajar de plan se bloquea');

  // 11. Atomicidad: si falla la activación, el pago NO queda marcado como aprobado y se reintenta bien
  U = await mkUser('l'); row = await mpStart(U, 'creador'); id = mpPay(row);
  const og = db.getConnection.bind(db);
  db.getConnection = async () => { const c = await og(); const q = c.query.bind(c); c.query = (s, ...a) => (/UPDATE users SET plan_id/.test(s) ? Promise.reject(new Error('boom')) : q(s, ...a)); return c; };
  assert.strictEqual((await hook(id)).status, 500); db.getConnection = og;
  assert.strictEqual((await payRow(U.id)).status, 'pendiente'); assert.strictEqual((await plan(U.id)).plan_id, 'gratis');
  assert.strictEqual((await hook(id)).status, 200); assert.strictEqual((await plan(U.id)).plan_id, 'creador');
  console.log('✔ fallo a mitad de activación: nada queda a medias y el reintento funciona');

  // 12. Aviso de vencimiento: una sola vez por fecha
  U = await mkUser('m'); await db.query("UPDATE users SET plan_id='creador', plan_until=UTC_TIMESTAMP() + INTERVAL 2 DAY WHERE id=?", [U.id]);
  await pagos.reconcile({ warn() {} });
  const [[n1]] = await db.query('SELECT renew_notice_for, plan_until FROM users WHERE id=?', [U.id]);
  assert.strictEqual(+new Date(n1.renew_notice_for), +new Date(n1.plan_until)); console.log('✔ aviso de vencimiento registrado una vez');

  // 13. Plan inactivo, pago sin sesión
  assert.strictEqual((await realFetch(base + '/pagar/creador/mercadopago', { method: 'POST', redirect: 'manual' })).status, 403, 'sin CSRF no se puede');
  U = await mkUser('n'); assert.strictEqual((await U.c.req('POST', '/pagar/gratis/mercadopago', { _csrf: U.t })).status, 400, 'plan gratis no se paga');
  console.log('✔ rutas de pago protegidas');
  // Pendientes abandonados: a los 3 días pasan a vencido; los recientes siguen pendientes
  U = await mkUser('v'); const viejo = await mpStart(U, 'creador'); const nuevo = await mpStart(U, 'creador');
  await db.query('UPDATE payments SET created_at = created_at - INTERVAL 4 DAY WHERE id=?', [viejo.id]);
  await pagos.reconcile({ warn() {} });
  assert.strictEqual((await db.query('SELECT status FROM payments WHERE id=?', [viejo.id]))[0][0].status, 'vencido');
  assert.strictEqual((await db.query('SELECT status FROM payments WHERE id=?', [nuevo.id]))[0][0].status, 'pendiente');
  console.log('✔ pagos abandonados pasan a vencido');
  server.close(); await db.end(); console.log('\nTODO OK (pagos)');
})().catch((e) => { console.error('✖', e); process.exit(1); });
