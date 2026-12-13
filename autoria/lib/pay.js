// Mercado Pago (Checkout Pro) y PayPal (Orders v2). Las claves se leen de los ajustes del administrador.
const MP = 'https://api.mercadopago.com';
// Toda llamada a un proveedor tiene tiempo máximo: si se cuelga, no deja colgado al comprador ni al worker
const f = (url, o = {}) => fetch(url, { ...o, signal: AbortSignal.timeout(15000) });
const json = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t }; } };

async function mpPreference(s, { title, price, paymentId, baseUrl }) {
  const r = await f(MP + '/checkout/preferences', {
    method: 'POST', headers: { Authorization: 'Bearer ' + s.mp_access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ title, quantity: 1, unit_price: Number(price), currency_id: 'COP' }],
      statement_descriptor: 'OAVPAY*AUTORIA',   // nombre en el resumen de la tarjeta (máx. 16 letras en Checkout Pro)
      external_reference: 'AUT-' + paymentId,   // prefijo propio: la cuenta de Mercado Pago puede compartirse con otros sitios
      back_urls: { success: baseUrl + '/pago/resultado?p=1', failure: baseUrl + '/pago/resultado?p=1', pending: baseUrl + '/pago/resultado?p=1' },
      ...(baseUrl.startsWith('https') ? { auto_return: 'approved', notification_url: baseUrl + '/webhooks/mercadopago' } : {}),
    }),
  });
  const j = await json(r); if (!r.ok || !j.init_point) throw new Error('Mercado Pago: ' + (j.message || r.status));
  return j.init_point;
}
async function mpPayment(s, id) {
  const r = await f(`${MP}/v1/payments/${encodeURIComponent(id)}`, { headers: { Authorization: 'Bearer ' + s.mp_access_token } });
  if (r.status >= 500) throw new Error('Mercado Pago no disponible (' + r.status + ')');
  return r.ok ? json(r) : null;
}
// Pagos de una preferencia (por external_reference): sirve para recuperar pagos cuyo aviso nunca llegó
async function mpSearch(s, ref) {
  const r = await f(`${MP}/v1/payments/search?external_reference=${encodeURIComponent(ref)}&sort=date_created&criteria=desc&limit=10`, { headers: { Authorization: 'Bearer ' + s.mp_access_token } });
  if (r.status >= 500) throw new Error('Mercado Pago no disponible (' + r.status + ')');
  return r.ok ? ((await json(r)).results || []) : [];
}

const ppBase = (s) => (s.paypal_mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');
async function ppToken(s) {
  const r = await f(ppBase(s) + '/v1/oauth2/token', {
    method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${s.paypal_client_id}:${s.paypal_secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  const j = await json(r); if (!r.ok) throw new Error('PayPal: credenciales inválidas'); return j.access_token;
}
async function ppOrder(s, { amountUsd, paymentId, baseUrl, title }) {
  const t = await ppToken(s);
  const r = await f(ppBase(s) + '/v2/checkout/orders', {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{ reference_id: String(paymentId), description: title, amount: { currency_code: 'USD', value: Number(amountUsd).toFixed(2) } }],
      application_context: { return_url: baseUrl + '/pago/paypal/ok', cancel_url: baseUrl + '/pago/resultado?cancelado=1&p=1', user_action: 'PAY_NOW' },
    }),
  });
  const j = await json(r); const link = (j.links || []).find((l) => l.rel === 'approve');
  if (!r.ok || !link) throw new Error('PayPal: no se pudo crear la orden');
  return { id: j.id, url: link.href };
}
async function ppCapture(s, orderId) {
  const t = await ppToken(s);
  const r = await f(`${ppBase(s)}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', 'PayPal-Request-Id': 'cap-' + orderId },
  });
  return json(r);
}
async function ppGetOrder(s, orderId) {
  const t = await ppToken(s);
  const r = await f(`${ppBase(s)}/v2/checkout/orders/${encodeURIComponent(orderId)}`, { headers: { Authorization: 'Bearer ' + t } });
  return r.ok ? json(r) : null;
}
module.exports = { mpPreference, mpPayment, mpSearch, ppOrder, ppCapture, ppGetOrder };
