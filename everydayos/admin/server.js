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
const { SECRET_KEYS } = require('../lib/settings');
const { MysqlSessionStore, cookieOptions, warnIfDefaultSecret } = require('../lib/session-store');
const { requireAdminAuth, redirectIfAdminAuthed, anyAdminExists, createAdmin, verifyAdminLogin, getAdminById } = require('./lib/admin-auth');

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
    const [usersRow] = await db.query('SELECT COUNT(*) AS totalUsers FROM users');
    const [productsRow] = await db.query('SELECT COUNT(*) AS totalProducts FROM products');
    const [ordersRow] = await db.query(
      "SELECT COUNT(*) AS totalPaidOrders, COALESCE(SUM(amount_cents),0) AS totalRevenueCents FROM orders WHERE status = 'pagado'"
    );
    const [purchasesRow] = await db.query('SELECT COUNT(*) AS totalPurchases FROM purchases');
    const totalUsers = usersRow.totalUsers;
    const totalProducts = productsRow.totalProducts;
    const totalPaidOrders = ordersRow.totalPaidOrders;
    const totalRevenueCents = ordersRow.totalRevenueCents;
    const totalPurchases = purchasesRow.totalPurchases;
    const recentOrders = await db.query(
      `SELECT o.*, u.name AS userName, u.email AS userEmail, p.title AS productTitle
       FROM orders o JOIN users u ON u.id = o.user_id JOIN products p ON p.id = o.product_id
       ORDER BY o.created_at DESC LIMIT 10`
    );
    const salesByDay = await db.query(
      `SELECT DATE(paid_at) AS d, COALESCE(SUM(amount_cents),0) AS total
       FROM orders WHERE status = 'pagado' AND paid_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
       GROUP BY DATE(paid_at) ORDER BY d`
    );
    res.render('dashboard', { totalUsers, totalProducts, totalPaidOrders, totalRevenueCents, totalPurchases, recentOrders, salesByDay });
  } catch (err) { next(err); }
});

app.post('/ajustes/generar-vapid', requireAdminAuth, async (req, res, next) => {
  try {
    const keys = webpush.generateVAPIDKeys();
    await settings.setSettings({ vapid_public_key: keys.publicKey, vapid_private_key: keys.privateKey });
    await notify.configureWebPush();
    res.redirect('/ajustes?saved=1');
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
      const t = nodemailer.createTransport({ host: all.smtp_host, port: Number(all.smtp_port) || 587, secure: Number(all.smtp_port) === 465, auth: { user: all.smtp_user, pass: all.smtp_pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
      await t.sendMail({ from: await notify.fromHeader(all.smtp_from, all.smtp_user), to, subject: 'Prueba de correo de NEXORA', text: 'Si lees esto, el correo de NEXORA está bien configurado y los avisos podrán llegar a tus usuarios.\n\n— NEXORA' });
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
app.get('/ajustes', requireAdminAuth, async (req, res, next) => {
  try {
    const all = await settings.getAllSettings();
    res.render('ajustes', { settings: maskSecrets(all), saved: req.query.saved || null, error: null });
  } catch (err) { next(err); }
});
const ajustesUpload = upload.fields([
  { name: 'logo_file', maxCount: 1 },
  { name: 'favicon_file', maxCount: 1 },
  { name: 'seo_image_file', maxCount: 1 },
]);

app.post('/ajustes', requireAdminAuth, ajustesUpload, async (req, res, next) => {
  try {
    const files = req.files || {};
    const [logoUrl, faviconUrl, seoImageUrl] = await Promise.all([
      resolveUploadedUrl(files.logo_file && files.logo_file[0], req.body.logo_url),
      resolveUploadedUrl(files.favicon_file && files.favicon_file[0], req.body.favicon_url),
      resolveUploadedUrl(files.seo_image_file && files.seo_image_file[0], req.body.seo_image),
    ]);
    const prev = await settings.getAllSettings();
    // Un campo de credencial vacío significa "dejar la que ya está guardada" (antes la borraba).
    const keep = (k) => (req.body[k] ? req.body[k] : prev[k] || '');
    await settings.setSettings({
      site_name: require('../lib/brand').clean(req.body.site_name),
      mail_from_name: require('../lib/brand').clean(req.body.mail_from_name),
      logo_url: logoUrl || '',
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
      vapid_public_key: req.body.vapid_public_key || '',
      vapid_private_key: keep('vapid_private_key'),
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
    const products = await db.query('SELECT * FROM products ORDER BY created_at DESC');
    res.render('productos', { products, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

// Carga el catálogo de planes guiados como productos en borrador (no se muestran hasta que los actives).
app.post('/productos/cargar-planes', requireAdminAuth, async (req, res, next) => {
  try {
    const n = await require('../lib/plans').loadCatalog('activo');
    res.redirect('/productos?flash=' + encodeURIComponent(n ? `Se cargaron ${n} planes en la Tienda. Edita el precio o la imagen de cada uno cuando quieras.` : 'El catálogo ya estaba cargado.'));
  } catch (err) { next(err); }
});

app.get('/productos/nuevo', requireAdminAuth, (req, res) => {
  res.render('producto-form', { product: null, error: null, scheduleTypes: [...SCHEDULE_TYPES], weekdayLabels: WEEKDAY_LABELS, schedule: [] });
});

app.post('/productos', requireAdminAuth, upload.single('image_file'), async (req, res, next) => {
  try {
    const { type, title, description, content_body, image_url, price, currency, is_free, status, finance_amount } = req.body;
    if (!title || !title.trim()) return res.render('producto-form', { product: req.body, error: 'El título es obligatorio', scheduleTypes: [...SCHEDULE_TYPES], weekdayLabels: WEEKDAY_LABELS, schedule: [] });
    const priceCents = Math.round(Number(price || 0) * 100);
    const scheduleJson = SCHEDULE_TYPES.has(type) ? buildScheduleJson(req.body) : null;
    const financeAmountCents = type === 'finanzas' && finance_amount ? Math.round(Number(finance_amount) * 100) : null;
    const finalImageUrl = await resolveUploadedUrl(req.file, image_url);
    await db.query(
      'INSERT INTO products (type, title, description, content_body, image_url, price_cents, currency, is_free, status, schedule_json, finance_amount_cents) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [type || 'otro', title.trim(), (description || '').trim() || null, (content_body || '').trim() || null, finalImageUrl, priceCents, currency || 'COP', is_free ? 1 : 0, status === 'borrador' ? 'borrador' : 'activo', scheduleJson, financeAmountCents]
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
    const { type, title, description, content_body, image_url, price, currency, is_free, status, finance_amount } = req.body;
    if (!title || !title.trim()) return res.render('producto-form', { product: { ...product, ...req.body, id: product.id }, error: 'El título es obligatorio', scheduleTypes: [...SCHEDULE_TYPES], weekdayLabels: WEEKDAY_LABELS, schedule: [] });
    const priceCents = Math.round(Number(price || 0) * 100);
    const scheduleJson = SCHEDULE_TYPES.has(type) ? buildScheduleJson(req.body) : null;
    const financeAmountCents = type === 'finanzas' && finance_amount ? Math.round(Number(finance_amount) * 100) : null;
    const finalImageUrl = await resolveUploadedUrl(req.file, image_url ?? product.image_url);
    await db.query(
      'UPDATE products SET type=?, title=?, description=?, content_body=?, image_url=?, price_cents=?, currency=?, is_free=?, status=?, schedule_json=?, finance_amount_cents=? WHERE id=?',
      [type || 'otro', title.trim(), (description || '').trim() || null, (content_body || '').trim() || null, finalImageUrl, priceCents, currency || 'COP', is_free ? 1 : 0, status === 'borrador' ? 'borrador' : (product.status === 'archivado' && status !== 'activo' ? 'archivado' : 'activo'), scheduleJson, financeAmountCents, product.id]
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
      return res.redirect('/productos?flash=' + encodeURIComponent('El producto tiene ventas: se archivó (ya no se vende) y los clientes conservan su acceso.'));
    }
    await db.query('DELETE FROM products WHERE id = ?', [id]);
    res.redirect('/productos?flash=' + encodeURIComponent('Producto eliminado'));
  } catch (err) { next(err); }
});

app.get('/usuarios', requireAdminAuth, async (req, res, next) => {
  try {
    const users = await db.query('SELECT id, name, email, plan, is_suspended, created_at FROM users ORDER BY created_at DESC');
    res.render('usuarios', { users, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/usuarios/:id/suspender', requireAdminAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id) || 0;
    await db.query('UPDATE users SET is_suspended = NOT is_suspended WHERE id = ?', [id]);
    const [u] = await db.query('SELECT is_suspended FROM users WHERE id = ?', [id]);
    if (u && u.is_suspended) await require('../lib/session-store').MysqlSessionStore.destroyForUser(id); // fuera de inmediato
    res.redirect('/usuarios');
  } catch (err) { next(err); }
});

app.post('/usuarios/:id/eliminar', requireAdminAuth, async (req, res, next) => {
  try {
    await db.query('DELETE FROM users WHERE id = ?', [req.params.id]);
    res.redirect('/usuarios?flash=' + encodeURIComponent('Usuario eliminado'));
  } catch (err) { next(err); }
});

app.get('/ventas', requireAdminAuth, async (req, res, next) => {
  try {
    const orders = await db.query(
      `SELECT o.*, u.name AS userName, u.email AS userEmail, p.title AS productTitle
       FROM orders o JOIN users u ON u.id = o.user_id JOIN products p ON p.id = o.product_id
       ORDER BY o.created_at DESC LIMIT 200`
    );
    res.render('ventas', { orders });
  } catch (err) { next(err); }
});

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
