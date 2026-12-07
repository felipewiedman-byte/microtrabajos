'use strict';
// Cierre de órdenes de pago: verificación del pago y entrega del producto en UNA transacción.
// Si cualquier paso falla se deshace todo (la orden sigue "pendiente" y se puede reintentar por el
// retorno del checkout o el webhook): nunca queda una orden cobrada sin entregar.
const db = require('./db');
const store = require('./store');

// Comprueba que un pago de Mercado Pago corresponde EXACTAMENTE a esta orden.
// Devuelve null si es válido o el motivo del rechazo.
function checkMercadoPagoPayment(payment, order) {
  if (!payment || payment.status !== 'approved') return 'El pago aún no está aprobado.';
  if (String(payment.external_reference) !== String(order.id)) return 'El pago no corresponde a esta orden.';
  if (String(payment.currency_id || '').toUpperCase() !== String(order.currency || '').toUpperCase()) return 'La moneda del pago no coincide.';
  const paid = Number(payment.transaction_amount);
  if (!Number.isFinite(paid) || Math.round(paid * 100) < Number(order.amount_cents)) return 'El monto pagado es menor al de la orden.';
  return null;
}

// Marca la orden como pagada y entrega el producto. Idempotente y segura ante llamadas simultáneas
// (retorno del navegador + webhook): la fila de la orden se bloquea mientras se procesa.
// Devuelve { ok, product } o { ok:false, error }.
async function settleOrder(orderId, providerRef) {
  return db.transaction(async (q) => {
    const rows = await q('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    const order = rows[0];
    if (!order) return { ok: false, error: 'Orden no encontrada' };
    if (providerRef) {
      // Un mismo pago no puede cerrar dos órdenes.
      const dup = await q("SELECT id FROM orders WHERE provider_ref = ? AND id <> ? AND status = 'pagado' LIMIT 1", [String(providerRef), orderId]);
      if (dup.length) return { ok: false, error: 'Ese pago ya se usó en otra orden.' };
    }
    if (order.status !== 'pagado') {
      await q("UPDATE orders SET status = 'pagado', provider_ref = COALESCE(?, provider_ref), paid_at = NOW() WHERE id = ?", [providerRef ? String(providerRef) : null, orderId]);
    }
    const prod = await q('SELECT * FROM products WHERE id = ?', [order.product_id]);
    const product = prod[0] || null;
    // Se entrega siempre que falte (también en órdenes ya marcadas pagadas por una versión anterior).
    if (product) await store.grantPurchase(order.user_id, product, orderId, q);
    return { ok: true, product, order };
  });
}

// PayPal: la captura debe ser COMPLETED y por el monto/moneda de la orden.
function checkPaypalCapture(capture, order) {
  if (!capture || capture.status !== 'COMPLETED') return 'El pago no se completó.';
  const cap = capture.purchase_units && capture.purchase_units[0] && capture.purchase_units[0].payments && capture.purchase_units[0].payments.captures && capture.purchase_units[0].payments.captures[0];
  if (cap && cap.amount) {
    if (String(cap.amount.currency_code).toUpperCase() !== String(order.currency).toUpperCase()) return 'La moneda del pago no coincide.';
    if (Math.round(Number(cap.amount.value) * 100) < Number(order.amount_cents)) return 'El monto pagado es menor al de la orden.';
  }
  return null;
}

module.exports = { checkMercadoPagoPayment, checkPaypalCapture, settleOrder };
