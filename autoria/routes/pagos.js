const express = require('express');
const db = require('../lib/db');
const settings = require('../lib/settings');
const pay = require('../lib/pay');
const { canBuy } = require('../lib/plans');
const { approve, mpCheck, ppFinish, mpSignature } = require('../lib/pagos');
const { wrap, need, audit, fmtDate, rate } = require('../lib/util');
const router = express.Router();

async function newPayment(req, provider, plan, amount, currency) {
  const [r] = await db.query('INSERT INTO payments (user_id,plan_id,provider,amount,currency) VALUES (?,?,?,?,?)', [req.session.user.id, plan.id, provider, amount, currency]);
  return r.insertId;
}
const loadPlan = async (id) => (await db.query('SELECT * FROM plans WHERE id=? AND active=1 AND price>0', [id]))[0][0];
const fail = (res, m) => res.status(400).render('msg', { title: 'No se pudo iniciar el pago', text: m });

router.post('/pagar/:plan/mercadopago', need, wrap(async (req, res) => {
  const S = await settings.forPay(); const plan = await loadPlan(req.params.plan);
  if (!plan || S.mp_enabled !== '1' || !S.mp_access_token) return fail(res, 'Mercado Pago no está disponible por ahora.');
  const cb = await canBuy(req.session.user.id, plan);
  if (!cb.ok) return fail(res, `Tu plan ${cb.plan.name} sigue vigente hasta el ${fmtDate(cb.until)}. Podrás elegir este plan cuando termine, o mejorar a uno superior cuando quieras.`);
  const id = await newPayment(req, 'mercadopago', plan, plan.price, 'COP');
  try {
    const url = await pay.mpPreference(S, { title: `${S.site_name} · Plan ${plan.name} (30 días)`, price: plan.price, paymentId: id, baseUrl: res.locals.BASE_URL });
    await audit(req, 'pay_start', 'mp ' + id); res.redirect(url);
  } catch (e) { console.error(e.message); await db.query("UPDATE payments SET status='rechazado' WHERE id=?", [id]); fail(res, 'No se pudo conectar con Mercado Pago. Inténtalo de nuevo.'); }
}));

router.post('/pagar/:plan/paypal', need, wrap(async (req, res) => {
  const S = await settings.forPay(); const plan = await loadPlan(req.params.plan);
  if (!plan || S.paypal_enabled !== '1' || !S.paypal_client_id || !S.paypal_secret || !(Number(plan.price_usd) > 0)) return fail(res, 'PayPal no está disponible para este plan.');
  const cb = await canBuy(req.session.user.id, plan);
  if (!cb.ok) return fail(res, `Tu plan ${cb.plan.name} sigue vigente hasta el ${fmtDate(cb.until)}. Podrás elegir este plan cuando termine, o mejorar a uno superior cuando quieras.`);
  const id = await newPayment(req, 'paypal', plan, plan.price_usd, 'USD');
  try {
    const o = await pay.ppOrder(S, { amountUsd: plan.price_usd, paymentId: id, baseUrl: res.locals.BASE_URL, title: `${S.site_name} · Plan ${plan.name} (30 días)` });
    await db.query('UPDATE payments SET provider_ref=? WHERE id=?', [o.id, id]);
    await audit(req, 'pay_start', 'pp ' + id); res.redirect(o.url);
  } catch (e) { console.error(e.message); await db.query("UPDATE payments SET status='rechazado' WHERE id=?", [id]); fail(res, 'No se pudo conectar con PayPal. Inténtalo de nuevo.'); }
}));

// PayPal vuelve aquí con ?token=ORDER_ID: se captura y, si COMPLETED, se activa el plan
router.get('/pago/paypal/ok', need, wrap(async (req, res) => {
  const S = await settings.forPay(); const order = String(req.query.token || '');
  const [[p]] = await db.query("SELECT * FROM payments WHERE provider='paypal' AND provider_ref=? AND user_id=?", [order, req.session.user.id]);
  if (!p) { req.session.pago = 'error'; return res.redirect('/pago/resultado?p=1'); }
  let estado = 'pendiente';
  try { estado = await ppFinish(S, p); } catch (e) { console.error('paypal', e.message); }   // si falla, el worker lo recupera
  req.session.pago = estado; res.redirect('/pago/resultado?p=1');
}));

// Mercado Pago avisa aquí; se responde 200 solo si se pudo procesar (si falla, Mercado Pago reintenta)
router.post('/webhooks/mercadopago', rate('mpwh', 120), wrap(async (req, res) => {
  const id = req.body?.data?.id || req.query['data.id'] || (req.query.topic === 'payment' ? req.query.id : null);
  // Firma: solo informativa. Un aviso mal firmado se anota en el log, pero igual se consulta a Mercado Pago (no se pierde ningún pago legítimo)
  const firma = mpSignature((await settings.all()).mp_webhook_secret, req);
  if (firma === false) {
    const h = String(req.get('x-signature') || ''); const ts = /ts=(\d+)/.exec(h); const v1 = /v1=([0-9a-f]+)/.exec(h);
    // Datos para diagnosticar (nunca la clave): qué trae el aviso y de qué tipo es
    console.warn('webhook mercadopago: firma x-signature no coincide (id ' + String(id).slice(0, 20) + ') ' + JSON.stringify({ tipo: req.query.type || req.query.topic || req.body?.type || null, ts: !!ts, v1len: v1 ? v1[1].length : 0, requestId: !!req.get('x-request-id'), idEnQuery: !!req.query['data.id'], idEnCuerpo: !!req.body?.data?.id, claveLen: String((await settings.all()).mp_webhook_secret || '').length, modo: (await settings.all()).mp_mode }));
  }
  if (id && /^\d+$/.test(String(id))) {
    try { await mpCheck(id); } catch (e) { console.error('mp webhook', e.message); return res.sendStatus(500); }
  }
  res.sendStatus(200);
}));

router.get('/pago/resultado', wrap(async (req, res) => {
  let estado = req.session.pago || (req.query.cancelado ? 'cancelado' : 'pendiente'); delete req.session.pago;   // el estado viene del servidor, no de la URL
  const mpId = req.query.payment_id || req.query.collection_id;
  if (mpId && /^\d+$/.test(String(mpId)) && req.query.status !== 'rejected') { if (await mpCheck(mpId).catch(() => false)) estado = 'ok'; }
  if (req.query.status === 'rejected' || req.query.status === 'failure') estado = 'error';
  const msg = {
    ok: ['¡Pago recibido!', 'Tu plan ya está activo. Gracias por confiar en nosotros.'],
    pendiente: ['Estamos confirmando tu pago', 'Apenas el proveedor lo confirme, tu plan se activará solo. Revisa "Mi cuenta" en unos minutos.'],
    cancelado: ['Pago cancelado', 'No se hizo ningún cobro.'], error: ['No se pudo completar el pago', 'Intenta de nuevo o usa otro medio de pago.'],
  }[estado] || ['Pago', ''];
  res.render('msg', { title: msg[0], text: msg[1], link: ['/cuenta', 'Ir a mi cuenta'], pagoEstado: estado });
}));

module.exports = router;
