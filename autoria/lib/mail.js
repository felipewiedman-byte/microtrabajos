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
// Logo para correo: el del certificado (letras oscuras, fondo claro); si no hay, el del sitio sobre fondo negro; si no, el nombre en texto
const logoCache = new Map();
async function loadLogo(S) {
  const v = S.cert_logo || S.logo; const light = !!S.cert_logo;
  const m = /^media:([0-9a-f]{32}\.(png|jpe?g))$/.exec(v || ''); if (!m) return null;
  const hit = logoCache.get(m[1]); if (hit && Date.now() - hit.t < 600000) return hit.v;
  try {
    const o = await require('./r2').getObject('site/' + m[1]); const ch = []; for await (const c of o.Body) ch.push(c);
    const r = { buf: Buffer.concat(ch), type: m[2] === 'png' ? 'image/png' : 'image/jpeg', light }; logoCache.set(m[1], { t: Date.now(), v: r }); return r;
  } catch { return null; }
}
// logoSrc: 'cid:logo-autoria' en el correo real (adjunto en línea, se ve aunque el cliente bloquee imágenes remotas); data: URI en la vista previa
function layout(S, title, body, btn, opts = {}) {
  const acc = '#1db954', name = esc(S.site_name || 'Autoría'), base = esc(opts.base || '');
  const lg = opts.logo;
  const head = lg
    ? `<td align="center" style="background:${lg.light ? '#ffffff' : '#000000'};padding:30px 24px 26px"><img src="${opts.logoSrc}" alt="${name}" width="220" style="display:block;border:0;max-width:220px;max-height:66px;width:auto;height:auto;margin:0 auto"></td>`
    : `<td align="center" style="background:#000000;padding:28px 24px;color:#ffffff;font-size:20px;font-weight:bold;letter-spacing:.2px">${name}</td>`;
  const facts = (opts.facts || []).length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 4px;background:#f3f6f4;border-radius:6px"><tr><td style="padding:6px 18px">${opts.facts.map(([k, v], i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:11px 0;color:#5f6b64;font-size:13px;width:38%;vertical-align:top${i ? ';border-top:1px solid #e3e9e5' : ''}">${esc(k)}</td><td style="padding:11px 0;color:#111;font-size:14px;font-weight:bold;vertical-align:top${i ? ';border-top:1px solid #e3e9e5' : ''}">${esc(v)}</td></tr></table>`).join('')}</td></tr></table>` : '';
  const button = btn ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 10px"><tr><td style="background:${acc};border-radius:6px"><a href="${esc(btn[1])}" style="display:inline-block;padding:14px 28px;color:#000000;font-size:15px;font-weight:bold;text-decoration:none">${esc(btn[0])}</a></td></tr></table><p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#8a948e;word-break:break-all">Si el botón no funciona, copia este enlace en tu navegador:<br><a href="${esc(btn[1])}" style="color:#5f6b64">${esc(btn[1])}</a></p>` : '';
  const links = opts.base ? ['Términos|/terminos', 'Privacidad|/privacidad', 'Cómo verificar|/verificacion-tecnica'].map((x) => { const [t, h] = x.split('|'); return `<a href="${base}${h}" style="color:#9fe6b8;text-decoration:none">${t}</a>`; }).join(' &nbsp;·&nbsp; ') : '';
  const legal = [S.legal_name, S.legal_id].filter(Boolean).map(esc).join(' · ');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#eef1ef"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1ef"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:Arial,Helvetica,sans-serif">
<tr><td style="border-radius:6px 6px 0 0;overflow:hidden"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${head}</tr><tr><td style="background:${acc};height:5px;line-height:5px;font-size:0">&nbsp;</td></tr></table></td></tr>
<tr><td style="background:#ffffff;padding:34px 32px 30px;color:#2a2a2a;font-size:15px;line-height:1.65">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#000000;letter-spacing:-.3px">${esc(title)}</h1>${body}${facts}${button}</td></tr>
<tr><td style="background:#000000;border-radius:0 0 6px 6px;padding:24px 32px;text-align:center;font-size:12px;line-height:1.7;color:#a9b3ad">
<div style="color:#ffffff;font-size:14px;font-weight:bold">${name}</div>${S.tagline ? `<div>${esc(S.tagline)}</div>` : ''}
${links ? `<div style="margin-top:10px">${links}</div>` : ''}${S.support_email ? `<div style="margin-top:10px">¿Dudas? Escríbenos a <a href="mailto:${esc(S.support_email)}" style="color:#9fe6b8;text-decoration:none">${esc(S.support_email)}</a></div>` : ''}
${legal ? `<div style="margin-top:8px;color:#7d8782">${legal}</div>` : ''}<div style="margin-top:12px;color:#7d8782">Mensaje automático. Si no esperabas este correo, puedes ignorarlo.</div></td></tr>
</table></td></tr></table></body></html>`;
}
async function send(S, to, subject, title, body, btn, opts = {}) {
  const c = await refresh(); if (!c.ok) return false;
  try {
    const lg = await loadLogo(S); const base = opts.base || (process.env.BASE_URL || '').replace(/\/$/, '');
    const html = layout(S, title, body, btn, { ...opts, base, logo: lg, logoSrc: 'cid:logo-autoria' });
    const facts = (opts.facts || []).map(([k, v]) => `${k}: ${v}`).join('\n');
    await transport(c).sendMail({ from: c.from || c.user, to, subject, html,
      text: `${title}\n\n${body.replace(/<\/p>/g, '\n\n').replace(/<[^>]+>/g, '')}${facts ? '\n' + facts + '\n' : ''}\n${btn ? btn[0] + ': ' + btn[1] : ''}`,
      attachments: lg ? [{ filename: lg.type === 'image/png' ? 'logo.png' : 'logo.jpg', content: lg.buf, contentType: lg.type, cid: 'logo-autoria', contentDisposition: 'inline' }] : [] });
    return true;
  } catch (e) { console.warn('correo falló:', e.message); lastError = e.message; return false; }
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
  return send(S, row.email, 'Tu registro quedó anclado en Bitcoin', 'Tu registro quedó anclado', `<p>Tu obra ya quedó anclada en la red Bitcoin. Esa es la prueba externa más fuerte de la fecha de tu registro: nadie puede cambiarla después.</p><p>Ya puedes descargar el certificado y el archivo de prueba <b>.ots</b> desde la página de tu obra.</p>`, ['Ver mi certificado', `${base}/v/${row.code}`], { base, facts: [['Obra', row.title], ['Código de registro', row.code], ['Red', row.anchor_ref || 'Bitcoin']] });
}
async function notifyAnchoredResumen(S, base, x) {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return send(S, x.email, `${x.n} de tus registros quedaron anclados en Bitcoin`, 'Tus registros quedaron anclados', `<p><b>${x.n}</b> de tus obras ya quedaron confirmadas en la red Bitcoin. Esa es la prueba externa más fuerte de la fecha de cada registro: nadie puede cambiarla después.</p><p>Por ejemplo: ${x.titles.map((t) => '<b>' + esc(t) + '</b>').join(', ')}${x.n > x.titles.length ? ' y otras' : ''}.</p><p>Puedes descargar el certificado y el archivo de prueba <b>.ots</b> de cada una desde su página.</p>`, ['Ver mis obras', base + '/panel'], { base });
}
module.exports = { layout, loadLogo, lastError: () => lastError, refresh, enabled, send, newToken, useToken, sendVerify, sendReset, notifyAnchored, notifyAnchoredResumen };
