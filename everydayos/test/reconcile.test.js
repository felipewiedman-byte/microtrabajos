// Revisor de pagos pendientes: entrega las compras pagadas aunque el cliente no haya vuelto, sin duplicar ni entregar lo que no corresponde.
// Usa un servidor falso de Mercado Pago y PayPal (no sale a internet). Necesita MySQL (si no hay, se omite).
const assert = require('assert');
const http = require('http');
const path = require('path');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const finish = () => { console.log(failed ? `\n${failed} comprobación(es) del revisor de pagos fallaron` : '\nRevisor de pagos: todo en orden'); process.exit(failed ? 1 : 0); };

(async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) revisor de pagos: no hay MySQL disponible'); return finish(); }
  await db.migrate();
  const settings = require('../lib/settings');
  const reconcile = require('../lib/reconcile');
  const cap = (amount, status = 'COMPLETED') => ({ status, purchase_units: [{ payments: { captures: [{ status: 'COMPLETED', amount: { currency_code: 'COP', value: amount } }] } }] });
  let captured = 0;
  const gw = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), send = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    if (u.pathname === '/v1/oauth2/token') return send({ access_token: 'T' });
    if (u.pathname === '/v1/payments/search') {
      const ref = u.searchParams.get('external_reference');
      return send({ results: gw.mp[ref] || [] });
    }
    const m = /^\/v2\/checkout\/orders\/([^/]+)(\/capture)?$/.exec(u.pathname);
    if (m) { if (m[2]) { captured++; return send(cap('50000.00')); } return send(gw.pp[m[1]] || { status: 'CREATED' }); }
    res.statusCode = 404; send({ message: 'no' });
  });
  await new Promise((r) => gw.listen(0, '127.0.0.1', r));
  process.env.MP_API_BASE = process.env.PP_API_BASE = `http://127.0.0.1:${gw.address().port}`;
  const keys = ['mercadopago_access_token', 'paypal_client_id', 'paypal_secret', 'paypal_mode'];
  const prev = await settings.getAllSettings();
  await settings.setSettings({ mercadopago_access_token: 'tok', paypal_client_id: 'cid', paypal_secret: 'sec', paypal_mode: 'sandbox' });
  const stamp = Date.now();
  const uid = (await db.query('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', ['Rec', `rec${stamp}@ej.com`, 'x'])).insertId;
  const pids = [];
  const mk = async (provider, ref, old = true) => {
    const pid = (await db.query("INSERT INTO products (type, title, price_cents, currency, status, content_body) VALUES ('nutricion', ?, 5000000, 'COP', 'activo', 'c')", [`Rec ${stamp} ${pids.length}`])).insertId; pids.push(pid);
    return (await db.query(`INSERT INTO orders (user_id, product_id, provider, provider_ref, amount_cents, currency, created_at) VALUES (?, ?, ?, ?, 5000000, 'COP', ${old ? 'DATE_SUB(NOW(), INTERVAL 5 MINUTE)' : 'NOW()'})`, [uid, pid, provider, ref])).insertId;
  };
  const st = async (id) => (await db.query('SELECT status FROM orders WHERE id = ?', [id]))[0].status;
  const owned = async (id) => (await db.query('SELECT COUNT(*) n FROM purchases WHERE user_id = ? AND product_id = (SELECT product_id FROM orders WHERE id = ?)', [uid, id]))[0].n;
  try {
    const A = await mk('mercadopago', null), B = await mk('mercadopago', null), C = await mk('paypal', 'PP-APPROVED'), D = await mk('paypal', 'PP-DONE'), E = await mk('paypal', 'PP-CHEAP'), F = await mk('mercadopago', null, false), G = await mk('mercadopago', null);
    const good = (id) => ({ id: 880000 + id, status: 'approved', external_reference: String(id), currency_id: 'COP', transaction_amount: 50000 });
    gw.mp = { [A]: [good(A)], [B]: [{ ...good(B), status: 'pending' }], [F]: [good(F)], [G]: [{ ...good(G), transaction_amount: 10 }] };
    gw.pp = { 'PP-APPROVED': { status: 'APPROVED' }, 'PP-DONE': cap('50000.00'), 'PP-CHEAP': cap('1.00') };
    const n1 = await reconcile.run();
    await check('MP: pago aprobado de la orden se entrega sin que el cliente vuelva', async () => { assert.strictEqual(await st(A), 'pagado'); assert.strictEqual(await owned(A), 1); });
    await check('MP: pago pendiente NO entrega', async () => { assert.strictEqual(await st(B), 'pendiente'); assert.strictEqual(await owned(B), 0); });
    await check('MP: pago por monto menor NO entrega', async () => { assert.strictEqual(await st(G), 'pendiente'); assert.strictEqual(await owned(G), 0); });
    await check('PayPal: orden aprobada pero sin capturar se captura y se entrega', async () => { assert.strictEqual(await st(C), 'pagado'); assert.strictEqual(await owned(C), 1); assert.strictEqual(captured, 1); });
    await check('PayPal: orden ya completada se entrega sin volver a capturar', async () => { assert.strictEqual(await st(D), 'pagado'); assert.strictEqual(await owned(D), 1); assert.strictEqual(captured, 1); });
    await check('PayPal: captura por monto menor NO entrega', async () => { assert.strictEqual(await st(E), 'pendiente'); assert.strictEqual(await owned(E), 0); });
    await check('una orden de hace menos de 2 minutos no se toca (el cliente aún puede estar pagando)', async () => { assert.strictEqual(await st(F), 'pendiente'); });
    await check('resumen: entregó exactamente 3 compras', () => assert.strictEqual(n1, 3, String(n1)));
    const n2 = await reconcile.run();
    await check('segunda pasada: idempotente (no entrega ni duplica nada)', async () => { assert.strictEqual(n2, 0); assert.strictEqual(await owned(A), 1); assert.strictEqual(await owned(C), 1); assert.strictEqual(await owned(D), 1); assert.strictEqual(captured, 1); });
  } finally {
    await settings.setSettings(Object.fromEntries(keys.map((k) => [k, prev[k] || ''])));
    await db.query('DELETE FROM users WHERE id = ?', [uid]).catch(() => {});
    for (const p of pids) await db.query('DELETE FROM products WHERE id = ?', [p]).catch(() => {});
    gw.close();
  }
  finish();
})().catch((e) => { failed++; console.log('FAIL - revisor de pagos: ' + e.stack); finish(); });
