'use strict';
// Revisa cada pocos minutos los pagos pendientes directamente en Mercado Pago y PayPal.
// Así la compra se entrega aunque el cliente cierre la página antes de volver, o el aviso (webhook) no llegue.
// Usa la misma verificación y la misma entrega atómica e idempotente que el retorno del checkout.
const db = require('./db');
const settings = require('./settings');
const payments = require('./payments');
const orders = require('./orders');

async function run() {
  // Solo órdenes de los últimos 3 días y con más de 2 minutos (el cliente aún puede estar pagando). Siempre con límite.
  const pending = await db.query("SELECT * FROM orders WHERE status = 'pendiente' AND created_at > DATE_SUB(NOW(), INTERVAL 3 DAY) AND created_at < DATE_SUB(NOW(), INTERVAL 2 MINUTE) ORDER BY id DESC LIMIT 40");
  if (!pending.length) return 0;
  const ss = await settings.getAllSettings();
  let settled = 0;
  for (const o of pending) {
    try {
      if (o.provider === 'mercadopago' && ss.mercadopago_access_token) {
        const found = await payments.searchMercadoPagoPayments({ accessToken: ss.mercadopago_access_token, externalReference: String(o.id) });
        const pay = found.find((p) => !orders.checkMercadoPagoPayment(p, o));
        if (pay && (await orders.settleOrder(o.id, String(pay.id))).ok) settled++;
      } else if (o.provider === 'paypal' && o.provider_ref && ss.paypal_client_id && ss.paypal_secret) {
        const cfg = { clientId: ss.paypal_client_id, secret: ss.paypal_secret, mode: ss.paypal_mode || 'sandbox', orderId: o.provider_ref };
        let ppo = await payments.getPaypalOrder(cfg);
        if (ppo.status === 'APPROVED') ppo = await payments.capturePaypalOrder(cfg); // aprobada por el cliente pero nunca capturada
        if (!orders.checkPaypalCapture(ppo, o) && (await orders.settleOrder(o.id, o.provider_ref)).ok) settled++;
      }
    } catch (e) { console.error('[reconcile] orden', o.id, e.message); }
  }
  return settled;
}
module.exports = { run };
