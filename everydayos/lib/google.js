'use strict';
// "Continuar con Google" (OAuth 2.0 / OpenID Connect, flujo de código con PKCE). Sin librerías externas.
// El token de identidad se pide directamente a Google por HTTPS desde el servidor (nunca pasa por el navegador)
// y aun así se validan emisor, destinatario, vencimiento, nonce y correo verificado.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const settings = require('./settings');
const { UserError } = require('./auth');

const AUTH = process.env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
const ISS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fail = (m) => Object.assign(new UserError(m), { expose: true });

async function cfg() {
  const s = await settings.getAllSettings();
  const id = String(s.google_client_id || '').trim(), secret = String(s.google_secret || '');
  return id && secret && s.google_on === '1' ? { id, secret, site: String(s.site_url || '').replace(/\/+$/, '') } : null;
}
// La dirección registrada en Google debe coincidir exactamente: se usa la "Dirección del sitio" de Ajustes.
const baseUrl = (c, req) => c.site || `${req.protocol}://${req.get('host')}`;
const redirectUri = (base) => `${base}/auth/google/callback`;

async function start(req) {
  const c = await cfg(); if (!c) return null;
  const state = b64u(crypto.randomBytes(24)), nonce = b64u(crypto.randomBytes(24)), verifier = b64u(crypto.randomBytes(48));
  req.session.g = { state, nonce, verifier, at: Date.now() };
  const q = new URLSearchParams({ client_id: c.id, redirect_uri: redirectUri(baseUrl(c, req)), response_type: 'code', scope: 'openid email profile', state, nonce,
    code_challenge: b64u(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', prompt: 'select_account', access_type: 'online' });
  return `${AUTH}?${q}`;
}

// Devuelve { sub, email, name } o lanza un error con mensaje amable.
async function finish(req) {
  const c = await cfg(), g = req.session.g; delete req.session.g;
  if (!c) throw fail('El ingreso con Google no está activo.');
  if (req.query.error) throw fail(req.query.error === 'access_denied' ? 'Cancelaste el ingreso con Google.' : 'Google no autorizó el ingreso. Inténtalo de nuevo.');
  if (!g || !req.query.state || req.query.state !== g.state || Date.now() - g.at > 10 * 60000) throw fail('La solicitud venció. Inténtalo de nuevo.');
  const code = String(req.query.code || ''); if (!code || code.length > 2000) throw fail('Respuesta de Google no válida.');
  const r = await fetch(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri(baseUrl(c, req)), grant_type: 'authorization_code', code_verifier: g.verifier }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id_token) { console.error('[google] token:', r.status, j.error || ''); throw fail('No pudimos verificar tu cuenta de Google. Inténtalo de nuevo.'); }
  let p; try { p = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url').toString('utf8')); } catch { throw fail('Respuesta de Google no válida.'); }
  const t = Math.floor(Date.now() / 1000);
  if (!ISS.has(p.iss) || p.aud !== c.id || !(p.exp > t) || p.nonce !== g.nonce || !p.sub) throw fail('No pudimos verificar tu cuenta de Google.');
  if (!p.email || (p.email_verified !== true && p.email_verified !== 'true')) throw fail('Tu correo de Google no está verificado.');
  const email = String(p.email).toLowerCase().slice(0, 120);
  return { sub: String(p.sub).slice(0, 64), email, name: String(p.name || p.given_name || email.split('@')[0]).trim().slice(0, 60) || 'Usuario' };
}

// Cuenta de NEXORA para ese Google: por Google o, si no, por correo (Google confirmó que el correo es suyo, así que se vincula).
// Si no existe, se crea con una contraseña aleatoria que nadie conoce (puede definir una propia desde su perfil).
async function upsertUser(db, g) {
  const find = async () => {
    let rows = await db.query('SELECT id, is_suspended, google_sub FROM users WHERE google_sub = ? LIMIT 1', [g.sub]);
    if (!rows.length) rows = await db.query('SELECT id, is_suspended, google_sub FROM users WHERE email = ? LIMIT 1', [g.email]);
    return rows[0];
  };
  let u = await find();
  if (u) {
    if (u.is_suspended) throw fail('Esta cuenta está suspendida. Contacta a soporte.');
    if (!u.google_sub) await db.query('UPDATE users SET google_sub = ? WHERE id = ? AND google_sub IS NULL', [g.sub, u.id]);
    return { id: u.id, created: false };
  }
  const hash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
  try {
    const r = await db.query('INSERT INTO users (name, email, password_hash, plan, google_sub) VALUES (?, ?, ?, ?, ?)', [g.name, g.email, hash, 'free', g.sub]);
    return { id: r.insertId, created: true };
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') { u = await find(); if (u) return { id: u.id, created: false }; } // registro simultáneo
    throw err;
  }
}

module.exports = { cfg, start, finish, upsertUser, redirectUri, baseUrl };
