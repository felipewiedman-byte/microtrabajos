// Mercado Pago (Checkout Pro) y PayPal (Orders v2). Las claves se leen de los ajustes del administrador.
const MP = 'https://api.mercadopago.com';
const json = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t }; } };

async function mpPreference(s, { title, price, paymentId, baseUrl }) {
  const r = await fetch(MP + '/checkout/preferences', {
    method: 'POST', headers: { Authorization: 'Bearer ' + s.mp_access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ title, quantity: 1, unit_price: Number(price), currency_id: 'COP' }],
      external_reference: String(paymentId),
      back_urls: { success: baseUrl + '/pago/resultado', failure: baseUrl + '/pago/resultado', pending: baseUrl + '/pago/resultado' },
      ...(baseUrl.startsWith('https') ? { auto_return: 'approved', notification_url: baseUrl + '/webhooks/mercadopago' } : {}),
    }),
  });
  const j = await json(r); if (!r.ok || !j.init_point) throw new Error('Mercado Pago: ' + (j.message || r.status));
  return j.init_point;
}
async function mpPayment(s, id) {
  const r = await fetch(`${MP}/v1/payments/${encodeURIComponent(id)}`, { headers: { Authorization: 'Bearer ' + s.mp_access_token } });
  return r.ok ? json(r) : null;
}

const ppBase = (s) => (s.paypal_mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');
async function ppToken(s) {
  const r = await fetch(ppBase(s) + '/v1/oauth2/token', {
    method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${s.paypal_client_id}:${s.paypal_secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  const j = await json(r); if (!r.ok) throw new Error('PayPal: credenciales inválidas'); return j.access_token;
}
async function ppOrder(s, { amountUsd, paymentId, baseUrl, title }) {
  const t = await ppToken(s);
  const r = await fetch(ppBase(s) + '/v2/checkout/orders', {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{ reference_id: String(paymentId), description: title, amount: { currency_code: 'USD', value: Number(amountUsd).toFixed(2) } }],
      application_context: { return_url: baseUrl + '/pago/paypal/ok', cancel_url: baseUrl + '/pago/resultado?cancelado=1', user_action: 'PAY_NOW' },
    }),
  });
  const j = await json(r); const link = (j.links || []).find((l) => l.rel === 'approve');
  if (!r.ok || !link) throw new Error('PayPal: no se pudo crear la orden');
  return { id: j.id, url: link.href };
}
async function ppCapture(s, orderId) {
  const t = await ppToken(s);
  const r = await fetch(`${ppBase(s)}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
  });
  return json(r);
}
module.exports = { mpPreference, mpPayment, ppOrder, ppCapture };
