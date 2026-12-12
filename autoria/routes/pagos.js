const express = require('express');
const db = require('../lib/db');
const settings = require('../lib/settings');
const pay = require('../lib/pay');
const { activatePlan } = require('../lib/plans');
const { wrap, need, audit } = require('../lib/util');
const router = express.Router();

async function approve(paymentId, ref) {
  // Idempotente: solo el primer "aprobado" activa el plan
  const [r] = await db.query("UPDATE payments SET status='aprobado', paid_at=UTC_TIMESTAMP(), provider_ref=COALESCE(?,provider_ref) WHERE id=? AND status<>'aprobado'", [ref || null, paymentId]);
  if (!r.affectedRows) return false;
  const [[p]] = await db.query('SELECT user_id, plan_id FROM payments WHERE id=?', [paymentId]);
  await activatePlan(p.user_id, p.plan_id, 30);
  return true;
}

async function newPayment(req, provider, plan, amount, currency) {
  const [r] = await db.query('INSERT INTO payments (user_id,plan_id,provider,amount,currency) VALUES (?,?,?,?,?)', [req.session.user.id, plan.id, provider, amount, currency]);
  return r.insertId;
}
const loadPlan = async (id) => (await db.query('SELECT * FROM plans WHERE id=? AND active=1 AND price>0', [id]))[0][0];
const fail = (res, m) => res.status(400).render('msg', { title: 'No se pudo iniciar el pago', text: m });

router.post('/pagar/:plan/mercadopago', need, wrap(async (req, res) => {
  const S = await settings.all(); const plan = await loadPlan(req.params.plan);
  if (!plan || S.mp_enabled !== '1' || !S.mp_access_token) return fail(res, 'Mercado Pago no está disponible por ahora.');
  const id = await newPayment(req, 'mercadopago', plan, plan.price, 'COP');
  try {
    const url = await pay.mpPreference(S, { title: `${S.site_name} · Plan ${plan.name} (30 días)`, price: plan.price, paymentId: id, baseUrl: res.locals.BASE_URL });
    await audit(req, 'pay_start', 'mp ' + id); res.redirect(url);
  } catch (e) { console.error(e.message); await db.query("UPDATE payments SET status='rechazado' WHERE id=?", [id]); fail(res, 'No se pudo conectar con Mercado Pago. Inténtalo de nuevo.'); }
}));

router.post('/pagar/:plan/paypal', need, wrap(async (req, res) => {
  const S = await settings.all(); const plan = await loadPlan(req.params.plan);
  if (!plan || S.paypal_enabled !== '1' || !S.paypal_client_id || !S.paypal_secret || !(Number(plan.price_usd) > 0)) return fail(res, 'PayPal no está disponible para este plan.');
  const id = await newPayment(req, 'paypal', plan, plan.price_usd, 'USD');
  try {
    const o = await pay.ppOrder(S, { amountUsd: plan.price_usd, paymentId: id, baseUrl: res.locals.BASE_URL, title: `${S.site_name} · Plan ${plan.name} (30 días)` });
    await db.query('UPDATE payments SET provider_ref=? WHERE id=?', [o.id, id]);
    await audit(req, 'pay_start', 'pp ' + id); res.redirect(o.url);
  } catch (e) { console.error(e.message); await db.query("UPDATE payments SET status='rechazado' WHERE id=?", [id]); fail(res, 'No se pudo conectar con PayPal. Inténtalo de nuevo.'); }
}));

// PayPal vuelve aquí con ?token=ORDER_ID: se captura y, si COMPLETED, se activa el plan
router.get('/pago/paypal/ok', need, wrap(async (req, res) => {
  const S = await settings.all(); const order = String(req.query.token || '');
  const [[p]] = await db.query("SELECT * FROM payments WHERE provider='paypal' AND provider_ref=? AND user_id=?", [order, req.session.user.id]);
  if (!p) return res.redirect('/pago/resultado?estado=error');
  const j = await pay.ppCapture(S, order);
  const cap = j.purchase_units?.[0]?.payments?.captures?.[0];
  if (j.status === 'COMPLETED' && cap && Number(cap.amount.value) >= Number(p.amount) && cap.amount.currency_code === 'USD') {
    await approve(p.id, order); return res.redirect('/pago/resultado?estado=ok');
  }
  res.redirect('/pago/resultado?estado=pendiente');
}));

// Mercado Pago: nunca se confía en el cuerpo; se consulta el pago a su API
async function mpCheck(paymentIdMp) {
  const S = await settings.all(); if (!S.mp_access_token) return false;
  const d = await pay.mpPayment(S, paymentIdMp); if (!d || d.status !== 'approved') return false;
  const [[p]] = await db.query("SELECT * FROM payments WHERE id=? AND provider='mercadopago'", [d.external_reference]);
  if (!p || d.currency_id !== 'COP' || Number(d.transaction_amount) < Number(p.amount)) return false;
  await approve(p.id, String(paymentIdMp)); return true;
}
router.post('/webhooks/mercadopago', wrap(async (req, res) => {
  const id = req.body?.data?.id || req.query['data.id'] || (req.query.topic === 'payment' ? req.query.id : null);
  if (id && /^\d+$/.test(String(id))) await mpCheck(id).catch((e) => console.error('mp webhook', e.message));
  res.sendStatus(200);
}));

router.get('/pago/resultado', wrap(async (req, res) => {
  let estado = req.query.estado || (req.query.cancelado ? 'cancelado' : 'pendiente');
  const mpId = req.query.payment_id || req.query.collection_id;
  if (mpId && /^\d+$/.test(String(mpId)) && req.query.status !== 'rejected') { if (await mpCheck(mpId).catch(() => false)) estado = 'ok'; }
  if (req.query.status === 'rejected' || req.query.status === 'failure') estado = 'error';
  const msg = {
    ok: ['¡Pago recibido!', 'Tu plan ya está activo. Gracias por confiar en nosotros.'],
    pendiente: ['Estamos confirmando tu pago', 'Apenas el proveedor lo confirme, tu plan se activará solo. Revisa "Mi cuenta" en unos minutos.'],
    cancelado: ['Pago cancelado', 'No se hizo ningún cobro.'], error: ['No se pudo completar el pago', 'Intenta de nuevo o usa otro medio de pago.'],
  }[estado] || ['Pago', ''];
  res.render('msg', { title: msg[0], text: msg[1], link: ['/cuenta', 'Ir a mi cuenta'] });
}));

module.exports = router;
