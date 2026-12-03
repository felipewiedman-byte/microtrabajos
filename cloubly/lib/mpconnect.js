// "Conectar con Mercado Pago" (OAuth) para que un negocio autorice a Cloubly a cobrar en su nombre y
// Cloubly reciba una comisión por venta (marketplace_fee). Mismo patrón que lib/google.js.
const crypto = require('crypto');
const { settings, now } = require('./db');
const secrets = require('./secrets');

const AUTH = process.env.MP_AUTH_URL || 'https://auth.mercadopago.com/authorization';
const TOKEN = process.env.MP_OAUTH_TOKEN_URL || 'https://api.mercadopago.com/oauth/token';
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const cfg = () => { const id = String(settings().mp_marketplace_id || '').trim(), secret = secrets.appGet('mp_marketplace_secret'); return id && secret && settings().mp_marketplace_on === '1' ? { id, secret } : null; };
const on = () => !!cfg();
const redirectUri = (base) => `${base}/panel/pagos/mp-callback`;

function start(req, base) {
  const c = cfg(); if (!c) return null;
  const state = b64u(crypto.randomBytes(24));
  req.session.mpc = { state, at: Date.now() };
  const q = new URLSearchParams({ client_id: c.id, response_type: 'code', platform_id: 'mp', redirect_uri: redirectUri(base), state });
  return `${AUTH}?${q}`;
}

// Devuelve { access_token, refresh_token, user_id, public_key, expires_at } o lanza un error con mensaje amable.
async function finish(req, base) {
  const c = cfg(), s = req.session.mpc; delete req.session.mpc;
  const fail = (m) => Object.assign(new Error(m), { expose: true, status: 400 });
  if (!c) throw fail('El cobro con comisión de plataforma no está activo.');
  if (req.query.error) throw fail('Cancelaste la conexión con Mercado Pago.');
  if (!s || !req.query.state || req.query.state !== s.state || Date.now() - s.at > 10 * 60000) throw fail('La solicitud venció. Intenta de nuevo.');
  const code = String(req.query.code || ''); if (!code || code.length > 2000) throw fail('Respuesta de Mercado Pago no válida.');
  const r = await fetch(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ client_id: c.id, client_secret: c.secret, grant_type: 'authorization_code', code, redirect_uri: redirectUri(base) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) { console.error('[Vitrina] Conexión Mercado Pago:', r.status, j.message || ''); throw fail('Mercado Pago no autorizó la conexión. Intenta de nuevo.'); }
  return { access_token: j.access_token, refresh_token: j.refresh_token || '', user_id: j.user_id, public_key: j.public_key || '', expires_at: now() + (Number(j.expires_in) || 21600) * 1000 };
}

// Access token vigente del negocio: lo renueva solo si está por vencer (o ya venció). '' si no hay conexión.
async function tokenFor(shopId) {
  const c = cfg(); if (!c) return '';
  const tok = secrets.get(shopId, 'mp_oauth_token'); if (!tok) return '';
  const exp = Number(secrets.get(shopId, 'mp_oauth_exp')) || 0;
  if (exp > now() + 60000) return tok;
  const refresh = secrets.get(shopId, 'mp_oauth_refresh');
  if (!refresh) return tok; // sin refresh guardado: se usa el que haya, Mercado Pago responderá 401 si venció
  try {
    const r = await fetch(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ client_id: c.id, client_secret: c.secret, grant_type: 'refresh_token', refresh_token: refresh }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) return tok;
    secrets.set(shopId, 'mp_oauth_token', j.access_token);
    if (j.refresh_token) secrets.set(shopId, 'mp_oauth_refresh', j.refresh_token);
    secrets.set(shopId, 'mp_oauth_exp', String(now() + (Number(j.expires_in) || 21600) * 1000));
    return j.access_token;
  } catch (e) { console.error('[Vitrina] Renovación Mercado Pago:', e.message); return tok; }
}
module.exports = { on, start, finish, tokenFor };
