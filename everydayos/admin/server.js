require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');

const webpush = require('web-push');
const multer = require('multer');
const db = require('../lib/db');
const settings = require('../lib/settings');
const notify = require('../lib/notify');
const storage = require('../lib/storage');
const { securityHeaders, csrf, failLimiter, safeJson } = require('../lib/security');
const crypto = require('crypto');
const { UserError } = require('../lib/auth');
const V = require('../lib/validate');
const { SECRET_KEYS } = require('../lib/settings');
const { MysqlSessionStore, cookieOptions, warnIfDefaultSecret } = require('../lib/session-store');
const { requireAdminAuth, redirectIfAdminAuthed, anyAdminExists, createAdmin, verifyAdminLogin, getAdminById, changeAdminPassword } = require('./lib/admin-auth');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

// Si llega un archivo real (subido desde la web), lo sube a Cloudflare R2 y
// devuelve esa URL. Si no llega archivo, usa lo que haya en el campo de
// texto (URL pegada a mano) para no romper productos ya creados así.
async function resolveUploadedUrl(file, fallbackUrl) {
  if (!file) return (fallbackUrl || '').trim() || null;
  const url = await storage.uploadBuffer(file.buffer, file.mimetype, 'nexora');
  return url;
}

const app = express();
const PORT = process.env.ADMIN_PORT || 3101;
require('../lib/async-routes').wrapAsyncRoutes(app);
require('../lib/lifecycle').installProcessGuards('nexora-admin');

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(securityHeaders);
app.locals.safeJson = safeJson;
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
// CSS de Tailwind y Chart.js compilados, compartidos con la app de usuarios (antes: CDN externos en cada página).
app.use('/shared', express.static(path.join(__dirname, '..', 'public'), { maxAge: '1d' }));
app.use(require('../lib/brand').middleware());

warnIfDefaultSecret('ADMIN_SESSION_SECRET', process.env.ADMIN_SESSION_SECRET);
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.use(session({
  name: 'nexora.admin.sid',
  secret: process.env.ADMIN_SESSION_SECRET || 'nexora-admin-dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  store: new MysqlSessionStore({ ttlMs: 1000 * 60 * 60 * 12 }),
  cookie: cookieOptions(1000 * 60 * 60 * 12),
}));
app.use(csrf({ exemptPrefixes: [] }));
// Solo cuentan los intentos fallidos (por IP + correo y por IP en total).
const adminKey = (req) => req.ip + '|' + String((req.body && req.body.email) || '').trim().toLowerCase().slice(0, 190);
const loginLimiter = failLimiter({ max: 5, key: adminKey });
const loginIpLimiter = failLimiter({ max: 20, key: (req) => req.ip });
const setupLimiter = failLimiter({ max: 5, key: (req) => req.ip });

// Instalación inicial: exige ADMIN_SETUP_TOKEN (en .env) para que nadie más pueda crear el primer administrador.
// Sin token configurado, /setup queda cerrado: se crea con `node scripts/crear-admin.js`.
const setupToken = () => process.env.ADMIN_SETUP_TOKEN || '';
const sameToken = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };

// Registro de acciones sensibles del panel (no debe tumbar la acción si falla al escribir).
const audit = (req, action, target, detail) => db.query('INSERT INTO admin_audit (admin_id, action, target, detail) VALUES (?, ?, ?, ?)', [req.session.adminId || null, action, String(target || '').slice(0, 120), detail ? String(detail).slice(0, 255) : null]).catch((e) => console.error('[auditoría]', e.message));
const PAGE = 50;
const pageOf = (req) => Math.max(1, Math.min(10000, parseInt(req.query.p, 10) || 1));
const PRODUCT_TYPES = ['nutricion', 'fitness', 'habitos', 'finanzas', 'estudios', 'salud', 'trabajo', 'hogar', 'viajes', 'objetivos', 'otro'];

// Producto: valida tipo, precio, moneda y monto de finanzas (antes `Math.round(Number(price) * 100)` aceptaba NaN, negativos y absurdos).
function parseProduct(body, current) {
  const title = V.text(body.title, { max: 255, required: true, label: 'El título' });
  const type = V.oneOf(body.type, current && !PRODUCT_TYPES.includes(current.type) ? [...PRODUCT_TYPES, current.type] : PRODUCT_TYPES, { def: 'otro', label: 'El tipo' });
  const price = V.num(body.price, { min: 0, max: 20000000, label: 'El precio' }) || 0;
  const currency = V.oneOf(body.currency, ['COP', 'USD'], { def: 'COP', label: 'La moneda' });
  const fin = type === 'finanzas' ? V.num(body.finance_amount, { min: 0, max: 20000000, label: 'El monto del plan de ahorro' }) : null;
  return {
    type, title, currency,
    description: V.text(body.description, { max: 5000, label: 'La descripción' }),
    content: V.text(body.content_body, { max: 60000, label: 'El contenido' }),
    priceCents: Math.round(price * 100),
    financeAmountCents: fin ? Math.round(fin * 100) : null,
  };
}

app.use(async (req, res, next) => {
  res.locals.admin = null;
  if (req.session.adminId) {
    try { res.locals.admin = await getAdminById(req.session.adminId); } catch { res.locals.admin = null; }
  }
  next();
});

app.get('/', async (req, res) => {
  if (!(await anyAdminExists())) return res.redirect('/setup');
  return res.redirect(req.session.adminId ? '/dashboard' : '/login');
});

app.get('/setup', async (req, res) => {
  if (await anyAdminExists()) return res.redirect('/login');
  res.render('setup', { error: null, needsToken: !!setupToken(), closed: !setupToken() });
});
app.post('/setup', setupLimiter.guard, async (req, res) => {
  const view = (error) => res.render('setup', { error, needsToken: !!setupToken(), closed: !setupToken() });
  try {
    if (await anyAdminExists()) return res.redirect('/login');
    if (!setupToken()) return view('La instalación está cerrada. Define ADMIN_SETUP_TOKEN en .env o usa: node scripts/crear-admin.js');
    if (!sameToken(req.body.setup_token, setupToken())) { setupLimiter.fail(req); return view('El código de instalación no es correcto.'); }
    const admin = await createAdmin(req.body, { onlyIfNone: true });
    await new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
    req.session.adminId = admin.id;
    res.redirect('/dashboard');
  } catch (err) {
    if (!(err instanceof UserError)) console.error('[admin setup]', err);
    view(err instanceof UserError ? err.message : 'No se pudo crear el administrador. Revisa el registro del servidor.');
  }
});

app.get('/login', redirectIfAdminAuthed, async (req, res) => {
  if (!(await anyAdminExists())) return res.redirect('/setup');
  res.render('login', { error: null });
});
app.post('/login', loginIpLimiter.guard, loginLimiter.guard, redirectIfAdminAuthed, async (req, res) => {
  const admin = await verifyAdminLogin(req.body.email, req.body.password);
  if (!admin) { loginLimiter.fail(req); loginIpLimiter.fail(req); return res.render('login', { error: 'Correo o contraseña incorrectos' }); }
  loginLimiter.clear(req);
  await new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve()))); // anti fijación de sesión
  req.session.adminId = admin.id;
  res.redirect('/dashboard');
});
app.post('/logout', (req, res) => { req.session.destroy(() => res.redirect('/login')); });

app.get('/dashboard', requireAdminAuth, async (req, res, next) => {
  try {
    const [counts] = await db.query('SELECT (SELECT COUNT(*) FROM users) AS totalUsers, (SELECT COUNT(*) FROM products) AS totalProducts, (SELECT COUNT(*) FROM purchases) AS totalPurchases');
    // Ingresos por moneda: sumar COP y USD en un solo número no significa nada.
    const revenue = (await db.query("SELECT currency, COUNT(*) AS n, COALESCE(SUM(amount_cents), 0) AS cents FROM orders WHERE status = 'pagado' AND provider <> 'manual' GROUP BY currency ORDER BY cents DESC")).map((r) => ({ currency: r.currency, n: Number(r.n), cents: Number(r.cents) }));
    const { totalUsers, totalProducts, totalPurchases } = counts;
    const totalPaidOrders = revenue.reduce((t, r) => t + r.n, 0);
    const chartCurrency = revenue.length ? revenue[0].currency : 'COP';
    const recentOrders = await db.query(
      `SELECT o.*, u.name AS userName, u.email AS userEmail, p.title AS productTitle
       FROM orders o JOIN users u ON u.id = o.user_id JOIN products p ON p.id = o.product_id
       ORDER BY o.created_at DESC LIMIT 10`
    );
    const salesByDay = await db.query(
      `SELECT DATE(paid_at) AS d, COALESCE(SUM(amount_cents),0) AS total
       FROM orders WHERE status = 'pagado' AND provider <> 'manual' AND currency = ? AND paid_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
       GROUP BY DATE(paid_at) ORDER BY d`, [chartCurrency]
    );
    res.render('dashboard', { totalUsers, totalProducts, totalPaidOrders, revenue, chartCurrency, totalPurchases, recentOrders, salesByDay });
  } catch (err) { next(err); }
});

app.post('/ajustes/generar-vapid', requireAdminAuth, async (req, res, next) => {
  try {
    // Si ya hay claves, regenerarlas deja sin avisos a todos los dispositivos ya activados: solo se hace si se pide expresamente.
    const all = await settings.getAllSettings();
    if (all.vapid_public_key && all.vapid_private_key && req.body.forzar !== '1') return res.redirect('/ajustes?saved=vapid-ya');
    const keys = webpush.generateVAPIDKeys();
    await settings.setSettings({ vapid_public_key: keys.publicKey, vapid_private_key: keys.privateKey });
    await notify.configureWebPush();
    res.redirect('/ajustes?saved=vapid');
  } catch (err) { next(err); }
});

// Envía un correo de prueba al correo del administrador con el SMTP guardado y muestra el error real si falla.
app.post('/ajustes/probar-correo', requireAdminAuth, async (req, res, next) => {
  try {
    const nodemailer = require('nodemailer');
    const all = await settings.getAllSettings();
    const to = res.locals.admin && res.locals.admin.email;
    try {
      if (!all.smtp_host || !all.smtp_user || !all.smtp_pass) throw new Error('Falta completar host, usuario y contraseña del correo y guardar.');
      if (!to) throw new Error('No se encontró el correo del administrador.');
      const brand = require('../lib/brand'), bn = await brand.getName();
      const t = nodemailer.createTransport({ host: all.smtp_host, port: Number(all.smtp_port) || 587, secure: Number(all.smtp_port) === 465, auth: { user: all.smtp_user, pass: all.smtp_pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
      const text = brand.apply('Si lees esto, el correo de NEXORA está bien configurado y los avisos podrán llegar a tus usuarios.\n\n— NEXORA', bn);
      const html = require('../lib/mailhtml').render({ brand: bn, text, logoUrl: all.logo_wide_url || all.logo_url, color: all.brand_color, siteUrl: all.site_url, cta: { label: 'Abrir ' + bn, path: '/dashboard' } });
      await t.sendMail({ from: await notify.fromHeader(all.smtp_from, all.smtp_user), to, subject: brand.apply('Prueba de correo de NEXORA', bn), text, html });
    } catch (err) {
      return res.render('ajustes', { settings: maskSecrets(all), saved: null, error: 'No se pudo enviar el correo de prueba: ' + err.message });
    }
    res.redirect('/ajustes?saved=mail');
  } catch (err) { next(err); }
});

// Las credenciales nunca se vuelven a escribir en el HTML: se muestra solo si hay una guardada (settings._has).
function maskSecrets(all) {
  const out = { ...all, _has: {} };
  SECRET_KEYS.forEach((k) => { out._has[k] = !!all[k]; out[k] = ''; });
  return out;
}
app.use('/ajustes', (req, res, next) => { res.locals.coachDefaults = require('../lib/nudge').CAT_MSGS; next(); });
app.get('/ajustes', requireAdminAuth, async (req, res, next) => {
  try {
    const all = await settings.getAllSettings();
    res.render('ajustes', { settings: maskSecrets(all), saved: req.query.saved || null, error: null });
  } catch (err) { next(err); }
});
const ajustesUpload = upload.fields([
  { name: 'logo_file', maxCount: 1 },
  { name: 'logo_wide_file', maxCount: 1 },
  { name: 'favicon_file', maxCount: 1 },
  { name: 'seo_image_file', maxCount: 1 },
]);

app.post('/ajustes', requireAdminAuth, ajustesUpload, async (req, res, next) => {
  try {
    const files = req.files || {};
    const [logoUrl, logoWideUrl, faviconUrl, seoImageUrl] = await Promise.all([
      resolveUploadedUrl(files.logo_file && files.logo_file[0], req.body.logo_url),
      resolveUploadedUrl(files.logo_wide_file && files.logo_wide_file[0], req.body.logo_wide_url),
      resolveUploadedUrl(files.favicon_file && files.favicon_file[0], req.body.favicon_url),
      resolveUploadedUrl(files.seo_image_file && files.seo_image_file[0], req.body.seo_image),
    ]);
    const prev = await settings.getAllSettings();
    // Un campo de credencial vacío significa "dejar la que ya está guardada" (antes la borraba).
    const keep = (k) => (req.body[k] ? req.body[k] : prev[k] || '');
    // Los topes solo se tocan si el formulario los trae (otros formularios no deben ponerlos en 0).
    const limitField = (k, b) => (b[k] === undefined || b[k] === '' ? {} : { [k]: String(Math.min(1000, Math.max(0, parseInt(b[k], 10) || 0))) });
    await settings.setSettings({
      site_name: require('../lib/brand').clean(req.body.site_name),
      mail_from_name: require('../lib/brand').clean(req.body.mail_from_name),
      logo_url: logoUrl || '',
      logo_wide_url: logoWideUrl || '',
      ...limitField('free_limit_tasks', req.body),
      ...limitField('free_limit_habits', req.body),
      ...limitField('free_limit_goals', req.body),
      logo_height: String(Math.min(80, Math.max(16, parseInt(req.body.logo_height, 10) || 0)) || ''),
      favicon_url: faviconUrl || '',
      seo_title: req.body.seo_title || '',
      seo_description: req.body.seo_description || '',
      seo_keywords: req.body.seo_keywords || '',
      seo_image: seoImageUrl || '',
      brand_color: /^#[0-9a-fA-F]{6}$/.test(req.body.brand_color || '') ? req.body.brand_color : '#246bfd',
      mercadopago_public_key: req.body.mercadopago_public_key || '',
      mercadopago_access_token: keep('mercadopago_access_token'),
      paypal_client_id: req.body.paypal_client_id || '',
      paypal_secret: keep('paypal_secret'),
      paypal_mode: req.body.paypal_mode === 'live' ? 'live' : 'sandbox',
      reminder_minutes_before: String(Number(req.body.reminder_minutes_before || 30) || 30),
      nudge_on: req.body.nudge_on ? '1' : '0',
      coach_msgs: String(req.body.coach_msgs || '').slice(0, 20000),
      coach_msgs_plan: String(req.body.coach_msgs_plan || '').slice(0, 20000),
      coach_msgs_tareas: String(req.body.coach_msgs_tareas || '').slice(0, 20000),
      coach_msgs_habitos: String(req.body.coach_msgs_habitos || '').slice(0, 20000),
      coach_msgs_ahorro: String(req.body.coach_msgs_ahorro || '').slice(0, 20000),
      coach_msgs_estudio: String(req.body.coach_msgs_estudio || '').slice(0, 20000),
      coach_msgs_fitness: String(req.body.coach_msgs_fitness || '').slice(0, 20000),
      coach_msgs_fechas: String(req.body.coach_msgs_fechas || '').slice(0, 20000),
      vapid_public_key: req.body.vapid_public_key || '',
      vapid_private_key: keep('vapid_private_key'),
      google_client_id: /^[\w.-]{3,200}\.apps\.googleusercontent\.com$/.test(String(req.body.google_client_id || '').trim()) ? String(req.body.google_client_id).trim() : '',
      google_secret: /^[\w-]{10,200}$/.test(String(req.body.google_secret || '').trim()) ? String(req.body.google_secret).trim() : (prev.google_secret || ''),
      google_on: req.body.google_on ? '1' : '0',
      site_url: /^https?:\/\/[^\s]+$/i.test(req.body.site_url || '') ? String(req.body.site_url).trim().replace(/\/+$/, '').slice(0, 200) : '',
      cert_signer: String(req.body.cert_signer || '').trim().slice(0, 80),
      cert_signer_role: String(req.body.cert_signer_role || '').trim().slice(0, 80) || 'Director',
      smtp_host: req.body.smtp_host || '',
      smtp_port: req.body.smtp_port || '587',
      smtp_user: req.body.smtp_user || '',
      smtp_pass: keep('smtp_pass'),
      smtp_from: req.body.smtp_from || '',
      r2_account_id: req.body.r2_account_id || '',
      r2_access_key_id: req.body.r2_access_key_id || '',
      r2_secret_access_key: keep('r2_secret_access_key'),
      r2_bucket: req.body.r2_bucket || '',
      r2_public_url: req.body.r2_public_url || '',
    });
    await notify.configureWebPush();
    res.redirect('/ajustes?saved=1');
  } catch (err) {
    try {
      const all = await settings.getAllSettings();
      return res.render('ajustes', { settings: maskSecrets(all), saved: null, error: err.message });
    } catch { return next(err); }
  }
});

// Para Fitness/Hábitos: el admin define por día de la semana una hora y
// los ejercicios de ese día. Esto se guarda como schedule_json y, al
// comprarse, crea eventos reales y recurrentes en el Calendario del
// usuario con recordatorios, en vez de un solo bloque de texto.
const SCHEDULE_TYPES = new Set(['fitness', 'habitos', 'salud']);
const WEEKDAY_LABELS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function buildScheduleJson(body) {
  const days = [];
  for (let w = 0; w < 7; w++) {
    if (!body[`sch_on_${w}`]) continue;
    const time = (body[`sch_time_${w}`] || '').trim();
    const exercises = (body[`sch_exercises_${w}`] || '').trim();
    if (!time) continue;
    days.push({ weekday: w, time, exercises: exercises || null });
  }
  return days.length ? JSON.stringify(days) : null;
}

app.get('/productos', requireAdminAuth, async (req, res, next) => {
  try {
    const products = await db.query('SELECT * FROM products ORDER BY created_at DESC LIMIT 500');
    res.render('productos', { products, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

// Carga el catálogo de planes guiados como productos ACTIVOS (visibles en la Tienda); el precio y la imagen se editan después.
app.post('/productos/cargar-planes', requireAdminAuth, async (req, res, next) => {
  try {
    const pl = require('../lib/plans'), n = await pl.loadCatalog('activo'), u = await pl.syncCatalog();
    res.redirect('/productos?flash=' + encodeURIComponent(n || u ? `Se cargaron ${n} planes nuevos y se actualizaron ${u} descripciones. Edita el precio o la imagen cuando quieras.` : 'El catálogo ya estaba al día.'));
  } catch (err) { next(err); }
});

app.get('/productos/nuevo', requireAdminAuth, (req, res) => {
  res.render('producto-form', { product: null, error: null, scheduleTypes: [...SCHEDULE_TYPES], weekdayLabels: WEEKDAY_LABELS, schedule: [] });
});

app.post('/productos', requireAdminAuth, upload.single('image_file'), async (req, res, next) => {
  try {
    const { image_url, is_free, status } = req.body;
    const pr = parseProduct(req.body);
    const scheduleJson = SCHEDULE_TYPES.has(pr.type) ? buildScheduleJson(req.body) : null;
    const finalImageUrl = await resolveUploadedUrl(req.file, image_url);
    await db.query(
      'INSERT INTO products (type, title, description, content_body, image_url, price_cents, currency, is_free, status, schedule_json, finance_amount_cents) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [pr.type, pr.title, pr.description, pr.content, finalImageUrl, pr.priceCents, pr.currency, is_free ? 1 : 0, status === 'borrador' ? 'borrador' : 'activo', scheduleJson, pr.financeAmountCents]
    );
    res.redirect('/productos?flash=' + encodeURIComponent('Producto creado'));
  } catch (err) {
    res.render('producto-form', { product: req.body, error: err.message, scheduleTypes: [...SCHEDULE_TYPES], weekdayLabels: WEEKDAY_LABELS, schedule: [] });
  }
});

app.get('/productos/:id/editar', requireAdminAuth, async (req, res, next) => {
  try {
    const [product] = await db.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!product) return next();
    let schedule = [];
    try { schedule = product.schedule_json ? JSON.parse(product.schedule_json) : []; } catch { schedule = []; }
    res.render('producto-form', { product, error: null, scheduleTypes: [...SCHEDULE_TYPES], weekdayLabels: WEEKDAY_LABELS, schedule });
  } catch (err) { next(err); }
});

app.post('/productos/:id', requireAdminAuth, upload.single('image_file'), async (req, res, next) => {
  let product;
  try {
    [product] = await db.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!product) return next();
    const { image_url, is_free, status } = req.body;
    const pr = parseProduct(req.body, product);
    const scheduleJson = SCHEDULE_TYPES.has(pr.type) ? buildScheduleJson(req.body) : null;
    const finalImageUrl = await resolveUploadedUrl(req.file, image_url ?? product.image_url);
    await db.query(
      'UPDATE products SET type=?, title=?, description=?, content_body=?, image_url=?, price_cents=?, currency=?, is_free=?, status=?, schedule_json=?, finance_amount_cents=? WHERE id=?',
      [pr.type, pr.title, pr.description, pr.content, finalImageUrl, pr.priceCents, pr.currency, is_free ? 1 : 0, status === 'borrador' ? 'borrador' : (product.status === 'archivado' && status !== 'activo' ? 'archivado' : 'activo'), scheduleJson, pr.financeAmountCents, product.id]
    );
    res.redirect('/productos?flash=' + encodeURIComponent('Producto actualizado'));
  } catch (err) {
    if (!product) return next(err);
    res.render('producto-form', { product: { ...product, ...req.body, id: product.id }, error: err.message, scheduleTypes: [...SCHEDULE_TYPES], weekdayLabels: WEEKDAY_LABELS, schedule: [] });
  }
});

app.post('/productos/:id/eliminar', requireAdminAuth, async (req, res, next) => {
  try {
    // Un producto con ventas NO se borra: el borrado en cascada eliminaría las compras de los clientes y el historial de ingresos.
    // Se archiva (deja de venderse y de verse en la tienda; los clientes conservan su acceso). Sin ventas, se elimina de verdad.
    const id = Number(req.params.id) || 0;
    const [{ n }] = await db.query('SELECT (SELECT COUNT(*) FROM orders WHERE product_id = ?) + (SELECT COUNT(*) FROM purchases WHERE product_id = ?) + (SELECT COUNT(*) FROM user_plans WHERE product_id = ?) AS n', [id, id, id]);
    if (Number(n) > 0) {
      await db.query("UPDATE products SET status = 'archivado' WHERE id = ?", [id]);
      audit(req, 'producto_archivado', 'producto ' + id);
      return res.redirect('/productos?flash=' + encodeURIComponent('El producto tiene ventas: se archivó (ya no se vende) y los clientes conservan su acceso.'));
    }
    await db.query('DELETE FROM products WHERE id = ?', [id]);
    audit(req, 'producto_eliminado', 'producto ' + id);
    res.redirect('/productos?flash=' + encodeURIComponent('Producto eliminado'));
  } catch (err) { next(err); }
});

app.get('/usuarios', requireAdminAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 100);
    const page = pageOf(req);
    const where = q ? 'WHERE name LIKE ? OR email LIKE ?' : '';
    const args = q ? [`%${q}%`, `%${q}%`] : [];
    const [users, [tot], products] = await Promise.all([
      db.query(`SELECT id, name, email, plan, pro_until, is_suspended, created_at FROM users ${where} ORDER BY created_at DESC, id DESC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, args),
      db.query(`SELECT COUNT(*) AS n FROM users ${where}`, args),
      db.query("SELECT id, title FROM products WHERE status <> 'archivado' ORDER BY title LIMIT 300"),
    ]);
    res.render('usuarios', { users, products, q, page, pages: Math.max(1, Math.ceil(Number(tot.n) / PAGE)), total: Number(tot.n), flash: req.query.flash || null });
  } catch (err) { next(err); }
});

// Otorgar un producto a mano (cortesía, soporte): queda como orden pagada de $0 con proveedor "manual" para que sea rastreable.
app.post('/usuarios/otorgar', requireAdminAuth, async (req, res, next) => {
  try {
    const email = V.text(req.body.email, { max: 190, required: true, label: 'El correo' }).toLowerCase();
    const productId = V.int(req.body.product_id, { min: 1, required: true, label: 'El producto' });
    const out = await db.transaction(async (q) => {
      const [u] = await q('SELECT id FROM users WHERE email = ?', [email]);
      const [p] = await q('SELECT * FROM products WHERE id = ?', [productId]);
      if (!u) return 'No hay ningún usuario con ese correo';
      if (!p) return 'Ese producto no existe';
      const [have] = await q('SELECT id FROM purchases WHERE user_id = ? AND product_id = ?', [u.id, p.id]);
      if (have) return 'Ese usuario ya tiene el producto';
      const o = await q("INSERT INTO orders (user_id, product_id, provider, amount_cents, currency, status, paid_at) VALUES (?, ?, 'manual', 0, ?, 'pagado', NOW())", [u.id, p.id, p.currency]);
      await require('../lib/store').grantPurchase(u.id, p, o.insertId, q);
      return null;
    });
    if (out) return res.redirect('/usuarios?flash=' + encodeURIComponent(out));
    audit(req, 'producto_otorgado', email, 'producto ' + productId);
    res.redirect('/usuarios?flash=' + encodeURIComponent('Producto otorgado: ya aparece en Mis compras del usuario'));
  } catch (err) { next(err); }
});

app.post('/usuarios/:id/suspender', requireAdminAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id) || 0;
    await db.query('UPDATE users SET is_suspended = NOT is_suspended WHERE id = ?', [id]);
    const [u] = await db.query('SELECT is_suspended FROM users WHERE id = ?', [id]);
    if (u && u.is_suspended) await require('../lib/session-store').MysqlSessionStore.destroyForUser(id); // fuera de inmediato
    audit(req, u && u.is_suspended ? 'usuario_suspendido' : 'usuario_reactivado', 'usuario ' + id);
    res.redirect('/usuarios');
  } catch (err) { next(err); }
});

app.post('/usuarios/:id/eliminar', requireAdminAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id) || 0;
    const [u] = await db.query('SELECT id, email FROM users WHERE id = ?', [id]);
    if (!u) return res.redirect('/usuarios?flash=' + encodeURIComponent('Ese usuario ya no existe'));
    // confirmación en el servidor: hay que escribir el correo exacto de la cuenta
    if (String(req.body.confirm_email || '').trim().toLowerCase() !== String(u.email).toLowerCase()) {
      return res.redirect('/usuarios?flash=' + encodeURIComponent('No se eliminó: el correo escrito no coincide con el de la cuenta'));
    }
    await require('../lib/account').deleteUserAccount(id);
    audit(req, 'usuario_eliminado', 'usuario ' + id, u.email);
    res.redirect('/usuarios?flash=' + encodeURIComponent('Usuario eliminado con sus datos y archivos'));
  } catch (err) { next(err); }
});

// Recomendaciones: qué planes se sugieren, cuántos las ven, hacen clic, las reciben por correo/push y compran después (14 días).
app.get('/recomendaciones', requireAdminAuth, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT e.pack_key, COALESCE(MAX(p.title), e.pack_key) AS title,
              COUNT(DISTINCT CASE WHEN e.kind = 'visto' THEN e.user_id END) AS vistos,
              COUNT(DISTINCT CASE WHEN e.kind = 'clic' THEN e.user_id END) AS clics,
              COUNT(DISTINCT CASE WHEN e.kind IN ('correo', 'push') THEN e.user_id END) AS enviados,
              COUNT(DISTINCT CASE WHEN e.kind = 'clic' AND EXISTS (
                SELECT 1 FROM purchases pu JOIN products pr ON pr.id = pu.product_id
                 WHERE pu.user_id = e.user_id AND pr.pack_key = e.pack_key AND pu.created_at >= e.created_at AND pu.created_at < DATE_ADD(e.created_at, INTERVAL 14 DAY)
              ) THEN e.user_id END) AS compras
         FROM coach_events e LEFT JOIN products p ON p.pack_key = e.pack_key
        WHERE e.day >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
        GROUP BY e.pack_key ORDER BY clics DESC, vistos DESC LIMIT 60`);
    const [all, dev, last] = await Promise.all([
      settings.getAllSettings(),
      db.query('SELECT COUNT(DISTINCT user_id) AS n FROM push_subscriptions'),
      db.query("SELECT MAX(day) AS d FROM coach_events WHERE kind = 'correo'"),
    ]);
    const status = { smtp: !!(all.smtp_host && all.smtp_user && all.smtp_pass), vapid: !!(all.vapid_public_key && all.vapid_private_key), site: all.site_url || '', devices: Number(dev[0].n) || 0, lastMail: last[0].d };
    res.render('recomendaciones', { admin: res.locals.admin, rows, status, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

// Envía la sugerencia semanal real al usuario que tenga el correo del administrador (no marca la semana como enviada).
app.post('/recomendaciones/prueba', requireAdminAuth, async (req, res, next) => {
  try {
    const email = res.locals.admin && res.locals.admin.email;
    const u = email ? await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]) : [];
    if (!u.length) return res.redirect('/recomendaciones?flash=' + encodeURIComponent('No hay una cuenta de usuario con tu correo de administrador: crea una en la web con ese correo.'));
    const site = String(await settings.getSetting('site_url') || '').replace(/\/+$/, '');
    const r = await notify.sendCoachTo(u[0].id, site, require('../lib/dues').localToday(), { mark: false });
    const msg = !r.recs ? 'No hay sugerencias para tu cuenta todavía: registra algún gasto, meta o hábito.' : `Prueba enviada: correo ${r.mail ? 'enviado' : 'no enviado (revisa el SMTP)'}, push ${r.push ? 'enviado' : 'sin dispositivo'}.`;
    res.redirect('/recomendaciones?flash=' + encodeURIComponent(msg));
  } catch (err) { next(err); }
});

app.get('/ventas', requireAdminAuth, async (req, res, next) => {
  try {
    const status = ['pagado', 'pendiente'].includes(req.query.estado) ? req.query.estado : '';
    const q = String(req.query.q || '').trim().slice(0, 100);
    const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.desde || '') ? req.query.desde : '';
    const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.hasta || '') ? req.query.hasta : '';
    const page = pageOf(req);
    const cond = [], args = [];
    if (status) { cond.push('o.status = ?'); args.push(status); }
    if (q) { cond.push('(u.email LIKE ? OR u.name LIKE ? OR p.title LIKE ? OR o.provider_ref = ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`, q); }
    if (from) { cond.push('o.created_at >= ?'); args.push(from); }
    if (to) { cond.push('o.created_at < DATE_ADD(?, INTERVAL 1 DAY)'); args.push(to); }
    const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
    const base = `FROM orders o JOIN users u ON u.id = o.user_id JOIN products p ON p.id = o.product_id ${where}`;
    const [orders, [tot]] = await Promise.all([
      // undelivered: orden pagada sin su compra (el pago llegó pero la entrega falló): se puede reparar con un clic
      db.query(`SELECT o.*, u.name AS userName, u.email AS userEmail, p.title AS productTitle,
                  (o.status = 'pagado' AND NOT EXISTS (SELECT 1 FROM purchases pu WHERE pu.user_id = o.user_id AND pu.product_id = o.product_id)) AS undelivered
                ${base} ORDER BY o.created_at DESC, o.id DESC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, args),
      db.query(`SELECT COUNT(*) AS n ${base}`, args),
    ]);
    res.render('ventas', { orders, filters: { estado: status, q, desde: from, hasta: to }, page, pages: Math.max(1, Math.ceil(Number(tot.n) / PAGE)), total: Number(tot.n), flash: req.query.flash || null });
  } catch (err) { next(err); }
});

// Reparar una entrega: la orden ya está pagada pero el cliente no recibió el producto. settleOrder es idempotente.
app.post('/ventas/:id/entregar', requireAdminAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id) || 0;
    const [o] = await db.query('SELECT id, status FROM orders WHERE id = ?', [id]);
    if (!o || o.status !== 'pagado') return res.redirect('/ventas?flash=' + encodeURIComponent('Solo se puede reparar la entrega de una orden pagada'));
    const r = await require('../lib/orders').settleOrder(id, null);
    audit(req, 'entrega_reparada', 'orden ' + id, r.ok ? 'ok' : r.error);
    res.redirect('/ventas?flash=' + encodeURIComponent(r.ok ? 'Entrega reparada: el cliente ya tiene su producto' : r.error));
  } catch (err) { next(err); }
});

// ---------- Administradores: lista, alta, baja y cambio de la propia contraseña ----------
const passLimiter = failLimiter({ max: 5, key: (req) => 'adm' + req.session.adminId });
app.get('/administradores', requireAdminAuth, async (req, res, next) => {
  try {
    const admins = await db.query('SELECT id, name, email, created_at FROM admins ORDER BY id LIMIT 100');
    res.render('administradores', { admins, flash: req.query.flash || null });
  } catch (err) { next(err); }
});
app.post('/administradores', requireAdminAuth, async (req, res, next) => {
  try {
    const a = await createAdmin(req.body);
    audit(req, 'admin_creado', a.email);
    res.redirect('/administradores?flash=' + encodeURIComponent('Administrador creado: ' + a.email));
  } catch (err) {
    if (err instanceof UserError) return res.redirect('/administradores?flash=' + encodeURIComponent(err.message));
    next(err);
  }
});
app.post('/administradores/:id/eliminar', requireAdminAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id) || 0;
    if (id === req.session.adminId) return res.redirect('/administradores?flash=' + encodeURIComponent('No puedes eliminar tu propia cuenta'));
    // Nunca se deja el panel sin administradores: la baja solo procede si queda al menos uno más.
    // con las filas bloqueadas: dos bajas simultáneas no pueden dejar el panel sin administradores
    const r = await db.transaction(async (q) => {
      const all = await q('SELECT id FROM admins FOR UPDATE');
      if (all.length < 2 || !all.some((a) => a.id === id)) return { affectedRows: 0 };
      return q('DELETE FROM admins WHERE id = ?', [id]);
    });
    if (r.affectedRows) { await require('../lib/session-store').MysqlSessionStore.destroyForAdmin(id); audit(req, 'admin_eliminado', 'admin ' + id); }
    res.redirect('/administradores?flash=' + encodeURIComponent(r.affectedRows ? 'Administrador eliminado' : 'No se pudo eliminar (debe quedar al menos un administrador)'));
  } catch (err) { next(err); }
});
app.post('/administradores/clave', requireAdminAuth, passLimiter.guard, async (req, res, next) => {
  try {
    if (String(req.body.nueva || '') !== String(req.body.repetir || '')) return res.redirect('/administradores?flash=' + encodeURIComponent('Las contraseñas nuevas no coinciden'));
    const ok = await changeAdminPassword(req.session.adminId, req.body.actual, req.body.nueva);
    if (!ok) { passLimiter.fail(req); return res.redirect('/administradores?flash=' + encodeURIComponent('La contraseña actual no es correcta')); }
    passLimiter.clear(req);
    await require('../lib/session-store').MysqlSessionStore.destroyForAdmin(req.session.adminId, req.sessionID); // las demás sesiones se cierran
    audit(req, 'admin_clave_cambiada', 'admin ' + req.session.adminId);
    res.redirect('/administradores?flash=' + encodeURIComponent('Contraseña actualizada. Se cerraron tus otras sesiones.'));
  } catch (err) {
    if (err instanceof UserError) return res.redirect('/administradores?flash=' + encodeURIComponent(err.message));
    next(err);
  }
});

app.get('/auditoria', requireAdminAuth, async (req, res, next) => {
  try {
    const rows = await db.query('SELECT a.*, ad.email AS adminEmail FROM admin_audit a LEFT JOIN admins ad ON ad.id = a.admin_id ORDER BY a.id DESC LIMIT 200');
    res.render('auditoria', { rows });
  } catch (err) { next(err); }
});

require('./cursos')(app, { db, V, requireAdminAuth, audit, resolveUploadedUrl, imageUpload: upload });

app.use((req, res) => res.status(404).send('No encontrado'));
app.use((err, req, res, next) => {
  const id = crypto.randomBytes(3).toString('hex');
  console.error('[admin error ' + id + ']', req.method, req.originalUrl, err);
  if (res.headersSent) return next(err);
  res.status(500).type('text/plain').send('Error interno (código ' + id + '). El detalle está en el registro del servidor.');
});

db.ping()
  .then(() => db.migrate())
  .then(() => settings.encryptExisting().catch((e) => console.error('[seguridad] cifrado de credenciales:', e.message)))
  .then(() => {
    const server = app.listen(PORT, () => {
      console.log(`Panel de administración NEXORA escuchando en http://localhost:${PORT}`);
    });
    require('../lib/lifecycle').shutdownOnSignals(server, 'nexora-admin', () => db.getPool().end());
  })
  .catch((err) => {
    console.error('No se pudo conectar a la base de datos:', err.message);
    process.exit(1);
  });
