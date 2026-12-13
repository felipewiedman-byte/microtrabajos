// Panel de ingresos y costos: cálculo, notas del mes y permisos.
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
  const A = await mk('adm', 'gratis'), N = await mk('nor', 'gratis');
  await db.query('UPDATE users SET is_admin=1 WHERE id=?', [A.u.id]); dropUserState(A.u.id);
  const mes = '2031-03';
  await db.query("DELETE FROM finanzas_mes WHERE mes=?", [mes]); await db.query("DELETE FROM payments WHERE paid_at>='2031-03-01' AND paid_at<'2031-04-01'");
  await db.query("INSERT INTO payments (user_id,plan_id,provider,provider_ref,status,amount,currency,paid_at) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)", [
    N.u.id, 'creador', 'mercadopago', 'fin1' + Date.now(), 'aprobado', 100000, 'COP', mes + '-10 12:00:00',
    N.u.id, 'pro', 'paypal', 'fin2' + Date.now(), 'aprobado', 10, 'USD', mes + '-11 12:00:00',
    N.u.id, 'pro', 'mercadopago', 'fin3' + Date.now(), 'rechazado', 50000, 'COP', mes + '-12 12:00:00']);
  assert.strictEqual((await N.c.req('GET', '/admin/finanzas')).status, 403, 'un usuario normal no entra');
  const g = await A.c.req('GET', '/admin/finanzas?m=' + mes); assert.strictEqual(g.status, 200); const h = await g.text();
  assert.ok(h.includes('2 pago(s)'), 'solo cuenta aprobados del mes'); assert.ok(h.includes('1 Mercado Pago, 1 PayPal'));
  assert.ok(h.includes(String(Math.round(100000 + 10 * 4000)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')) || h.includes('140'), 'ingresos 140.000');
  // Notas del mes
  const r = await A.c.req('POST', '/admin/finanzas/mes', { _csrf: A.t, mes, retencion_cop: '1500', comision_real_cop: '', otros_gastos_cop: '2000', nota: 'prueba' });
  assert.ok([302, 303].includes(r.status)); const [[nt]] = await db.query('SELECT * FROM finanzas_mes WHERE mes=?', [mes]);
  assert.strictEqual(Number(nt.retencion_cop), 1500); assert.strictEqual(nt.comision_real_cop, null); assert.strictEqual(nt.nota, 'prueba');
  const noCsrf = await A.c.req('POST', '/admin/finanzas/mes', { _csrf: 'malo', mes, retencion_cop: '9' }); assert.ok(noCsrf.status >= 400, 'sin CSRF no guarda');
  assert.strictEqual((await N.c.req('POST', '/admin/finanzas/mes', { _csrf: N.t, mes, retencion_cop: '9' })).status, 403);
  assert.strictEqual((await A.c.req('POST', '/admin/finanzas/mes', { _csrf: A.t, mes: '../x', retencion_cop: '9' })).status, 400, 'mes inválido');
  // Comisión real reemplaza la estimada
  await A.c.req('POST', '/admin/finanzas/mes', { _csrf: A.t, mes, retencion_cop: '1500', comision_real_cop: '7000', otros_gastos_cop: '0', nota: '' });
  const [[nt2]] = await db.query('SELECT comision_real_cop FROM finanzas_mes WHERE mes=?', [mes]); assert.strictEqual(Number(nt2.comision_real_cop), 7000);
  assert.ok((await (await A.c.req('GET', '/admin/finanzas?m=' + mes)).text()).includes('real que anotaste'));
  // Tarifas: se guardan y no se publican
  await A.c.req('POST', '/admin/finanzas/config', { _csrf: A.t, fin_trm: '4100', fin_reinvertir: '50' });
  const S = await require('../lib/settings').all(); assert.strictEqual(S.fin_trm, '4100'); assert.ok(!('fin_trm' in require('../lib/settings').pub(S)), 'no se expone al público');
  await db.query("DELETE FROM finanzas_mes WHERE mes=?", [mes]); await require('../lib/settings').set('fin_trm', '4000'); await require('../lib/settings').set('fin_reinvertir', '40');
  console.log('TODO OK'); await db.end(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
