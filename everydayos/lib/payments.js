// Integración real con Mercado Pago y PayPal usando sus APIs REST (fetch global de Node 18+).
// Flujo elegido: "verificación al volver" (no depende de un webhook público configurado):
// 1) Se crea la preferencia/orden de pago con back_urls/return_url apuntando a nuestro servidor.
// 2) Cuando el comprador vuelve, consultamos el estado real del pago en la API del proveedor
//    antes de marcar la orden como pagada y desbloquear el producto.
// Mercado Pago también puede enviar un webhook real a /webhooks/mercadopago si se configura
// notification_url públicamente; ese handler usa la misma verificación por API.

// Ninguna llamada a un proveedor puede quedarse colgada: máximo 10 s.
const TIMEOUT_MS = 10000;
const call = (url, opts = {}) => fetch(url, { ...opts, signal: AbortSignal.timeout(TIMEOUT_MS) });
// MP_API_BASE / PP_API_BASE solo se usan en las pruebas automáticas (servidor falso); en producción no existen.
const mpBase = () => (process.env.MP_API_BASE || 'https://api.mercadopago.com').replace(/\/$/, '');

async function createMercadoPagoPreference({ accessToken, title, amount, currency, externalReference, successUrl, failureUrl, pendingUrl, notificationUrl }) {
  const res = await call(`${mpBase()}/checkout/preferences`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({
      items: [{ title, quantity: 1, currency_id: currency, unit_price: amount }],
      external_reference: externalReference,
      back_urls: { success: successUrl, failure: failureUrl, pending: pendingUrl },
      auto_return: 'approved',
      notification_url: notificationUrl,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Error creando preferencia de Mercado Pago');
  return data;
}

async function getMercadoPagoPayment({ accessToken, paymentId }) {
  // El id viaja dentro de la URL de la API: solo dígitos (evita `../` y otras rutas de la API con nuestro token).
  if (!/^\d{1,20}$/.test(String(paymentId))) throw new Error('Identificador de pago no válido');
  const res = await call(`${mpBase()}/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Error consultando pago de Mercado Pago');
  return data;
}

// Monedas que PayPal acepta para cobrar (COP, por ejemplo, NO está). Si el producto está en otra moneda se paga solo con Mercado Pago.
const PAYPAL_CURRENCIES = new Set(['AUD', 'BRL', 'CAD', 'CNY', 'CZK', 'DKK', 'EUR', 'HKD', 'HUF', 'ILS', 'JPY', 'MYR', 'MXN', 'TWD', 'NZD', 'NOK', 'PHP', 'PLN', 'GBP', 'SGD', 'SEK', 'CHF', 'THB', 'USD']);
const paypalSupports = (currency) => PAYPAL_CURRENCIES.has(String(currency || '').toUpperCase());

function paypalBaseUrl(mode) {
  if (process.env.PP_API_BASE) return process.env.PP_API_BASE.replace(/\/$/, '');
  return mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}

async function getPaypalAccessToken({ clientId, secret, mode }) {
  const res = await call(`${paypalBaseUrl(mode)}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`,
    },
    body: 'grant_type=client_credentials',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || 'Error autenticando con PayPal');
  return data.access_token;
}

async function createPaypalOrder({ clientId, secret, mode, amount, currency, externalReference, returnUrl, cancelUrl }) {
  const token = await getPaypalAccessToken({ clientId, secret, mode });
  const res = await call(`${paypalBaseUrl(mode)}/v2/checkout/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{ reference_id: externalReference, amount: { currency_code: currency, value: amount.toFixed(2) } }],
      application_context: { return_url: returnUrl, cancel_url: cancelUrl },
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Error creando orden de PayPal');
  return data;
}

async function capturePaypalOrder({ clientId, secret, mode, orderId }) {
  const token = await getPaypalAccessToken({ clientId, secret, mode });
  const res = await call(`${paypalBaseUrl(mode)}/v2/checkout/orders/${orderId}/capture`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  // Si ya se capturó antes (reintento tras un fallo nuestro), no es un error: el dinero ya está cobrado.
  if (!res.ok && Array.isArray(data.details) && data.details.some((d) => d.issue === 'ORDER_ALREADY_CAPTURED')) return { status: 'COMPLETED', alreadyCaptured: true };
  if (!res.ok) throw new Error(data.message || 'Error capturando orden de PayPal');
  return data;
}

// Para el revisor de pagos pendientes: busca los pagos de una orden y lee el estado de una orden de PayPal.
async function searchMercadoPagoPayments({ accessToken, externalReference }) {
  const res = await call(`${mpBase()}/v1/payments/search?external_reference=${encodeURIComponent(externalReference)}&sort=date_created&criteria=desc&limit=5`, { headers: { Authorization: `Bearer ${accessToken}` } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Error buscando pagos de Mercado Pago');
  return data.results || [];
}
async function getPaypalOrder({ clientId, secret, mode, orderId }) {
  const token = await getPaypalAccessToken({ clientId, secret, mode });
  const res = await call(`${paypalBaseUrl(mode)}/v2/checkout/orders/${encodeURIComponent(orderId)}`, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Error consultando orden de PayPal');
  return data;
}

module.exports = {
  searchMercadoPagoPayments,
  getPaypalOrder,
  paypalSupports,
  createMercadoPagoPreference,
  getMercadoPagoPayment,
  createPaypalOrder,
  capturePaypalOrder,
};
