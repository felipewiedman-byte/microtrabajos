const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../lib/db');
const settings = require('../lib/settings');
const chain = require('../lib/chain');
const r2 = require('../lib/r2');
const { activatePlan } = require('../lib/plans');
const { wrap, need, adminOnly, audit, dropUserState, killSessions } = require('../lib/util');
const router = express.Router();
router.use(need, adminOnly);

// Campos editables de Ajustes, por sección
const FIELDS = {
  marca: [['site_name', 'Nombre del sitio', 'text'], ['tagline', 'Lema', 'text'], ['logo', 'Logo', 'image', 'PNG, JPG o WEBP. Se sube a tu R2.'], ['favicon', 'Ícono de pestaña (favicon)', 'image', 'El que se ve en la pestaña del navegador y en Google. PNG cuadrado, mínimo 48×48 (ideal 192×192).'], ['accent', 'Color principal', 'color'], ['support_email', 'Correo de contacto', 'text'], ['legal_name', 'Responsable legal: nombre o razón social', 'text', 'Aparece en la Política de privacidad (Ley 1581). Ej.: Felipe Wiedman o tu empresa S.A.S.'], ['legal_id', 'Responsable legal: NIT o cédula', 'text'], ['legal_address', 'Responsable legal: ciudad y dirección', 'text']],
  certificado: [['cert_logo', 'Logo del certificado', 'image', 'Para fondo CLARO (letras oscuras). PNG con fondo transparente, 800 × 240 px (proporción 10:3). En el PDF se ajusta a un máximo de 220 × 62 pt. Solo PNG o JPG. Si lo dejas vacío se usa el logo de Marca.'],
    ['cert_bg', 'Fondo del certificado (opcional)', 'image', 'Reemplaza el marco, las esquinas y los cubos. Tamaño A4 vertical: 1240 × 1754 px (150 ppp), ideal 2480 × 3508 px (300 ppp), proporción 1:1,414. PNG o JPG. Deja libre y claro el centro (texto oscuro encima) y ~140 px arriba para el logo.']],
  textos: [['hero_title', 'Título de la portada', 'text'], ['hero_subtitle', 'Subtítulo de la portada', 'textarea'], ['hero_cta', 'Texto del botón principal', 'text'],
    ['footer_text', 'Pie de página', 'textarea'], ['legal_notice', 'Aviso legal del certificado', 'textarea'], ['terms_text', 'Términos de uso', 'textarea'], ['privacy_text', 'Política de privacidad', 'textarea']],
  seo: [['seo_title', 'Título SEO (≈60 caracteres)', 'text'], ['seo_description', 'Descripción SEO (≈155 caracteres)', 'textarea'], ['seo_keywords', 'Palabras clave (separadas por coma)', 'text'], ['seo_image', 'Imagen al compartir (1200×630)', 'image'], ['google_verification', 'Google Search Console: pega aquí la etiqueta completa o solo el código de verificación', 'text']],
  pagos: [['mp_enabled', 'Activar Mercado Pago', 'bool'], ['mp_mode', 'Mercado Pago · Modo', 'mpmode'], ['mp_public_key', 'Mercado Pago · Public Key (real)', 'text'], ['mp_access_token', 'Mercado Pago · Access Token (real)', 'secret'], ['mp_test_public_key', 'Mercado Pago · Public Key de prueba', 'text'], ['mp_test_access_token', 'Mercado Pago · Access Token de prueba', 'secret'], ['mp_webhook_secret', 'Mercado Pago · Clave secreta de Webhooks (opcional)', 'secret'],
    ['paypal_enabled', 'Activar PayPal', 'bool'], ['paypal_mode', 'PayPal · Modo', 'mode'], ['paypal_client_id', 'PayPal · Client ID', 'text'], ['paypal_secret', 'PayPal · Secret', 'secret']],
  correo: [['smtp_host', 'Servidor SMTP', 'text', 'Brevo: smtp-relay.brevo.com'], ['smtp_port', 'Puerto', 'text', '587'], ['smtp_user', 'Usuario (login SMTP)', 'text', 'El "Login" que muestra Brevo, no la clave'], ['smtp_pass', 'Clave SMTP', 'secret'], ['mail_from', 'Remitente', 'text', 'Ejemplo: Autoría <no-responder@wiedmanrecords.com>']],
  google: [['google_enabled', 'Activar acceso con Google', 'bool'], ['google_client_id', 'Google · ID de cliente', 'text'], ['google_client_secret', 'Google · Secreto de cliente', 'secret']],
};

router.get('/', wrap(async (req, res) => {
  const q = async (sql) => (await db.query(sql))[0][0];
  const stats = {
    users: (await q('SELECT COUNT(*) n FROM users')).n, works: (await q('SELECT COUNT(*) n FROM works')).n,
    regs: (await q('SELECT COUNT(*) n FROM registrations')).n, today: (await q('SELECT COUNT(*) n FROM registrations WHERE registered_at >= UTC_DATE()')).n,
    paid: (await q("SELECT COALESCE(SUM(amount),0) t FROM payments WHERE status='aprobado' AND currency='COP'")).t,
    paying: (await q("SELECT COUNT(*) n FROM users WHERE plan_id<>'gratis' AND plan_until > UTC_TIMESTAMP()")).n,
  };
  // Espacio en R2 y costo estimado (precios públicos de Cloudflare: 10 GB gratis y US$0,015 por GB al mes)
  const [[sp]] = await db.query('SELECT COALESCE(SUM(size_bytes),0) b, COUNT(*) n FROM work_files WHERE stored_as IS NOT NULL');
  const gb = Number(sp.b) / 1073741824; const R2_FREE = 10, R2_GB = 0.015;
  const storage = { gb, files: sp.n, free: R2_FREE, cost: Math.max(0, gb - R2_FREE) * R2_GB };
  const [topUse] = await db.query("SELECT u.name, u.email, u.plan_id, COALESCE(SUM(f.size_bytes),0) b FROM work_files f JOIN works w ON w.id=f.work_id JOIN users u ON u.id=w.user_id WHERE f.stored_as IS NOT NULL GROUP BY u.id ORDER BY b DESC LIMIT 5");
  const [latest] = await db.query('SELECT r.code, r.registered_at, w.title, u.name FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id ORDER BY r.id DESC LIMIT 8');
  const [ks] = await db.query('SELECT k FROM settings'); const set = new Set(ks.map((x) => x.k));
  const S = res.locals.S;
  const setup = [['Nombre y color del sitio', set.has('site_name') || set.has('accent'), '/admin/ajustes/marca'], ['Textos de la portada', set.has('hero_title'), '/admin/ajustes/textos'],
    ['Logo', !!S.logo, '/admin/ajustes/marca'], ['Imagen y textos SEO', !!S.seo_image && set.has('seo_title'), '/admin/ajustes/seo'],
    ['Claves de pago (Mercado Pago o PayPal)', S.mp_enabled === '1' || S.paypal_enabled === '1', '/admin/ajustes/pagos'], ['Términos y privacidad', set.has('terms_text') && set.has('privacy_text'), '/admin/ajustes/textos']];
  res.render('admin/index', { setup, stats, storage, topUse, latest, adm: 'index', title: 'Administración' });
}));

router.get('/usuarios', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  const f = ['admin', 'pago', 'bloq'].includes(req.query.f) ? req.query.f : 'todos';
  const where = []; const args = [];
  if (q) { where.push('(u.email LIKE ? OR u.name LIKE ?)'); args.push(`%${q}%`, `%${q}%`); }
  if (f === 'admin') where.push('u.is_admin=1');
  if (f === 'bloq') where.push('u.disabled=1');
  if (f === 'pago') where.push("u.plan_id<>'gratis' AND u.plan_until > UTC_TIMESTAMP()");
  const [users] = await db.query(
    `SELECT u.id,u.name,u.email,u.created_at,u.plan_id,u.plan_until,u.is_admin,u.disabled,u.avatar_v,
            (SELECT COUNT(*) FROM works w WHERE w.user_id=u.id) obras FROM users u
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY u.id DESC LIMIT 200`, args);
  const [[c]] = await db.query("SELECT COUNT(*) todos, SUM(is_admin=1) admin, SUM(disabled=1) bloq, SUM(plan_id<>'gratis' AND plan_until > UTC_TIMESTAMP()) pago FROM users");
  const [plans] = await db.query('SELECT id,name FROM plans ORDER BY sort');
  res.render('admin/usuarios', { users, plans, q, f, counts: c, adm: 'usuarios', title: 'Usuarios' });
}));

router.post('/usuarios/:id', wrap(async (req, res) => {
  const id = Number(req.params.id); const b = req.body;
  const [[plan]] = await db.query('SELECT id FROM plans WHERE id=?', [b.plan_id]);
  if (!plan) return res.sendStatus(400);
  const self = id === req.session.user.id;
  const days = Math.max(0, Math.min(3650, Number(b.days) || 0));
  if (days) { await db.query("UPDATE users SET plan_id=?, plan_until=NULL WHERE id=?", [plan.id, id]); if (plan.id !== 'gratis') await activatePlan(id, plan.id, days); }
  await db.query('UPDATE users SET is_admin=?, disabled=? WHERE id=?', [self ? 1 : b.is_admin ? 1 : 0, self ? 0 : b.disabled ? 1 : 0, id]);
  if (b.new_password && String(b.new_password).length >= 8) { await db.query('UPDATE users SET password_hash=? WHERE id=?', [await bcrypt.hash(b.new_password, 11), id]); await killSessions(id); }   // solo si cambió la contraseña
  dropUserState(id); await audit(req, 'admin_user', id); res.redirect('/admin/usuarios');
}));

router.get('/coincidencias', wrap(async (req, res) => {
  const [rows] = await db.query(`SELECT m.id, m.similarity, m.seconds, m.owner_status, m.declared, m.declared_note, m.created_at, w.title nueva, u.email nueva_email, ow.title anterior, ou.email anterior_email, r.code nueva_code, r2.code anterior_code
    FROM audio_matches m LEFT JOIN works w ON w.id=m.work_id LEFT JOIN works ow ON ow.id=m.other_work_id JOIN users u ON u.id=m.user_id JOIN users ou ON ou.id=m.other_user_id
    LEFT JOIN audio_fp f ON f.id=m.fp_id LEFT JOIN registrations r ON r.id=f.registration_id LEFT JOIN audio_fp f2 ON f2.id=m.other_fp_id LEFT JOIN registrations r2 ON r2.id=f2.registration_id
    ORDER BY m.id DESC LIMIT 300`);
  res.render('admin/coincidencias', { rows, adm: 'coincidencias', title: 'Coincidencias de audio' });
}));
router.get('/planes', wrap(async (req, res) => {
  const [plans] = await db.query('SELECT * FROM plans ORDER BY sort');
  res.render('admin/planes', { plans, adm: 'planes', title: 'Planes y precios' });
}));
router.post('/planes/:id', wrap(async (req, res) => {
  const b = req.body; const n = (v, d = 0) => (Number.isFinite(Number(v)) && v !== '' ? Math.max(0, Number(v)) : d);
  await db.query(`UPDATE plans SET name=?, tagline=?, price=?, price_usd=?, registros_mes=?, storage_mb=?, max_file_mb=?, coautores=?, licencias=?, api=?, evidencia=?, captura_mes=?, lote=?, terceros=?, marca=?, reporte=?, rss=?, rss_feeds=?, rss_catalogo=?, highlight=?, active=?, sort=? WHERE id=?`,
    [String(b.name).slice(0, 60), String(b.tagline || '').slice(0, 200), Math.round(n(b.price)), n(b.price_usd), b.registros_mes === '' ? null : Math.round(n(b.registros_mes)),
      Math.round(n(b.storage_mb)), Math.round(n(b.max_file_mb)), b.coautores ? 1 : 0, b.licencias ? 1 : 0, b.api ? 1 : 0, b.evidencia ? 1 : 0, Math.round(n(b.captura_mes)), b.lote ? 1 : 0, b.terceros ? 1 : 0, b.marca ? 1 : 0, b.reporte ? 1 : 0, b.rss ? 1 : 0, Math.round(n(b.rss_feeds)), b.rss_catalogo === '' ? null : Math.round(n(b.rss_catalogo)), b.highlight ? 1 : 0,
      req.params.id === 'gratis' ? 1 : b.active ? 1 : 0, Math.round(n(b.sort)), req.params.id]);
  await audit(req, 'admin_plan', req.params.id); res.redirect('/admin/planes');
}));

router.post('/correo/prueba', wrap(async (req, res) => {
  for (const [k, , type] of FIELDS.correo) { const v = req.body[k]; if (v === undefined || (type === 'secret' && !v)) continue; await settings.set(k, String(v).trim().slice(0, 600)); }
  const mail = require('../lib/mail'); const [[u]] = await db.query('SELECT email FROM users WHERE id=?', [req.session.user.id]);
  const S = settings.pub(await settings.all()); const ok = await mail.send(S, u.email, 'Prueba de correo', 'Correo de prueba', '<p>Si lees esto, el envío de correos de tu sitio funciona.</p>');
  res.redirect('/admin/ajustes/correo?prueba=' + (ok ? 'ok' : 'error') + (ok ? '' : '&m=' + encodeURIComponent(mail.lastError() || 'Faltan datos')));
}));
router.get('/ajustes/:sec?', wrap(async (req, res) => {
  const sec = FIELDS[req.params.sec] ? req.params.sec : 'marca';
  const S = await settings.all();
  const fields = FIELDS[sec].map(([k, label, type, help]) => ({ k, label, type, help, value: type === 'secret' ? '' : S[k], hasSecret: type === 'secret' && !!S[k] }));
  res.render('admin/ajustes', { sec, fields, saved: req.query.ok, prueba: req.query.prueba, pm: req.query.m, adm: 'aj-' + sec, title: 'Ajustes', mediaUrl: settings.mediaUrl, base: res.locals.BASE_URL });
}));
router.post('/ajustes/:sec', wrap(async (req, res) => {
  const sec = FIELDS[req.params.sec]; if (!sec) return res.sendStatus(404);
  for (const [k, , type] of sec) {
    let v = req.body[k];
    if (type === 'bool') v = req.body[k] ? '1' : '0';
    else if (type === 'secret') { if (!v) continue; v = String(v).trim(); }
    else if (v === undefined) continue;
    else if (type === 'color') v = /^#[0-9a-fA-F]{6}$/.test(v) ? v : '#4f46e5';
    else if (type === 'mpmode') v = v === 'prueba' ? 'prueba' : 'real';
    else if (type === 'mode') v = v === 'live' ? 'live' : 'sandbox';
    else if (type === 'image') v = /^(media:[0-9a-f]{32}\.(png|jpe?g|webp|gif|ico)|https?:\/\/\S+|)$/.test(String(v).trim()) ? String(v).trim() : '';
    else v = String(v).slice(0, k.endsWith('_text') ? 20000 : 600);
    await settings.set(k, v);
  }
  await audit(req, 'admin_settings', req.params.sec); res.redirect(`/admin/ajustes/${req.params.sec}?ok=1`);
}));
// Subida del logo/imagen SEO directo a R2 (carpeta site/)
router.post('/api/subida', wrap(async (req, res) => {
  const ext = String(req.body.ext || '').toLowerCase().replace('jpeg', 'jpg');
  if (!['png', 'jpg', 'webp', 'gif', 'ico'].includes(ext)) return res.status(400).json({ error: 'Formato no permitido' });
  const name = crypto.randomBytes(16).toString('hex') + '.' + ext;
  res.json({ name: 'media:' + name, url: await r2.presignPut('site/' + name) });
}));

router.get('/pagos', wrap(async (req, res) => {
  const f = ['aprobado', 'pendiente', 'rechazado', 'vencido'].includes(req.query.f) ? req.query.f : 'todos';
  const [pays] = await db.query(`SELECT p.*, u.email, pl.name plan_name FROM payments p JOIN users u ON u.id=p.user_id JOIN plans pl ON pl.id=p.plan_id ${f !== 'todos' ? 'WHERE p.status=?' : ''} ORDER BY p.id DESC LIMIT 200`, f !== 'todos' ? [f] : []);
  const [[c]] = await db.query("SELECT COUNT(*) todos, SUM(status='aprobado') aprobado, SUM(status='pendiente') pendiente, SUM(status='rechazado') rechazado, SUM(status='vencido') vencido, COALESCE(SUM(CASE WHEN status='aprobado' AND currency='COP' THEN amount END),0) total_cop, COALESCE(SUM(CASE WHEN status='aprobado' AND currency='USD' THEN amount END),0) total_usd FROM payments");
  res.render('admin/pagos', { pays, f, counts: c, adm: 'pagos', title: 'Pagos' });
}));

async function regsData(q) {
  const [regs] = await db.query(`SELECT r.id, r.code, r.registered_at, r.file_hash, r.anchor_status, (r.ots IS NOT NULL) has_ots, (r.tsr IS NOT NULL) has_tsr, (r.sig IS NOT NULL) has_sig, w.title, w.type, u.email
    FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id ${q ? 'WHERE r.code LIKE ? OR w.title LIKE ? OR u.email LIKE ? OR r.file_hash LIKE ?' : ''} ORDER BY r.id DESC LIMIT 200`,
    q ? [`${q}%`, `%${q}%`, `%${q}%`, `${q}%`] : []);
  const [[s]] = await db.query("SELECT COUNT(*) total, SUM(registered_at >= UTC_DATE()) hoy, SUM(anchor_status='anclado') btc, SUM(tsr IS NOT NULL) tsa, SUM(sig IS NOT NULL) firmados FROM registrations");
  return { regs, stats: s };
}
router.get('/registros', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  res.render('admin/registros', { ...(await regsData(q)), q, audit: null, adm: 'registros', title: 'Registros' });
}));
router.post('/registros/auditar', wrap(async (req, res) => {
  // Por tandas de 5.000: la auditoría no carga todo el libro en memoria
  let after = 0; let prev = chain.GENESIS; let total = 0; let res0 = { ok: true };
  for (;;) {
    const [rows] = await db.query('SELECT id,file_hash,user_id,prev_hash,entry_hash,registered_at FROM registrations WHERE id>? ORDER BY id LIMIT 5000', [after]);
    if (!rows.length) break;
    res0 = chain.verifyChain(rows, prev); total += rows.length; if (!res0.ok) break;
    prev = res0.last; after = rows[rows.length - 1].id;
  }
  res.render('admin/registros', { ...(await regsData('')), q: '', audit: { ok: res0.ok, brokenAt: res0.brokenAt, total }, adm: 'registros', title: 'Registros' });
}));

module.exports = router;
