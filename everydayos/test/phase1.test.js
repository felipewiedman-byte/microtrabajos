// Fase 1 de la auditoría: pagos verificados, entrega atómica, carreras de concurrencia y errores de lógica.
// La parte de lógica pura siempre corre; la de integración necesita MySQL (si no hay, se omite como perf-guard).
const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };

const orders = require('../lib/orders');
const payments = require('../lib/payments');

(async () => {
  // ---------- Lógica pura: un pago solo vale para SU orden ----------
  const order = { id: 7, currency: 'COP', amount_cents: 5000000 };
  const good = { status: 'approved', external_reference: '7', currency_id: 'COP', transaction_amount: 50000 };
  await check('MP: pago aprobado de la misma orden, moneda y monto => válido', () => assert.strictEqual(orders.checkMercadoPagoPayment(good, order), null));
  await check('MP: pago de OTRA orden (fraude por payment_id ajeno) => rechazado', () => assert.ok(orders.checkMercadoPagoPayment({ ...good, external_reference: '3' }, order)));
  await check('MP: monto menor al de la orden => rechazado', () => assert.ok(orders.checkMercadoPagoPayment({ ...good, transaction_amount: 1000 }, order)));
  await check('MP: otra moneda => rechazado', () => assert.ok(orders.checkMercadoPagoPayment({ ...good, currency_id: 'USD' }, order)));
  await check('MP: pago pendiente => rechazado', () => assert.ok(orders.checkMercadoPagoPayment({ ...good, status: 'pending' }, order)));
  await check('MP: monto mayor o igual se acepta (propinas/redondeo)', () => assert.strictEqual(orders.checkMercadoPagoPayment({ ...good, transaction_amount: 50000.4 }, order), null));
  await check('PayPal: captura COMPLETED por el monto correcto => válida; por menos => rechazada', () => {
    const cap = (v, c = 'USD') => ({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ amount: { value: v, currency_code: c } }] } }] });
    const o = { currency: 'USD', amount_cents: 1000 };
    assert.strictEqual(orders.checkPaypalCapture(cap('10.00'), o), null);
    assert.ok(orders.checkPaypalCapture(cap('1.00'), o));
    assert.ok(orders.checkPaypalCapture(cap('10.00', 'EUR'), o));
    assert.ok(orders.checkPaypalCapture({ status: 'PENDING' }, o));
  });
  await check('MP: el id del pago solo admite dígitos (no se puede salir de /v1/payments/)', async () => {
    for (const bad of ['../../users/me', '12/../x', '1;2', '', 'abc']) {
      await assert.rejects(() => payments.getMercadoPagoPayment({ accessToken: 't', paymentId: bad }), /no válido/);
    }
  });

  // ---------- Integración (MySQL) ----------
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) integración fase 1: no hay MySQL disponible'); return finish(); }
  await db.migrate();
  const stamp = Date.now();
  const email = `fase1${stamp}@ej.com`;
  const ins = await db.query("INSERT INTO users (name, email, password_hash, pro_until) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 DAY))", ['Fase1', email, 'x']);
  const uid = ins.insertId;
  const prod = await db.query("INSERT INTO products (type, title, price_cents, currency, status, content_body) VALUES ('nutricion', 'Receta F1', 5000000, 'COP', 'activo', 'cuerpo')", []);
  const pid = prod.insertId;
  const mkOrder = async () => (await db.query("INSERT INTO orders (user_id, product_id, provider, amount_cents, currency) VALUES (?, ?, 'mercadopago', 5000000, 'COP')", [uid, pid])).insertId;
  let srv;
  try {
    await check('settleOrder: marca pagada y entrega el producto una sola vez, aun con llamadas simultáneas (retorno + webhook)', async () => {
      const oid = await mkOrder();
      const rs = await Promise.all([orders.settleOrder(oid, '9001'), orders.settleOrder(oid, '9001'), orders.settleOrder(oid, null)]);
      assert.ok(rs.every((r) => r.ok), JSON.stringify(rs));
      assert.strictEqual((await db.query('SELECT COUNT(*) n FROM purchases WHERE user_id = ? AND product_id = ?', [uid, pid]))[0].n, 1);
      assert.strictEqual((await db.query('SELECT COUNT(*) n FROM recipes WHERE user_id = ? AND title = ?', [uid, 'Receta F1']))[0].n, 1, 'el contenido debe crearse una vez');
      assert.strictEqual((await db.query('SELECT status FROM orders WHERE id = ?', [oid]))[0].status, 'pagado');
    });
    await check('settleOrder: el mismo pago no cierra una segunda orden', async () => {
      const oid2 = await mkOrder();
      const r = await orders.settleOrder(oid2, '9001');
      assert.strictEqual(r.ok, false);
      assert.strictEqual((await db.query('SELECT status FROM orders WHERE id = ?', [oid2]))[0].status, 'pendiente');
    });
    await check('entrega atómica: si falla el contenido, se deshace TODO (orden sigue pendiente, sin compra a medias)', async () => {
      const bad = (await db.query("INSERT INTO products (type, title, price_cents, currency, status, content_body) VALUES ('estudios', 'Curso roto', 100, 'COP', 'activo', 'x')", [])).insertId;
      const oid = (await db.query("INSERT INTO orders (user_id, product_id, provider, amount_cents, currency) VALUES (?, ?, 'mercadopago', 100, 'COP')", [uid, bad])).insertId;
      await db.query('RENAME TABLE learning_notes TO learning_notes_off');
      try {
        await assert.rejects(() => orders.settleOrder(oid, '9002'));
      } finally { await db.query('RENAME TABLE learning_notes_off TO learning_notes'); }
      assert.strictEqual((await db.query('SELECT status FROM orders WHERE id = ?', [oid]))[0].status, 'pendiente');
      assert.strictEqual((await db.query('SELECT COUNT(*) n FROM purchases WHERE order_id = ?', [oid]))[0].n, 0);
      assert.strictEqual((await db.query("SELECT COUNT(*) n FROM courses WHERE user_id = ? AND title = 'Curso roto'", [uid]))[0].n, 0);
      const r = await orders.settleOrder(oid, '9002'); // el reintento (webhook) ya funciona
      assert.ok(r.ok);
      assert.strictEqual((await db.query("SELECT COUNT(*) n FROM courses WHERE user_id = ? AND title = 'Curso roto'", [uid]))[0].n, 1);
    });

    // ---------- Carreras por HTTP (servidor real) ----------
    const port = 39900 + Math.floor(Math.random() * 90);
    srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
    const B = 'http://127.0.0.1:' + port;
    for (let i = 0; i < 40; i++) { try { await fetch(B + '/login'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    const ck = {}; let tok = '';
    const jar = (r) => r.headers.getSetCookie().forEach((c) => { const kv = c.split(';')[0]; const i = kv.indexOf('='); ck[kv.slice(0, i)] = kv.slice(i + 1); });
    const cookie = () => Object.entries(ck).map(([k, v]) => k + '=' + v).join('; ');
    const get = async (p) => { const r = await fetch(B + p, { headers: { cookie: cookie() }, redirect: 'manual' }); jar(r); const t = await r.text(); const m = t.match(/name="csrf-token" content="([^"]+)"/); if (m) tok = m[1]; return t; };
    const post = async (p, body) => { const r = await fetch(B + p, { method: 'POST', redirect: 'manual', headers: { cookie: cookie(), 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: tok, ...body }) }); jar(r); return r; };
    await get('/register');
    const e2 = `fase1b${stamp}@ej.com`;
    await post('/register', { name: 'Carreras', email: e2, password: 'secreto123' });
    await db.query("UPDATE users SET pro_until = DATE_ADD(NOW(), INTERVAL 1 DAY) WHERE email = ?", [e2]);
    await get('/dashboard');
    const u2 = (await db.query('SELECT id FROM users WHERE email = ?', [e2]))[0].id;
    try {
      await check('factura: 5 pagos simultáneos crean UN solo gasto', async () => {
        await post('/facturas', { title: 'Luz F1', dueDate: '2030-01-10', amount: '50000', category: 'Otro', recurrence: 'none', autoExpense: '1' });
        const id = (await db.query('SELECT id FROM dues WHERE user_id = ? ORDER BY id DESC LIMIT 1', [u2]))[0].id;
        await Promise.all([1, 2, 3, 4, 5].map(() => post(`/facturas/${id}/pagar`, {})));
        assert.strictEqual((await db.query("SELECT COUNT(*) n FROM transactions WHERE user_id = ? AND description = 'Luz F1'", [u2]))[0].n, 1);
      });
      await check('deuda: 3 pagos simultáneos nunca suman más que el saldo', async () => {
        await post('/deudas', { title: 'Deuda F1', balance: '100000', installment: '10000', kind: 'Otro' });
        const id = (await db.query('SELECT id FROM debts WHERE user_id = ? ORDER BY id DESC LIMIT 1', [u2]))[0].id;
        await Promise.all([1, 2, 3].map(() => post(`/deudas/${id}/pagar`, { amount: '100000' })));
        const r = (await db.query('SELECT COALESCE(SUM(amount),0) s, COUNT(*) n FROM debt_payments WHERE debt_id = ?', [id]))[0];
        assert.strictEqual(Number(r.s), 100000); assert.strictEqual(Number(r.n), 1);
        assert.strictEqual(Number((await db.query('SELECT balance FROM debts WHERE id = ?', [id]))[0].balance), 0);
      });
      await check('ahorro: retiros simultáneos no superan lo ahorrado', async () => {
        await post('/ahorro', { title: 'Meta F1', target: '1000000' });
        const id = (await db.query('SELECT id FROM savings_goals WHERE user_id = ? ORDER BY id DESC LIMIT 1', [u2]))[0].id;
        await post(`/ahorro/${id}/abonar`, { amount: '100000' });
        await Promise.all([1, 2, 3].map(() => post(`/ahorro/${id}/abonar`, { amount: '100000', kind: 'take' })));
        assert.strictEqual(Number((await db.query('SELECT COALESCE(SUM(amount),0) s FROM savings_deposits WHERE goal_id = ?', [id]))[0].s), 0);
      });
      await check('hogar: "hecho por" queda el usuario al completar y vacío al reabrir', async () => {
        await post('/familia/crear', { name: 'Casa F1' });
        await post('/familia/item', { kind: 'tarea', title: 'Barrer F1' });
        const id = (await db.query('SELECT id FROM household_items ORDER BY id DESC LIMIT 1'))[0].id;
        await post(`/familia/item/${id}/toggle`, {});
        let r = (await db.query('SELECT is_done, done_by FROM household_items WHERE id = ?', [id]))[0];
        assert.strictEqual(r.is_done, 1); assert.strictEqual(r.done_by, u2);
        await post(`/familia/item/${id}/toggle`, {});
        r = (await db.query('SELECT is_done, done_by FROM household_items WHERE id = ?', [id]))[0];
        assert.strictEqual(r.is_done, 0); assert.strictEqual(r.done_by, null);
      });
      await check('tienda: proveedor inválido o producto ya comprado no crea órdenes', async () => {
        await post(`/tienda/${pid}/comprar`, { provider: 'zzz' });
        assert.strictEqual((await db.query('SELECT COUNT(*) n FROM orders WHERE user_id = ?', [u2]))[0].n, 0);
        await db.query('INSERT INTO purchases (user_id, product_id) VALUES (?, ?)', [u2, pid]);
        await post(`/tienda/${pid}/comprar`, { provider: 'mercadopago' });
        assert.strictEqual((await db.query('SELECT COUNT(*) n FROM orders WHERE user_id = ?', [u2]))[0].n, 0, 'no se cobra dos veces');
      });
      await check('retorno MP: un payment_id ajeno no cierra la orden', async () => {
        await db.query("INSERT INTO site_settings (setting_key, setting_value) VALUES ('mercadopago_access_token','x') ON DUPLICATE KEY UPDATE setting_value='x'");
        const oid = (await db.query("INSERT INTO orders (user_id, product_id, provider, amount_cents, currency) VALUES (?, ?, 'mercadopago', 5000000, 'COP')", [u2, pid])).insertId;
        await post(`/tienda/${pid}/comprar`, { provider: 'zzz' });
        await get(`/checkout/retorno/mercadopago?external_reference=${oid}&payment_id=../../users/me&status=approved`);
        assert.strictEqual((await db.query('SELECT status FROM orders WHERE id = ?', [oid]))[0].status, 'pendiente');
      });
      await check('planes: un plan cerrado se puede reiniciar', async () => {
        const pack = require('../lib/packs').PACKS.find((p) => !p.goal) || require('../lib/packs').PACKS[0];
        const pr = (await db.query("INSERT INTO products (type, title, price_cents, status, pack_key) VALUES (?, 'Plan F1', 0, 'activo', ?)", [pack.type, pack.key])).insertId;
        await post(`/tienda/${pr}/comprar`, {});
        const plan = (await db.query('SELECT id FROM user_plans WHERE user_id = ? AND product_id = ?', [u2, pr]))[0];
        assert.ok(plan, 'el plan debe activarse al agregarlo');
        await post(`/planes/${plan.id}/abandonar`, {});
        assert.strictEqual((await db.query('SELECT status FROM user_plans WHERE id = ?', [plan.id]))[0].status, 'abandonado');
        await post(`/planes/${plan.id}/reiniciar`, {});
        assert.strictEqual((await db.query('SELECT status FROM user_plans WHERE id = ?', [plan.id]))[0].status, 'activo');
      });
    } finally {
      await db.query('DELETE FROM users WHERE id = ?', [u2]).catch(() => {});
      await db.query("DELETE FROM site_settings WHERE setting_key = 'mercadopago_access_token' AND setting_value = 'x'").catch(() => {});
    }
  } finally {
    if (srv) srv.kill();
    await db.query('DELETE FROM users WHERE id = ?', [uid]).catch(() => {});
    await db.query('DELETE FROM products WHERE title IN (?, ?, ?)', ['Receta F1', 'Curso roto', 'Plan F1']).catch(() => {});
  }
  finish();
})().catch((e) => { failed++; console.log('FAIL - fase 1: ' + e.stack); finish(); });

function finish() {
  console.log(failed ? `\n${failed} comprobación(es) de la fase 1 fallaron` : '\nFase 1: todo en orden');
  process.exit(failed ? 1 : 0);
}
