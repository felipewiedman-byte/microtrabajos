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
  seo_wiedman: [['sw_title', 'Título (≈60 caracteres)', 'text'], ['sw_description', 'Descripción (≈155 caracteres)', 'textarea'], ['sw_keywords', 'Palabras clave (separadas por coma)', 'text'], ['sw_image', 'Imagen al compartir (1200×630)', 'image', 'La que se ve al compartir wiedmanrecords.com en WhatsApp, Facebook, X y Google. JPG o PNG 1200 × 630 px. Si la dejas vacía no se cambia la imagen actual.']],
  seo_distribucion: [['sd_title', 'Título (≈60 caracteres)', 'text'], ['sd_description', 'Descripción (≈155 caracteres)', 'textarea'], ['sd_keywords', 'Palabras clave (separadas por coma)', 'text'], ['sd_image', 'Imagen al compartir (1200×630)', 'image', 'La que se ve al compartir la sección de Distribución musical en WhatsApp, Facebook, X y Google. JPG o PNG 1200 × 630 px. Si la dejas vacía no se cambia la imagen actual.']],
  seo_radio: [['sr_title', 'Título (≈60 caracteres)', 'text'], ['sr_description', 'Descripción (≈155 caracteres)', 'textarea'], ['sr_keywords', 'Palabras clave (separadas por coma)', 'text'], ['sr_image', 'Imagen al compartir (1200×630)', 'image', 'La que se ve al compartir la Radio en WhatsApp, Facebook, X y Google. JPG o PNG 1200 × 630 px. Si la dejas vacía no se cambia la imagen actual.']],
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
    else v = String(v).slice(0, k.endsWith('_text') ? 20000 : k === 'legal_notice' ? 3000 : 600);   // el aviso legal del certificado es largo: con 600 se cortaba a media frase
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

// ---- Ingresos y costos (estimado mensual + notas reales) ----
const n0 = (v, d = 0) => { const x = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(x) && x >= 0 && x < 1e12 ? x : d; };
const okMes = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m || '');
router.get('/finanzas', wrap(async (req, res) => {
  const S = await settings.all(); const now = new Date();
  const mes = okMes(req.query.m) ? req.query.m : now.toISOString().slice(0, 7);
  const [y, mo] = mes.split('-').map(Number); const ini = `${mes}-01 00:00:00`; const fin = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 19).replace('T', ' ');
  const prev = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7), next = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
  const trm = n0(S.fin_trm, 4000) || 4000, mpPct = n0(S.fin_mp_pct, 3.29) / 100, mpFijo = n0(S.fin_mp_fijo, 800);
  const ppPct = n0(S.fin_pp_pct, 5.4) / 100, ppFijo = n0(S.fin_pp_fijo_usd, 0.3), ppConv = n0(S.fin_pp_conv, 4) / 100;
  const [rows] = await db.query("SELECT p.provider, p.currency, p.amount, p.plan_id, pl.name plan_name FROM payments p JOIN plans pl ON pl.id=p.plan_id WHERE p.status='aprobado' AND COALESCE(p.paid_at,p.created_at)>=? AND COALESCE(p.paid_at,p.created_at)<?", [ini, fin]);
  let ingresos = 0, comEst = 0, nMp = 0, nPp = 0; const porPlan = {};
  for (const r of rows) {
    const a = Number(r.amount); let cop, com;
    if (r.currency === 'USD') { cop = a * trm; com = ((ppPct * a + ppFijo) * 1) * trm + cop * ppConv; nPp++; }
    else { cop = a; com = (mpPct * a + mpFijo) * 1.19; nMp++; }
    ingresos += cop; comEst += com; const k = r.plan_name; (porPlan[k] = porPlan[k] || { n: 0, cop: 0, com: 0 }); porPlan[k].n++; porPlan[k].cop += cop; porPlan[k].com += com;
  }
  const [[nt]] = await db.query('SELECT * FROM finanzas_mes WHERE mes=?', [mes]).then(([r]) => [[r[0] || { retencion_cop: 0, comision_real_cop: null, otros_gastos_cop: 0, nota: '' }]]);
  const [[sp]] = await db.query('SELECT COALESCE(SUM(size_bytes),0) b FROM work_files WHERE stored_as IS NOT NULL');
  const gb = Number(sp.b) / 1073741824; const r2Cop = Math.max(0, gb - 10) * 0.015 * trm;
  const servidor = n0(S.fin_servidor_usd, 25) * trm;
  const comision = nt.comision_real_cop !== null && nt.comision_real_cop !== undefined ? Number(nt.comision_real_cop) : comEst;
  const gastos = comision + r2Cop + servidor + Number(nt.otros_gastos_cop || 0);
  const utilidad = ingresos - gastos; const reinv = Math.max(0, utilidad) * n0(S.fin_reinvertir, 40) / 100;
  res.render('admin/finanzas', { mes, prev, next, S, nt, rows: rows.length, nMp, nPp, ingresos, comEst, comision, r2Cop, gb, servidor, gastos, utilidad, reinv, retencion: Number(nt.retencion_cop || 0), porPlan, adm: 'finanzas', title: 'Ingresos y costos', ok: req.query.ok });
}));
router.post('/finanzas/config', wrap(async (req, res) => {
  const b = req.body; const keys = ['fin_servidor_usd', 'fin_trm', 'fin_mp_pct', 'fin_mp_fijo', 'fin_pp_pct', 'fin_pp_fijo_usd', 'fin_pp_conv', 'fin_reinvertir'];
  for (const k of keys) { if (b[k] !== undefined) await settings.set(k, String(n0(b[k], Number(settings.DEFAULTS[k])))); }
  await audit(req, 'finanzas_config', {}); res.redirect('/admin/finanzas?ok=1' + (okMes(b.mes) ? '&m=' + b.mes : ''));
}));
router.post('/finanzas/mes', wrap(async (req, res) => {
  const b = req.body; if (!okMes(b.mes)) return res.status(400).send('Mes no válido');
  const real = String(b.comision_real_cop || '').trim() === '' ? null : n0(b.comision_real_cop);
  await db.query('INSERT INTO finanzas_mes (mes,retencion_cop,comision_real_cop,otros_gastos_cop,nota) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE retencion_cop=VALUES(retencion_cop), comision_real_cop=VALUES(comision_real_cop), otros_gastos_cop=VALUES(otros_gastos_cop), nota=VALUES(nota)', [b.mes, n0(b.retencion_cop), real, n0(b.otros_gastos_cop), String(b.nota || '').slice(0, 500)]);
  await audit(req, 'finanzas_mes', { mes: b.mes }); res.redirect('/admin/finanzas?ok=1&m=' + b.mes);
}));

router.get('/pagos', wrap(async (req, res) => {
  const f = ['aprobado', 'pendiente', 'rechazado', 'vencido'].includes(req.query.f) ? req.query.f : 'todos';
  const [pays] = await db.query(`SELECT p.*, u.email, pl.name plan_name FROM payments p JOIN users u ON u.id=p.user_id JOIN plans pl ON pl.id=p.plan_id ${f !== 'todos' ? 'WHERE p.status=?' : ''} ORDER BY p.id DESC LIMIT 200`, f !== 'todos' ? [f] : []);
  const [[c]] = await db.query("SELECT COUNT(*) todos, SUM(status='aprobado') aprobado, SUM(status='pendiente') pendiente, SUM(status='rechazado') rechazado, SUM(status='vencido') vencido, COALESCE(SUM(CASE WHEN status='aprobado' AND currency='COP' THEN amount END),0) total_cop, COALESCE(SUM(CASE WHEN status='aprobado' AND currency='USD' THEN amount END),0) total_usd FROM payments");
  res.render('admin/pagos', { pays, f, counts: c, adm: 'pagos', title: 'Pagos' });
}));

const REG_PAG = 25;
async function regsData(q, pg = 1) {
  const W = q ? 'WHERE r.code LIKE ? OR w.title LIKE ? OR u.email LIKE ? OR r.file_hash LIKE ?' : ''; const A = q ? [`${q}%`, `%${q}%`, `%${q}%`, `${q}%`] : [];
  const [[{ n: filtrados }]] = await db.query(`SELECT COUNT(*) n FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id ${W}`, A);
  const paginas = Math.max(1, Math.ceil(filtrados / REG_PAG)); pg = Math.min(Math.max(1, pg | 0), paginas);
  const [regs] = await db.query(`SELECT r.id, r.code, r.registered_at, r.file_hash, r.anchor_status, (r.ots IS NOT NULL) has_ots, (r.tsr IS NOT NULL) has_tsr, (r.sig IS NOT NULL) has_sig, w.title, w.type, u.email
    FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id ${W} ORDER BY r.id DESC LIMIT ${REG_PAG} OFFSET ${(pg - 1) * REG_PAG}`, A);
  const [[s]] = await db.query("SELECT COUNT(*) total, SUM(registered_at >= UTC_DATE()) hoy, SUM(anchor_status='anclado') btc, SUM(tsr IS NOT NULL) tsa, SUM(sig IS NOT NULL) firmados FROM registrations");
  return { regs, stats: s, pg, paginas, filtrados };
}
router.get('/registros', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  res.render('admin/registros', { ...(await regsData(q, parseInt(req.query.p, 10) || 1)), q, audit: null, adm: 'registros', title: 'Registros' });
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
