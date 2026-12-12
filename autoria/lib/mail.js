// Correo saliente por SMTP (Brevo u otro). Sin SMTP_* en el .env, no envía y la app sigue funcionando.
const crypto = require('crypto');
const db = require('./db');
let tr = null; let lastError = '';
const settings = require('./settings');
// Credenciales: primero las del Admin (cifradas en la base de datos); si no hay, las del .env
async function cfg() {
  const S = await settings.all(); const e = process.env;
  const c = { host: S.smtp_host || e.SMTP_HOST, port: Number(S.smtp_port || e.SMTP_PORT || 587), user: S.smtp_user || e.SMTP_USER, pass: S.smtp_pass || e.SMTP_PASS, from: S.mail_from || e.MAIL_FROM };
  c.ok = !!(c.host && c.user && c.pass); return c;
}
const enabled = () => cfgSync.ok;
let cfgSync = { ok: false };
const refresh = () => cfg().then((c) => { cfgSync = c; return c; }).catch(() => cfgSync);
refresh(); setInterval(refresh, 30000).unref();
function transport(c) {
  const k = `${c.host}|${c.port}|${c.user}|${c.pass}`;
  if (!tr || tr.k !== k) { tr = { k, t: require('nodemailer').createTransport({ host: c.host, port: c.port, secure: c.port === 465, auth: { user: c.user, pass: c.pass } }) }; }
  return tr.t;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function layout(S, title, body, btn) {
  const acc = '#1db954';
  return `<div style="background:#f4f4f4;padding:24px 12px;font-family:Arial,Helvetica,sans-serif"><div style="max-width:520px;margin:auto;background:#fff;border-radius:8px;overflow:hidden"><div style="background:#000;color:#fff;padding:18px 24px;font-size:18px;font-weight:bold">${esc(S.site_name || 'Autoría')}</div><div style="padding:26px 24px;color:#222;font-size:15px;line-height:1.6"><h2 style="margin:0 0 12px;font-size:20px">${esc(title)}</h2>${body}${btn ? `<p style="margin:24px 0"><a href="${esc(btn[1])}" style="background:${acc};color:#000;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;display:inline-block">${esc(btn[0])}</a></p><p style="font-size:12px;color:#777;word-break:break-all">Si el botón no funciona, copia este enlace en tu navegador:<br>${esc(btn[1])}</p>` : ''}</div><div style="padding:14px 24px;background:#fafafa;color:#888;font-size:12px">Este mensaje se envió automáticamente. Si no esperabas este correo, puedes ignorarlo.</div></div></div>`;
}
async function send(S, to, subject, title, body, btn) {
  const c = await refresh(); if (!c.ok) return false;
  try { await transport(c).sendMail({ from: c.from || c.user, to, subject, html: layout(S, title, body, btn), text: `${title}\n\n${body.replace(/<[^>]+>/g, '')}\n${btn ? btn[1] : ''}` }); return true; }
  catch (e) { console.warn('correo falló:', e.message); lastError = e.message; return false; }
}
// Tokens de un solo uso (se guarda solo el hash)
async function newToken(userId, kind, hours) {
  const t = crypto.randomBytes(32).toString('hex');
  await db.query('UPDATE auth_tokens SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND kind=? AND used_at IS NULL', [userId, kind]);
  await db.query('INSERT INTO auth_tokens (user_id,kind,token_hash,expires_at) VALUES (?,?,?,UTC_TIMESTAMP() + INTERVAL ? HOUR)', [userId, kind, crypto.createHash('sha256').update(t).digest('hex'), hours]);
  return t;
}
async function useToken(t, kind) {
  const h = crypto.createHash('sha256').update(String(t || '')).digest('hex');
  const [[r]] = await db.query('SELECT id, user_id FROM auth_tokens WHERE token_hash=? AND kind=? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()', [h, kind]);
  if (!r) return null;
  const [u] = await db.query('UPDATE auth_tokens SET used_at=UTC_TIMESTAMP() WHERE id=? AND used_at IS NULL', [r.id]);
  return u.affectedRows ? r.user_id : null;
}
async function sendVerify(S, base, user) {
  const t = await newToken(user.id, 'verify', 48);
  return send(S, user.email, 'Confirma tu correo', 'Confirma tu correo', `<p>Hola ${esc(user.name.split(' ')[0])}, confirma que este correo es tuyo para proteger tu cuenta y poder recuperarla.</p><p>El enlace vale 48 horas.</p>`, ['Confirmar mi correo', `${base}/verificar?t=${t}`]);
}
async function sendReset(S, base, user) {
  const t = await newToken(user.id, 'reset', 1);
  return send(S, user.email, 'Restablece tu contraseña', 'Restablece tu contraseña', '<p>Recibimos una solicitud para cambiar tu contraseña. El enlace vale 1 hora y solo se puede usar una vez.</p><p>Si no fuiste tú, ignora este correo: tu contraseña no cambia.</p>', ['Crear nueva contraseña', `${base}/restablecer?t=${t}`]);
}
async function notifyAnchored(S, base, row) {
  return send(S, row.email, 'Tu registro quedó anclado en Bitcoin', 'Tu registro quedó anclado', `<p>La obra <b>${esc(row.title)}</b> ya quedó anclada en la red Bitcoin (${esc(row.anchor_ref || '')}). Esa es la prueba externa más fuerte de la fecha de tu registro.</p><p>Ya puedes descargar el certificado y el archivo de prueba .ots.</p>`, ['Ver mi certificado', `${base}/v/${row.code}`]);
}
module.exports = { lastError: () => lastError, refresh, enabled, send, newToken, useToken, sendVerify, sendReset, notifyAnchored };
