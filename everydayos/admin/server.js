require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');

const db = require('../lib/db');
const settings = require('../lib/settings');
const { requireAdminAuth, redirectIfAdminAuthed, anyAdminExists, createAdmin, verifyAdminLogin, getAdminById } = require('./lib/admin-auth');

const app = express();
const PORT = process.env.ADMIN_PORT || 3101;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  name: 'nexora.admin.sid',
  secret: process.env.ADMIN_SESSION_SECRET || 'nexora-admin-dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 12 },
}));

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
  res.render('setup', { error: null });
});
app.post('/setup', async (req, res) => {
  try {
    if (await anyAdminExists()) return res.redirect('/login');
    const admin = await createAdmin(req.body);
    req.session.adminId = admin.id;
    res.redirect('/dashboard');
  } catch (err) {
    res.render('setup', { error: err.message });
  }
});

app.get('/login', redirectIfAdminAuthed, async (req, res) => {
  if (!(await anyAdminExists())) return res.redirect('/setup');
  res.render('login', { error: null });
});
app.post('/login', redirectIfAdminAuthed, async (req, res) => {
  const admin = await verifyAdminLogin(req.body.email, req.body.password);
  if (!admin) return res.render('login', { error: 'Correo o contraseña incorrectos' });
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

app.get('/ajustes', requireAdminAuth, async (req, res, next) => {
  try {
    const all = await settings.getAllSettings();
    res.render('ajustes', { settings: all, saved: req.query.saved || null });
  } catch (err) { next(err); }
});
app.post('/ajustes', requireAdminAuth, async (req, res, next) => {
  try {
    await settings.setSettings({
      site_name: req.body.site_name || '',
      logo_url: req.body.logo_url || '',
      favicon_url: req.body.favicon_url || '',
      seo_title: req.body.seo_title || '',
      seo_description: req.body.seo_description || '',
      seo_keywords: req.body.seo_keywords || '',
      seo_image: req.body.seo_image || '',
      brand_color: /^#[0-9a-fA-F]{6}$/.test(req.body.brand_color || '') ? req.body.brand_color : '#246bfd',
      mercadopago_public_key: req.body.mercadopago_public_key || '',
      mercadopago_access_token: req.body.mercadopago_access_token || '',
      paypal_client_id: req.body.paypal_client_id || '',
      paypal_secret: req.body.paypal_secret || '',
      paypal_mode: req.body.paypal_mode === 'live' ? 'live' : 'sandbox',
    });
    res.redirect('/ajustes?saved=1');
  } catch (err) { next(err); }
});

app.get('/productos', requireAdminAuth, async (req, res, next) => {
  try {
    const products = await db.query('SELECT * FROM products ORDER BY created_at DESC');
    res.render('productos', { products, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.get('/productos/nuevo', requireAdminAuth, (req, res) => {
  res.render('producto-form', { product: null, error: null });
});

app.post('/productos', requireAdminAuth, async (req, res, next) => {
  try {
    const { type, title, description, content_body, image_url, price, currency, is_free, status } = req.body;
    if (!title || !title.trim()) return res.render('producto-form', { product: req.body, error: 'El título es obligatorio' });
    const priceCents = Math.round(Number(price || 0) * 100);
    await db.query(
      'INSERT INTO products (type, title, description, content_body, image_url, price_cents, currency, is_free, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [type || 'otro', title.trim(), (description || '').trim() || null, (content_body || '').trim() || null, (image_url || '').trim() || null, priceCents, currency || 'COP', is_free ? 1 : 0, status === 'borrador' ? 'borrador' : 'activo']
    );
    res.redirect('/productos?flash=' + encodeURIComponent('Producto creado'));
  } catch (err) { next(err); }
});

app.get('/productos/:id/editar', requireAdminAuth, async (req, res, next) => {
  try {
    const [product] = await db.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!product) return next();
    res.render('producto-form', { product, error: null });
  } catch (err) { next(err); }
});

app.post('/productos/:id', requireAdminAuth, async (req, res, next) => {
  try {
    const [product] = await db.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!product) return next();
    const { type, title, description, content_body, image_url, price, currency, is_free, status } = req.body;
    if (!title || !title.trim()) return res.render('producto-form', { product: { ...product, ...req.body, id: product.id }, error: 'El título es obligatorio' });
    const priceCents = Math.round(Number(price || 0) * 100);
    await db.query(
      'UPDATE products SET type=?, title=?, description=?, content_body=?, image_url=?, price_cents=?, currency=?, is_free=?, status=? WHERE id=?',
      [type || 'otro', title.trim(), (description || '').trim() || null, (content_body || '').trim() || null, (image_url || '').trim() || null, priceCents, currency || 'COP', is_free ? 1 : 0, status === 'borrador' ? 'borrador' : 'activo', product.id]
    );
    res.redirect('/productos?flash=' + encodeURIComponent('Producto actualizado'));
  } catch (err) { next(err); }
});

app.post('/productos/:id/eliminar', requireAdminAuth, async (req, res, next) => {
  try {
    await db.query('DELETE FROM products WHERE id = ?', [req.params.id]);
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
    await db.query('UPDATE users SET is_suspended = NOT is_suspended WHERE id = ?', [req.params.id]);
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

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Error interno: ' + err.message);
});

db.ping()
  .then(() => db.migrate())
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Panel de administración NEXORA escuchando en http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('No se pudo conectar a la base de datos:', err.message);
    process.exit(1);
  });
