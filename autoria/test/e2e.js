// Recorrido completo contra MySQL/MariaDB real (DB_* en el entorno). Los pagos usan un proveedor simulado.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b';
process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's';
const assert = require('assert'); const crypto = require('crypto');
const db = require('../lib/db'); const app = require('../server');

const realFetch = global.fetch; let mpPaid = null;
global.fetch = async (url, o) => {
  if (String(url).startsWith('https://api.mercadopago.com/checkout/preferences')) {
    const b = JSON.parse(o.body); mpPaid = { ref: b.external_reference, amount: b.items[0].unit_price };
    return new Response(JSON.stringify({ init_point: 'https://mp.test/pagar' }), { status: 201 });
  }
  if (String(url).startsWith('https://api.mercadopago.com/v1/payments/')) {
    return new Response(JSON.stringify({ status: 'approved', external_reference: mpPaid.ref, currency_id: 'COP', transaction_amount: mpPaid.amount }), { status: 200 });
  }
  return realFetch(url, o);
};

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
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port;
  const stamp = Date.now(); const email = `t${stamp}@ex.co`;
  await db.query("DELETE FROM settings WHERE k IN ('hero_title','mp_enabled','mp_access_token')");
  const u = client(base); let t = await u.csrf();

  // sin token CSRF se rechaza
  assert.strictEqual((await u.req('POST', '/crear-cuenta', { name: 'Ana', email, password: '12345678' })).status, 403, 'csrf exigido');
  assert.strictEqual((await u.req('POST', '/crear-cuenta', { _csrf: t, name: 'Ana', email, password: '12345678', acepto: '1' })).status, 302);
  t = await u.csrf();
  console.log('✔ cuenta + CSRF');

  // plan gratis: N registros/mes (el que tenga configurado el plan) y el siguiente se rechaza; sin coautores
  const [[pg]] = await db.query("SELECT registros_mes FROM plans WHERE id='gratis'"); const LIM = pg.registros_mes;
  const [[me]] = await db.query('SELECT id FROM users WHERE email=?', [email]);
  let workId;
  for (let i = 1; i <= LIM + 1; i++) {
    const r = await u.req('POST', '/registrar', { _csrf: t, title: 'Obra ' + i, type: 'musica', file_hash: sha('obra' + stamp + i), filename: 'a.wav', size: 10, mime: 'audio/wav', tags: 'x', declara: '1' });
    if (i <= LIM) { assert.strictEqual(r.status, 302, 'registro ' + i); if (i === 1) workId = r.headers.get('location').split('/').pop(); }
    else assert.strictEqual(r.status, 400, 'límite del plan gratis');
  }
  console.log('✔ registros y límite mensual del plan gratis');
  assert.strictEqual((await u.req('POST', `/obras/${workId}/coautores`, { _csrf: t, name: 'Luis', percent: '30' })).status, 403, 'coautores bloqueados en gratis');
  assert.strictEqual((await u.req('POST', '/api/subida', null, { 'x-csrf': t, 'content-type': 'application/json' })).status, 403, 'sin copias en plan gratis');

  // certificado público + PDF
  const [[reg]] = await db.query('SELECT code FROM registrations WHERE work_id=?', [workId]);
  const cert = await (await u.req('GET', '/v/' + reg.code)).text();
  assert.ok(cert.includes('Registro íntegro'), 'certificado íntegro');
  const pdf = await u.req('GET', `/v/${reg.code}/pdf`); const buf = Buffer.from(await pdf.arrayBuffer());
  assert.ok(buf.subarray(0, 4).toString() === '%PDF' && buf.length > 1500, 'PDF válido');
  assert.ok((await (await u.req('GET', '/api/verificar/' + sha('obra' + stamp + 1))).json()).registrado, 'verificación API');
  console.log('✔ certificado público, PDF (' + buf.length + ' bytes) y API');

  // panel con filtro
  const panel = await (await u.req('GET', '/panel?q=Obra%203')).text();
  assert.ok(panel.includes('Obra 3') && !panel.includes('Obra 4'), 'filtro del panel');
  assert.ok((await (await u.req('GET', '/obras/' + workId)).text()).includes('Datos de la obra'));
  console.log('✔ panel, filtros y detalle de obra');

  // un usuario normal no entra al admin
  assert.strictEqual((await u.req('GET', '/admin')).status, 403, 'admin protegido');

  // ---- admin ----
  await db.query('UPDATE users SET is_admin=1 WHERE id=?', [me.id]);
  const a = client(base); let at = await a.csrf();
  await a.req('POST', '/entrar', { _csrf: at, email, password: '12345678' }); at = await a.csrf();
  assert.strictEqual((await a.req('GET', '/admin')).status, 200, 'admin entra');
  await a.req('POST', '/admin/ajustes/textos', { _csrf: at, hero_title: 'Título editado por admin' });
  await a.req('POST', '/admin/ajustes/pagos', { _csrf: at, mp_enabled: 'on', mp_access_token: 'TEST-token-secreto', paypal_mode: 'sandbox' });
  const home = await (await a.req('GET', '/')).text();
  assert.ok(home.includes('Título editado por admin'), 'texto editable se refleja en la portada');
  const [[raw]] = await db.query("SELECT v FROM settings WHERE k='mp_access_token'");
  assert.ok(raw.v && !raw.v.includes('TEST-token'), 'clave de pago guardada cifrada');
  assert.ok(!home.includes('TEST-token'), 'la clave nunca llega al HTML');
  await a.req('POST', '/admin/ajustes/seo', { _csrf: at, seo_title: 'SEO propio' });
  assert.ok((await (await a.req('GET', '/')).text()).includes('<title>SEO propio</title>'), 'SEO editable');
  await a.req('POST', '/admin/planes/creador', { _csrf: at, name: 'Creador', tagline: 'x', price: '25000', price_usd: '6', registros_mes: '50', storage_mb: '5120', max_file_mb: '500', coautores: 'on', licencias: 'on', highlight: 'on', active: 'on', sort: '2' });
  assert.ok((await (await a.req('GET', '/planes')).text()).includes('$25.000'), 'precio editable');
  console.log('✔ admin: textos, SEO, claves cifradas y precios');

  // ---- pago Mercado Pago simulado: activa el plan ----
  const pr = await a.req('POST', '/pagar/creador/mercadopago', { _csrf: at });
  assert.strictEqual(pr.headers.get('location'), 'https://mp.test/pagar');
  const ok = await a.req('GET', '/pago/resultado?payment_id=555&status=approved');
  assert.ok((await ok.text()).includes('Pago recibido'));
  const [[us]] = await db.query('SELECT plan_id, plan_until FROM users WHERE id=?', [me.id]);
  assert.strictEqual(us.plan_id, 'creador'); assert.ok(new Date(us.plan_until) > new Date(Date.now() + 29 * 864e5));
  await a.req('GET', '/pago/resultado?payment_id=555&status=approved');   // idempotente: no suma otros 30 días
  const [[us2]] = await db.query('SELECT plan_until FROM users WHERE id=?', [me.id]);
  assert.strictEqual(+new Date(us2.plan_until), +new Date(us.plan_until), 'el pago se aplica una sola vez');
  console.log('✔ pago Mercado Pago (simulado) activa el plan, una sola vez');

  // con plan Creador: coautores y licencia
  assert.strictEqual((await a.req('POST', `/obras/${workId}/coautores`, { _csrf: at, name: 'Luis', percent: '30', role: 'Letrista' })).status, 302);
  await a.req('POST', `/obras/${workId}/coautores`, { _csrf: at, name: 'Exceso', percent: '80' });
  const [[n]] = await db.query('SELECT COUNT(*) n, SUM(percent) s FROM coauthors WHERE work_id=?', [workId]);
  assert.strictEqual(n.n, 1, 'no permite pasar de 100%');
  await a.req('POST', `/obras/${workId}/licencia`, { _csrf: at, kind: 'cc-by' });
  assert.ok((await (await a.req('GET', '/v/' + reg.code)).text()).includes('Creative Commons BY'));
  console.log('✔ coautores (tope 100%) y licencia en el certificado');

  // auditoría del libro completo y detección de manipulación
  assert.ok((await (await a.req('POST', '/admin/registros/auditar', { _csrf: at })).text()).includes('Libro íntegro'));
  for (const pq of ['?p=1', '?p=999', '?p=-3', '?p=x&q=a']) assert.strictEqual((await a.req('GET', '/admin/registros' + pq)).status, 200, 'paginación de registros ' + pq);
  await db.query("UPDATE registrations SET file_hash=? WHERE code=?", ['f'.repeat(64), reg.code]);
  assert.ok((await (await a.req('GET', '/v/' + reg.code)).text()).includes('Registro alterado'));
  assert.ok((await (await a.req('POST', '/admin/registros/auditar', { _csrf: at })).text()).includes('Cadena rota'));
  await db.query("UPDATE registrations SET file_hash=? WHERE code=?", [sha('obra' + stamp + 1), reg.code]);
  console.log('✔ auditoría detecta manipulación');
  server.close(); await db.end(); console.log('\nTODO OK');
})().catch((e) => { console.error('✖', e); process.exit(1); });
