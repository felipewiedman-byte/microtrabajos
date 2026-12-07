require('dotenv').config();
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const path = require('path');
const health = require('./lib/health');
const multer = require('multer');

const db = require('./lib/db');
const dates = require('./lib/dates');
const { requireAuth, redirectIfAuthed, registerUser, verifyLogin, getUserById, UserError } = require('./lib/auth');
const { computeDashboard } = require('./lib/stats');
const settings = require('./lib/settings');
const payments = require('./lib/payments');
const store = require('./lib/store');
const orders = require('./lib/orders');
const notify = require('./lib/notify');
const duesLib = require('./lib/dues');
const help = require('./lib/help');
const assistant = require('./lib/assistant');
const { securityHeaders, csrf, rateLimit, failLimiter, safeJson } = require('./lib/security');
const { MysqlSessionStore, cookieOptions, warnIfDefaultSecret } = require('./lib/session-store');

const app = express();
const PORT = process.env.PORT || 3100;

require('./lib/async-routes').wrapAsyncRoutes(app);
require('./lib/lifecycle').installProcessGuards('nexora');

// Compresión gzip si el paquete está instalado (npm install). Sin él la app funciona igual.
try { app.use(require('compression')()); } catch { /* opcional */ }

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(securityHeaders);
app.locals.safeJson = safeJson;
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
const brand = require('./lib/brand');
// guide.js lleva un texto con el nombre de la marca: se sirve ya reemplazado.
let guideSrc = null; // guide.js se lee del disco una sola vez (antes: en cada petición)
app.get('/js/guide.js', async (req, res, next) => {
  try {
    if (guideSrc === null) guideSrc = await fs.promises.readFile(path.join(__dirname, 'public', 'js', 'guide.js'), 'utf8');
    res.type('application/javascript').set('Cache-Control', 'public, max-age=300').send(brand.apply(guideSrc, await brand.getName()));
  } catch (err) { next(err); }
});
app.locals.assetV = Date.now().toString(36);
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '30d' }));

warnIfDefaultSecret('SESSION_SECRET', process.env.SESSION_SECRET);
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.use(session({
  secret: process.env.SESSION_SECRET || 'everydayos-dev-secret-change-me',
  store: new MysqlSessionStore({ ttlMs: 1000 * 60 * 60 * 24 * 30 }),
  resave: false,
  saveUninitialized: false,
  cookie: cookieOptions(1000 * 60 * 60 * 24 * 30),
}));
app.use(csrf());
// Inicio de sesión: solo cuentan los intentos FALLIDOS, por IP + correo (8 cada 15 min) y por IP en total (40).
// Registro: 15 por IP cada 15 min. Así una oficina entera no se bloquea por iniciar sesión bien.
const loginKey = (req) => req.ip + '|' + String((req.body && req.body.email) || '').trim().toLowerCase().slice(0, 190);
const loginLimiter = failLimiter({ max: 8, key: loginKey });
const loginIpLimiter = failLimiter({ max: 40, key: (req) => req.ip });
const registerLimiter = rateLimit({ max: 15 });
const searchLimiter = rateLimit({ windowMs: 60 * 1000, max: 90, key: (req) => req.session.userId || req.ip });
// Mensaje que sí puede ver el usuario: solo los errores pensados para él; el resto se registra y se oculta.
const safeMessage = (err, req, fallback) => {
  if (err instanceof UserError) return err.message;
  console.error('[error]', req.method, req.path, err);
  return fallback;
};

// Avisos de una sola vez guardados en la sesión (no viajan en la URL: nadie puede
// fabricar un enlace con un mensaje falso). Las rutas siguen usando
// res.redirect('/x?flash=...'); aquí se mueve el aviso a la sesión.
app.use((req, res, next) => {
  const orig = res.redirect.bind(res);
  res.redirect = function (a, b) {
    let status = 302, url = a;
    if (typeof a === 'number') { status = a; url = b; }
    try {
      const u = new URL(url, 'http://local');
      if (u.searchParams.has('flash') || u.searchParams.has('error')) {
        req.session.nxFlash = { flash: u.searchParams.get('flash'), error: u.searchParams.get('error') };
        u.searchParams.delete('flash'); u.searchParams.delete('error');
        url = u.pathname + u.search;
      }
    } catch { /* URL no válida: se deja tal cual */ }
    return orig(status, url);
  };
  if (req.method === 'GET') {
    delete req.query.flash; delete req.query.error; // ignora avisos falsificados en la URL
    if (req.session && req.session.nxFlash) {
      const f = req.session.nxFlash; delete req.session.nxFlash;
      if (f.flash) req.query.flash = f.flash;
      if (f.error) req.query.error = f.error;
    }
  }
  next();
});


const V = require('./lib/validate');
const NAV = require('./lib/nav');
app.use(async (req, res, next) => {
  res.locals.navGroups = NAV.GROUPS;
  res.locals.navSlug = req.path.split('/')[1] || '';
  res.locals.user = null;
  if (req.session.userId) {
    try {
      const u = await getUserById(req.session.userId);
      if (u && u.is_suspended) {
        return req.session.destroy(() => res.redirect('/login?suspended=1'));
      }
      res.locals.user = u;
    } catch {
      res.locals.user = null;
    }
  }
  try {
    res.locals.siteSettings = await settings.getPublicSettings();
  } catch {
    res.locals.siteSettings = await settings.getPublicSettings().catch(() => ({}));
  }
  next();
});
app.use(brand.middleware());

app.get('/', (req, res) => (req.session.userId ? res.redirect('/dashboard') : res.render('landing')));

// Inicia sesión con un identificador NUEVO (evita la fijación de sesión) conservando el aviso pendiente.
function signIn(req, userId) {
  return new Promise((resolve, reject) => req.session.regenerate((err) => {
    if (err) return reject(err);
    req.session.userId = userId;
    req.session.save((e) => (e ? reject(e) : resolve()));
  }));
}

app.get('/login', redirectIfAuthed, (req, res) => res.render('login', { error: req.query.suspended ? 'Esta cuenta está suspendida. Contacta a soporte.' : null }));
app.post('/login', loginIpLimiter.guard, loginLimiter.guard, redirectIfAuthed, async (req, res) => {
  try {
    const user = await verifyLogin(req.body.email, req.body.password);
    if (!user) { loginLimiter.fail(req); loginIpLimiter.fail(req); return res.render('login', { error: 'Correo o contraseña incorrectos' }); }
    if (user.is_suspended) return res.render('login', { error: 'Esta cuenta está suspendida. Contacta a soporte.' });
    loginLimiter.clear(req);
    await signIn(req, user.id);
    res.redirect('/dashboard');
  } catch (err) {
    res.render('login', { error: safeMessage(err, req, 'No pudimos iniciar tu sesión ahora. Inténtalo de nuevo en un momento.') });
  }
});

app.get('/register', redirectIfAuthed, (req, res) => res.render('register', { error: null }));
app.post('/register', registerLimiter, redirectIfAuthed, async (req, res) => {
  try {
    const user = await registerUser(req.body);
    await signIn(req, user.id);
    res.redirect('/dashboard');
  } catch (err) {
    res.render('register', { error: safeMessage(err, req, 'No pudimos crear tu cuenta ahora. Inténtalo de nuevo en un momento.') });
  }
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

const packsLibShared = require('./lib/packs');
app.locals.typeMeta = require('./lib/storemeta');
function addPackInfo(products) {
  products.forEach((p) => {
    const pk = p.pack_key ? packsLibShared.get(p.pack_key) : null;
    if (!pk) return;
    const g = pk.goal ? pk.goal(packsLibShared.resolveParams(pk, {})) : null;
    const span = pk.days >= 56 && pk.days % 7 === 0 ? Math.round(pk.days / 7) + ' semanas' : pk.days + ' días';
    p.pk = { span, section: pk.section, figure: g ? packsLibShared.money(g.target) : span, label: g ? 'Meta en ' + span : 'Duración del plan' };
  });
  return products;
}

// Primer día del mes siguiente a 'YYYY-MM' (para filtrar por rango y poder usar el índice de fecha).
function nextMonthStart(month) {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
}

app.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const stats = await computeDashboard(req.session.userId);
    const today = duesLib.localToday();
    const dueRows = await db.query('SELECT id, title, category, amount, due_date, pay_url FROM dues WHERE user_id = ? AND is_paid = 0 ORDER BY due_date ASC, id ASC LIMIT 4', [req.session.userId]);
    // solo si no hay pendientes hace falta saber si existen vencimientos pagados (distingue "sin nada" de "al día")
    const hasDues = dueRows.length > 0 || (await db.query('SELECT 1 FROM dues WHERE user_id = ? LIMIT 1', [req.session.userId])).length > 0;
    const upcomingDues = dueRows.map((d) => { const iso = String(d.due_date).slice(0, 10); return Object.assign({}, d, { iso, days: duesLib.daysBetween(today, iso), label: duesLib.dueLabel(iso, today) }); });
    const todayPlans = (await require('./lib/plans').view(req.session.userId, today)).filter((p) => p.status === 'activo' && p.cur && !p.cur.rest).slice(0, 4);
    const storeRows = await db.query(
      `SELECT p.id, p.title, p.type, p.price_cents, p.currency, p.is_free, p.image_url, p.pack_key
       FROM products p LEFT JOIN purchases purch ON purch.product_id = p.id AND purch.user_id = ?
       WHERE p.status = 'activo' AND purch.id IS NULL ORDER BY p.created_at DESC LIMIT 12`, [req.session.userId]);
    const storeItems = addPackInfo(storeRows);
    res.render('dashboard', { user: res.locals.user, stats, upcomingDues, hasDues, todayPlans, storeItems });
  } catch (err) { next(err); }
});

app.get('/estadisticas', requireAuth, async (req, res, next) => {
  try {
    const stats = await computeDashboard(req.session.userId);
    res.render('estadisticas', { user: res.locals.user, stats });
  } catch (err) { next(err); }
});

// ---------- Guía interactiva, Centro de ayuda y asistente de ayuda ----------
app.get('/api/help', requireAuth, (req, res) => {
  res.set('Cache-Control', 'private, max-age=300');
  res.json(help.publicKB());
});

const GUIDE_KEY = /^[a-z0-9:_-]{1,80}$/;
app.get('/api/guide', requireAuth, async (req, res) => {
  try {
    const rows = await db.query('SELECT item_key FROM guide_progress WHERE user_id = ?', [req.session.userId]);
    res.json({ done: rows.map((r) => r.item_key) });
  } catch { res.json({ done: [] }); }
});
app.post('/api/guide', requireAuth, async (req, res) => {
  const key = String((req.body && req.body.key) || '');
  if (!GUIDE_KEY.test(key)) return res.status(400).json({ error: 'Clave no válida' });
  try {
    await db.query('INSERT IGNORE INTO guide_progress (user_id, item_key) VALUES (?, ?)', [req.session.userId, key]);
    res.json({ ok: true });
  } catch { res.json({ ok: false }); }
});
app.post('/api/guide/reset', requireAuth, async (req, res) => {
  const prefix = String((req.body && req.body.prefix) || '');
  if (!/^[a-z]{1,20}:?$/.test(prefix)) return res.status(400).json({ error: 'Prefijo no válido' });
  try {
    await db.query('DELETE FROM guide_progress WHERE user_id = ? AND item_key LIKE ?', [req.session.userId, prefix + '%']);
    res.json({ ok: true });
  } catch { res.json({ ok: false }); }
});

app.get('/ayuda', requireAuth, (req, res) => {
  res.render('ayuda', { user: res.locals.user, kb: help.publicKB() });
});

app.post('/asistente/preguntar', requireAuth, async (req, res, next) => {
  try {
    const q = String((req.body && req.body.q) || '').slice(0, 300);
    const it = require('./lib/insights').intent(q);
    if (it) {
      const r = await require('./lib/insights').run(db, req.session.userId, it);
      return res.json(Object.assign({ suggestions: assistant.SUGGESTIONS }, r));
    }
    res.json(assistant.answer(q));
  } catch (err) { next(err); }
});

app.get('/asistente', requireAuth, (req, res) => {
  res.render('asistente', { user: res.locals.user });
});

app.get('/api/search', requireAuth, searchLimiter, async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (q.length < 2) return res.json({ results: [] });
    const like = `%${q}%`;
    const userId = req.session.userId;
    const [tasks, events, transactions, recipes, documents, courses] = await Promise.all([
      db.query('SELECT id, title, due_date FROM tasks WHERE user_id = ? AND title LIKE ? ORDER BY id DESC LIMIT 5', [userId, like]),
      db.query('SELECT id, title, event_date FROM events WHERE user_id = ? AND title LIKE ? ORDER BY event_date DESC LIMIT 5', [userId, like]),
      db.query('SELECT id, category, description, amount, type FROM transactions WHERE user_id = ? AND (category LIKE ? OR description LIKE ?) ORDER BY id DESC LIMIT 5', [userId, like, like]),
      db.query('SELECT id, title FROM recipes WHERE user_id = ? AND title LIKE ? ORDER BY id DESC LIMIT 5', [userId, like]),
      db.query('SELECT id, title FROM documents WHERE user_id = ? AND title LIKE ? ORDER BY id DESC LIMIT 5', [userId, like]),
      db.query('SELECT id, title FROM courses WHERE user_id = ? AND title LIKE ? ORDER BY id DESC LIMIT 5', [userId, like]),
    ]);
    const results = [
      ...tasks.map((t) => ({ type: 'Tarea', title: t.title, meta: t.due_date ? ('vence ' + t.due_date) : 'sin fecha', href: '/tareas' })),
      ...events.map((e) => ({ type: 'Evento', title: e.title, meta: e.event_date, href: '/calendario' })),
      ...transactions.map((t) => ({ type: t.type === 'ingreso' ? 'Ingreso' : 'Gasto', title: t.description || t.category, meta: '$' + Number(t.amount).toLocaleString('es-CO'), href: '/finanzas' })),
      ...recipes.map((r) => ({ type: 'Receta', title: r.title, meta: 'Alimentación', href: '/nutricion/recetas/' + r.id })),
      ...documents.map((d) => ({ type: 'Documento', title: d.title, meta: 'Documentos', href: '/documentos' })),
      ...courses.map((c) => ({ type: 'Curso', title: c.title, meta: 'Aprendizaje', href: '/estudios' })),
    ].slice(0, 20);
    res.json({ results });
  } catch (err) { next(err); }
});

// Calendario de Mi espacio: items de un mes concreto (los meses viejos no se cargan con la página)
app.get('/api/calendario', requireAuth, async (req, res, next) => {
  try {
    const mes = String(req.query.mes || '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return res.status(400).json([]);
    const from = mes + '-01';
    const to = dates.nextMonthStart(mes);
    const [tasks, events] = await Promise.all([
      db.query('SELECT id, title, due_date, is_done FROM tasks WHERE user_id = ? AND due_date >= ? AND due_date < ? ORDER BY due_date LIMIT 300', [req.session.userId, from, to]),
      db.query('SELECT id, title, event_date, event_time FROM events WHERE user_id = ? AND event_date >= ? AND event_date < ? ORDER BY event_date, event_time LIMIT 300', [req.session.userId, from, to]),
    ]);
    res.json([
      ...tasks.map((t) => ({ k: 'task', id: t.id, d: String(t.due_date).slice(0, 10), t: null, l: t.title, x: !!t.is_done })),
      ...events.map((e) => ({ k: 'event', id: e.id, d: String(e.event_date).slice(0, 10), t: e.event_time ? String(e.event_time).slice(0, 5) : null, l: e.title, x: false })),
    ]);
  } catch (err) { next(err); }
});

app.get('/api/notifications', requireAuth, async (req, res, next) => {
  try {
    res.set('Cache-Control', 'private, max-age=60');
    const userId = req.session.userId;
    const today = dates.localToday();
    const month = today.slice(0, 7);
    const [overdueTasks, todayEvents, budgets, monthTx, dueSoon] = await Promise.all([
      db.query('SELECT id, title, due_date FROM tasks WHERE user_id = ? AND is_done = 0 AND due_date IS NOT NULL AND due_date < ? ORDER BY due_date ASC LIMIT 5', [userId, today]),
      db.query('SELECT id, title, event_time FROM events WHERE user_id = ? AND event_date = ? ORDER BY event_time ASC LIMIT 5', [userId, today]),
      db.query('SELECT category, monthly_limit FROM budgets WHERE user_id = ?', [userId]),
      db.query("SELECT category, amount FROM transactions WHERE user_id = ? AND type = 'gasto' AND tx_date >= ? AND tx_date < ?", [userId, month + '-01', nextMonthStart(month)]),
      db.query('SELECT id, title, due_date FROM dues WHERE user_id = ? AND is_paid = 0 AND due_date <= DATE_ADD(CURDATE(), INTERVAL 3 DAY) ORDER BY due_date ASC LIMIT 5', [userId]),
    ]);
    const spentByCategory = {};
    monthTx.forEach((t) => { spentByCategory[t.category] = (spentByCategory[t.category] || 0) + Number(t.amount); });
    const overBudget = budgets.filter((b) => (spentByCategory[b.category] || 0) > Number(b.monthly_limit));

    const notifications = [
      ...overdueTasks.map((t) => ({ kind: 'overdue', text: `Tarea atrasada: "${t.title}"`, href: '/tareas' })),
      ...todayEvents.map((e) => ({ kind: 'event', text: `Hoy: ${e.title}${e.event_time ? ' a las ' + e.event_time.slice(0, 5) : ''}`, href: '/calendario' })),
      ...dueSoon.map((d) => ({ kind: 'due', text: `${d.title}: ${duesLib.dueLabel(String(d.due_date).slice(0, 10), duesLib.localToday()).toLowerCase()}`, href: '/facturas' })),
      ...overBudget.map((b) => ({ kind: 'budget', text: `Presupuesto de "${b.category}" excedido`, href: '/finanzas' })),
    ];
    res.json({ count: notifications.length, notifications });
  } catch (err) { next(err); }
});

// ---------- Mi semana (resumen semanal con conclusiones) ----------
// ===== Modo familia: un hogar compartido (tareas, facturas, compras y gastos). Lo personal sigue privado. =====
const houseLib = require('./lib/household');
async function myHouse(userId) {
  const r = await db.query('SELECT h.id, h.name, h.owner_id FROM household_members m JOIN households h ON h.id = m.household_id WHERE m.user_id = ?', [userId]);
  return r[0] || null;
}
const familiaBack = (res, msg, err) => res.redirect('/familia?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));

app.get('/familia', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const house = await myHouse(userId);
    if (!house) return res.render('familia', { user: res.locals.user, house: null, flash: req.query.flash || null, error: req.query.error || null });
    const today = duesLib.localToday();
    const month = today.slice(0, 7);
    const [members, open, done, spent, invite] = await Promise.all([
      db.query('SELECT u.id, u.name FROM household_members m JOIN users u ON u.id = m.user_id WHERE m.household_id = ? ORDER BY m.joined_at', [house.id]),
      db.query("SELECT i.*, u.name AS by_name FROM household_items i LEFT JOIN users u ON u.id = i.created_by WHERE i.household_id = ? AND i.kind <> 'gasto' AND i.is_done = 0 ORDER BY i.due_date IS NULL, i.due_date, i.id DESC LIMIT 100", [house.id]),
      db.query("SELECT i.*, u.name AS by_name FROM household_items i LEFT JOIN users u ON u.id = i.done_by WHERE i.household_id = ? AND i.kind <> 'gasto' AND i.is_done = 1 ORDER BY i.id DESC LIMIT 10", [house.id]),
      db.query("SELECT i.id, i.title, i.amount, i.item_date, i.created_by, u.name AS by_name FROM household_items i LEFT JOIN users u ON u.id = i.created_by WHERE i.household_id = ? AND i.kind = 'gasto' AND DATE_FORMAT(i.item_date, '%Y-%m') = ? ORDER BY i.item_date DESC, i.id DESC LIMIT 200", [house.id, month]),
      db.query('SELECT code, expires_at FROM household_invites WHERE household_id = ? AND expires_at > NOW() ORDER BY expires_at DESC LIMIT 1', [house.id]),
    ]);
    const paid = {}; spent.forEach((g) => { paid[g.created_by] = (paid[g.created_by] || 0) + Number(g.amount); });
    const balance = houseLib.settle(paid, members.map((m) => m.id));
    res.render('familia', { user: res.locals.user, house, isOwner: house.owner_id === userId, members, open, done, spent, balance, paid, invite: invite[0] || null, today, flash: req.query.flash || null, error: req.query.error || null });
  } catch (err) { next(err); }
});

app.post('/familia/crear', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId;
    if (await myHouse(userId)) return familiaBack(res, 'Ya perteneces a un hogar.', true);
    const name = String(req.body.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!name) return familiaBack(res, 'Ponle un nombre a tu hogar.', true);
    const r = await db.query('INSERT INTO households (name, owner_id) VALUES (?, ?)', [name, userId]);
    await db.query('INSERT INTO household_members (user_id, household_id) VALUES (?, ?)', [userId, r.insertId]);
    familiaBack(res, '¡Hogar creado! Invita a tu familia con un código.');
  } catch (err) { next(err); }
});

app.post('/familia/invitar', requireAuth, async (req, res, next) => {
  try {
    const house = await myHouse(req.session.userId);
    if (!house) return res.redirect('/familia');
    await db.query('DELETE FROM household_invites WHERE household_id = ? OR expires_at < NOW()', [house.id]);
    await db.query('INSERT INTO household_invites (code, household_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))', [houseLib.newCode(), house.id]);
    res.redirect('/familia');
  } catch (err) { next(err); }
});

app.post('/familia/unirse', requireAuth, rateLimit({ max: 10 }), async (req, res, next) => {
  try {
    const userId = req.session.userId;
    if (await myHouse(userId)) return familiaBack(res, 'Ya perteneces a un hogar. Sal de él primero si quieres unirte a otro.', true);
    const code = String(req.body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const inv = code ? await db.query('SELECT household_id FROM household_invites WHERE code = ? AND expires_at > NOW()', [code]) : [];
    if (!inv.length) return familiaBack(res, 'Ese código no es válido o ya venció. Pide uno nuevo.', true);
    const n = await db.query('SELECT COUNT(*) AS n FROM household_members WHERE household_id = ?', [inv[0].household_id]);
    if (Number(n[0].n) >= houseLib.MAX_MEMBERS) return familiaBack(res, 'Ese hogar ya tiene el máximo de ' + houseLib.MAX_MEMBERS + ' personas.', true);
    await db.query('INSERT INTO household_members (user_id, household_id) VALUES (?, ?)', [userId, inv[0].household_id]);
    familiaBack(res, '¡Listo! Ya eres parte del hogar.');
  } catch (err) { next(err); }
});

app.post('/familia/item', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const house = await myHouse(userId);
    if (!house) return res.redirect('/familia');
    const p = houseLib.parseItem(req.body, duesLib.localToday());
    if (p.error) return familiaBack(res, p.error, true);
    const it = p.value;
    if (it.kind !== 'gasto') {
      const c = await db.query("SELECT COUNT(*) AS n FROM household_items WHERE household_id = ? AND kind <> 'gasto' AND is_done = 0", [house.id]);
      if (Number(c[0].n) >= houseLib.MAX_OPEN_ITEMS) return familiaBack(res, 'Hay demasiados pendientes abiertos en el hogar. Cierra algunos primero.', true);
    }
    await db.query('INSERT INTO household_items (household_id, kind, title, amount, due_date, item_date, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [house.id, it.kind, it.title, it.amount, it.kind === 'gasto' ? null : it.dueDate, it.itemDate, userId]);
    familiaBack(res, it.kind === 'gasto' ? 'Gasto del hogar anotado.' : 'Anotado para todo el hogar.');
  } catch (err) { next(err); }
});

app.post('/familia/item/:id/toggle', requireAuth, async (req, res, next) => {
  try {
    const house = await myHouse(req.session.userId);
    if (!house) return res.redirect('/familia');
    await db.query("UPDATE household_items SET done_by = IF(is_done = 0, ?, NULL), is_done = 1 - is_done WHERE id = ? AND household_id = ? AND kind <> 'gasto'", [req.session.userId, Number(req.params.id) || 0, house.id]);
    res.redirect('/familia');
  } catch (err) { next(err); }
});

app.post('/familia/item/:id/delete', requireAuth, async (req, res, next) => {
  try {
    const house = await myHouse(req.session.userId);
    if (!house) return res.redirect('/familia');
    await db.query('DELETE FROM household_items WHERE id = ? AND household_id = ?', [Number(req.params.id) || 0, house.id]);
    familiaBack(res, 'Eliminado.');
  } catch (err) { next(err); }
});

app.post('/familia/salir', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const house = await myHouse(userId);
    if (!house) return res.redirect('/familia');
    await db.query('DELETE FROM household_members WHERE user_id = ?', [userId]);
    const rest = await db.query('SELECT user_id FROM household_members WHERE household_id = ? ORDER BY joined_at LIMIT 1', [house.id]);
    if (!rest.length) await db.query('DELETE FROM households WHERE id = ?', [house.id]);
    else if (house.owner_id === userId) await db.query('UPDATE households SET owner_id = ? WHERE id = ?', [rest[0].user_id, house.id]);
    familiaBack(res, 'Saliste del hogar. Tus datos personales no se tocaron.');
  } catch (err) { next(err); }
});

app.post('/familia/miembro/:uid/quitar', requireAuth, async (req, res, next) => {
  try {
    const house = await myHouse(req.session.userId);
    const uid = Number(req.params.uid) || 0;
    if (!house || house.owner_id !== req.session.userId || uid === req.session.userId) return res.redirect('/familia');
    await db.query('DELETE FROM household_members WHERE user_id = ? AND household_id = ?', [uid, house.id]);
    familiaBack(res, 'Persona retirada del hogar.');
  } catch (err) { next(err); }
});


// Avisos por correo: un solo lugar para elegir qué le llega al usuario a su correo.
app.get('/avisos', requireAuth, async (req, res, next) => {
  try {
    const [pref, smtp, u] = await Promise.all([
      db.query('SELECT weekly_email, email_dues, email_family, email_budget, email_savings, email_plans FROM user_prefs WHERE user_id = ?', [req.session.userId]),
      require('./lib/settings').getSetting('smtp_host'),
      db.query('SELECT email FROM users WHERE id = ?', [req.session.userId]),
    ]);
    const p = pref[0] || { weekly_email: 0, email_dues: 1, email_family: 1, email_budget: 1, email_savings: 1, email_plans: 1 };
    res.render('avisos', { user: res.locals.user, email: u[0] ? u[0].email : '', prefs: { weekly: !!p.weekly_email, dues: !!p.email_dues, family: !!p.email_family, budget: !!p.email_budget, savings: !!p.email_savings, plans: !!p.email_plans }, smtpOk: !!smtp, flash: req.query.flash || null });
  } catch (err) { next(err); }
});
app.post('/avisos', requireAuth, async (req, res, next) => {
  try {
    const b = req.body || {};
    await db.query('INSERT INTO user_prefs (user_id, weekly_email, email_dues, email_family, email_budget, email_savings, email_plans) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE weekly_email = VALUES(weekly_email), email_dues = VALUES(email_dues), email_family = VALUES(email_family), email_budget = VALUES(email_budget), email_savings = VALUES(email_savings), email_plans = VALUES(email_plans)',
      [req.session.userId, b.weekly ? 1 : 0, b.dues ? 1 : 0, b.family ? 1 : 0, b.budget ? 1 : 0, b.savings ? 1 : 0, b.plans ? 1 : 0]);
    res.redirect('/avisos?flash=' + encodeURIComponent('Listo, guardamos tus avisos por correo.'));
  } catch (err) { next(err); }
});

// ---------- Metas de ahorro ----------
const savingsLib = require('./lib/savings');
const ahorroBack = (res, msg, err) => res.redirect('/ahorro?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));
app.get('/ahorro', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const today = duesLib.localToday();
    const [goals, hist, recent] = await Promise.all([
      db.query('SELECT g.id, g.title, g.target, g.deadline, DATE(g.created_at) AS created, COALESCE(SUM(d.amount), 0) AS saved FROM savings_goals g LEFT JOIN savings_deposits d ON d.goal_id = g.id WHERE g.user_id = ? GROUP BY g.id ORDER BY g.id DESC LIMIT 60', [userId]),
      db.query("SELECT DATE_FORMAT(dep_date, '%Y-%m') AS m, SUM(amount) AS total FROM savings_deposits WHERE user_id = ? AND dep_date >= DATE_SUB(?, INTERVAL 5 MONTH) GROUP BY m ORDER BY m", [userId, today.slice(0, 7) + '-01']),
      db.query('SELECT d.goal_id, d.amount, d.note, d.dep_date FROM savings_deposits d WHERE d.user_id = ? ORDER BY d.id DESC LIMIT 40', [userId]),
    ]);
    const items = goals.map((g) => Object.assign({}, g, { p: savingsLib.progress({ target: g.target, deadline: g.deadline, created: g.created }, g.saved, today), recent: recent.filter((r) => r.goal_id === g.id).slice(0, 4) }));
    const rank = { overdue: 0, behind: 1, ontrack: 2, nodeadline: 3, done: 4 };
    items.sort((a, b) => rank[a.p.status] - rank[b.p.status] || b.id - a.id);
    const active = items.filter((i) => i.p.status !== 'done');
    res.render('ahorro', {
      user: res.locals.user, items, today, hist, flash: req.query.flash || null, error: req.query.error || null,
      kpis: { saved: items.reduce((s, i) => s + i.p.saved, 0), active: active.length, done: items.length - active.length, behind: items.filter((i) => i.p.status === 'behind' || i.p.status === 'overdue').length },
      canAdd: active.length < savingsLib.MAX_ACTIVE,
    });
  } catch (err) { next(err); }
});
app.post('/ahorro', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const p = savingsLib.parseGoal(req.body, duesLib.localToday());
    if (p.error) return ahorroBack(res, p.error, true);
    const n = await db.query('SELECT COUNT(*) AS n FROM savings_goals WHERE user_id = ?', [userId]);
    if (Number(n[0].n) >= 60) return ahorroBack(res, 'Ya tienes muchas metas. Elimina alguna cumplida para crear otra.', true);
    await db.query('INSERT INTO savings_goals (user_id, title, target, deadline) VALUES (?, ?, ?, ?)', [userId, p.value.title, p.value.target, p.value.deadline]);
    ahorroBack(res, '¡Meta creada! Ahora abona lo que lleves para empezar a ver el avance.');
  } catch (err) { next(err); }
});
app.post('/ahorro/:id/abonar', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId, id = Number(req.params.id) || 0;
    const p = savingsLib.parseDeposit(req.body, duesLib.localToday());
    if (p.error) return ahorroBack(res, p.error, true);
    // La meta se bloquea mientras se comprueba el saldo: retiros simultáneos no superan lo ahorrado.
    const out = await db.transaction(async (q) => {
      const own = await q('SELECT id FROM savings_goals WHERE id = ? AND user_id = ? FOR UPDATE', [id, userId]);
      if (!own.length) return { none: true };
      const [g] = await q('SELECT COALESCE(SUM(amount), 0) AS saved FROM savings_deposits WHERE goal_id = ?', [id]);
      if (p.value.amount < 0 && -p.value.amount > Number(g.saved)) return { error: 'No puedes retirar más de lo que has ahorrado en esta meta (' + savingsLib.money(g.saved) + ').' };
      await q('INSERT INTO savings_deposits (goal_id, user_id, amount, note, dep_date) VALUES (?, ?, ?, ?, ?)', [id, userId, p.value.amount, p.value.note, p.value.date]);
      return {};
    });
    if (out.none) return res.redirect('/ahorro');
    if (out.error) return ahorroBack(res, out.error, true);
    ahorroBack(res, p.value.amount > 0 ? 'Abono guardado.' : 'Retiro registrado.');
  } catch (err) { next(err); }
});
app.post('/ahorro/:id/delete', requireAuth, async (req, res, next) => {
  try {
    await db.query('DELETE FROM savings_goals WHERE id = ? AND user_id = ?', [Number(req.params.id) || 0, req.session.userId]);
    ahorroBack(res, 'Meta eliminada.');
  } catch (err) { next(err); }
});

// ---------- Planes guiados (se activan al comprar) ----------
const plansLib = require('./lib/plans');
const packsLib = require('./lib/packs');
const planesBack = (res, msg, err) => res.redirect('/planes?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));
app.get('/planes', requireAuth, async (req, res, next) => {
  try {
    const plans = await plansLib.view(req.session.userId, duesLib.localToday());
    res.render('planes', { user: res.locals.user, plans, money: packsLib.money, flash: req.query.flash || null, error: req.query.error || null });
  } catch (err) { next(err); }
});
app.post('/planes/:id/dia', requireAuth, async (req, res, next) => {
  try {
    const b = req.body || {};
    const r = b.undo ? await plansLib.uncheck(req.session.userId, Number(req.params.id) || 0, b.day) : await plansLib.check(req.session.userId, Number(req.params.id) || 0, b.day, duesLib.localToday());
    if (r.error) return planesBack(res, r.error, true);
    planesBack(res, b.undo ? 'Listo, desmarcamos ese día.' : r.finished ? '¡Terminaste el plan completo! Felicitaciones.' : r.amount ? '¡Hecho! Registramos ' + packsLib.money(r.amount) + ' en tu meta de Ahorro.' : '¡Hecho! Un día más.');
  } catch (err) { next(err); }
});
app.post('/planes/:id/ajustar', requireAuth, async (req, res, next) => {
  try {
    const r = await plansLib.setParams(req.session.userId, Number(req.params.id) || 0, req.body || {});
    planesBack(res, r.error || 'Plan ajustado. Ya puedes empezar.', !!r.error);
  } catch (err) { next(err); }
});
app.post('/planes/:id/reiniciar', requireAuth, async (req, res, next) => {
  try {
    const r = await plansLib.restart(req.session.userId, Number(req.params.id) || 0, duesLib.localToday());
    planesBack(res, r.error || 'Plan reiniciado desde hoy. ¡Vamos de nuevo!', !!r.error);
  } catch (err) { next(err); }
});
app.post('/planes/:id/abandonar', requireAuth, async (req, res, next) => {
  try { await plansLib.abandon(req.session.userId, Number(req.params.id) || 0); planesBack(res, 'Plan cerrado. Lo registrado hasta hoy se queda en tus secciones.'); } catch (err) { next(err); }
});

// ---------- Deudas y cuotas ----------
const debtsLib = require('./lib/debts');
const deudasBack = (res, msg, err) => res.redirect('/deudas?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));
app.get('/deudas', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId, today = duesLib.localToday();
    const [rows, recent] = await Promise.all([
      db.query('SELECT id, title, creditor, kind, principal, balance, installment, rate, pay_day FROM debts WHERE user_id = ? ORDER BY balance = 0, rate DESC, balance DESC LIMIT 60', [userId]),
      db.query('SELECT debt_id, amount, note, pay_date FROM debt_payments WHERE user_id = ? ORDER BY id DESC LIMIT 60', [userId]),
    ]);
    const items = rows.map((d) => Object.assign({}, d, { proj: debtsLib.project(d, today), recent: recent.filter((r) => r.debt_id === d.id).slice(0, 4) }));
    const sum = debtsLib.summarize(rows, today);
    res.render('deudas', { user: res.locals.user, items, sum, timeline: debtsLib.timeline(rows.filter((d) => Number(d.balance) > 0), today), kinds: debtsLib.KINDS, today, canAdd: items.filter((i) => Number(i.balance) > 0).length < 30, flash: req.query.flash || null, error: req.query.error || null });
  } catch (err) { next(err); }
});
app.post('/deudas', requireAuth, async (req, res, next) => {
  try {
    const p = debtsLib.parseDebt(req.body, duesLib.localToday());
    if (p.error) return deudasBack(res, p.error, true);
    const v = p.value;
    const n = await db.query('SELECT COUNT(*) AS n FROM debts WHERE user_id = ?', [req.session.userId]);
    if (Number(n[0].n) >= 60) return deudasBack(res, 'Ya tienes muchas deudas registradas. Elimina alguna pagada para añadir otra.', true);
    await db.query('INSERT INTO debts (user_id, title, creditor, kind, principal, balance, installment, rate, pay_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [req.session.userId, v.title, v.creditor, v.kind, v.balance, v.balance, v.installment, v.rate, v.payDay]);
    deudasBack(res, 'Deuda registrada. Aquí verás cuándo terminas de pagarla.');
  } catch (err) { next(err); }
});
app.post('/deudas/:id/pagar', requireAuth, async (req, res, next) => {
  try {
    const userId = req.session.userId, id = Number(req.params.id) || 0;
    const p = debtsLib.parsePayment(req.body, duesLib.localToday());
    if (p.error) return deudasBack(res, p.error, true);
    // El saldo se lee BLOQUEADO dentro de la transacción: pagos simultáneos no superan lo que se debe.
    const out = await db.transaction(async (q) => {
      const [d] = await q('SELECT id, title, balance FROM debts WHERE id = ? AND user_id = ? FOR UPDATE', [id, userId]);
      if (!d) return { none: true };
      const bal = Number(d.balance);
      if (bal <= 0) return { error: 'Esa deuda ya está pagada.' };
      const amt = Math.min(p.value.amount, bal); // nunca baja de cero
      await q('INSERT INTO debt_payments (debt_id, user_id, amount, note, pay_date) VALUES (?, ?, ?, ?, ?)', [id, userId, amt, p.value.note, p.value.date]);
      await q('UPDATE debts SET balance = GREATEST(0, balance - ?), reminded_month = NULL WHERE id = ? AND user_id = ?', [amt, id, userId]);
      if (p.value.asExpense) await q("INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, 'gasto', ?, 'Deudas', ?, ?)", [userId, amt, 'Pago: ' + d.title, p.value.date]);
      return { paid: amt >= bal };
    });
    if (out.none) return res.redirect('/deudas');
    if (out.error) return deudasBack(res, out.error, true);
    deudasBack(res, out.paid ? '¡Deuda pagada por completo!' : 'Pago registrado: tu saldo bajó.');
  } catch (err) { next(err); }
});
app.post('/deudas/:id/saldo', requireAuth, async (req, res, next) => {
  try {
    const bal = require('./lib/dues').parseMoney(String(req.body.balance || ''));
    if (!Number.isFinite(bal) || bal < 0 || /-/.test(String(req.body.balance))) return deudasBack(res, 'Escribe el saldo actual (puede ser cero).', true);
    await db.query('UPDATE debts SET balance = ? WHERE id = ? AND user_id = ?', [Math.round(bal), Number(req.params.id) || 0, req.session.userId]);
    deudasBack(res, 'Saldo actualizado.');
  } catch (err) { next(err); }
});
app.post('/deudas/:id/delete', requireAuth, async (req, res, next) => {
  try {
    await db.query('DELETE FROM debts WHERE id = ? AND user_id = ?', [Number(req.params.id) || 0, req.session.userId]);
    deudasBack(res, 'Deuda eliminada.');
  } catch (err) { next(err); }
});

app.get('/resumen', requireAuth, async (req, res, next) => {
  try {
    const summary = await require('./lib/weekly').load(db, req.session.userId);
    const [pref] = await db.query('SELECT weekly_email FROM user_prefs WHERE user_id = ?', [req.session.userId]);
    const smtpOk = !!(await require('./lib/settings').getSetting('smtp_host'));
    res.render('resumen', { user: res.locals.user, flash: req.query.flash || null, summary, weeklyEmail: !!(pref && pref.weekly_email), smtpOk });
  } catch (err) { next(err); }
});

app.post('/resumen/correo', requireAuth, async (req, res, next) => {
  try {
    const on = req.body.weeklyEmail ? 1 : 0;
    await db.query('INSERT INTO user_prefs (user_id, weekly_email) VALUES (?, ?) ON DUPLICATE KEY UPDATE weekly_email = VALUES(weekly_email)', [req.session.userId, on]);
    res.redirect('/resumen?flash=' + encodeURIComponent(on ? 'Listo: te enviaremos tu resumen los domingos por la tarde.' : 'Listo: ya no recibirás el resumen por correo.'));
  } catch (err) { next(err); }
});

// ---------- Facturas y pagos (servicios, SOAT, impuestos, cuotas…) ----------
app.get('/vencimientos', requireAuth, (req, res) => res.redirect('/facturas'));
app.get('/facturas', requireAuth, async (req, res, next) => {
  try {
    // Pendientes (tope 500) + los 100 pagados más recientes: el historial pagado crece sin límite y no se necesita completo.
    const rows = await db.query(
      '(SELECT * FROM dues WHERE user_id = ? AND is_paid = 0 ORDER BY due_date ASC, id ASC LIMIT 500) UNION ALL (SELECT * FROM dues WHERE user_id = ? AND is_paid = 1 ORDER BY paid_at DESC, id DESC LIMIT 100)',
      [req.session.userId, req.session.userId]);
    const today = duesLib.localToday();
    const view = duesLib.classify(rows, today);
    res.render('facturas', {
      user: res.locals.user, flash: req.query.flash || null, error: req.query.error || null,
      today, categories: duesLib.CATEGORIES, total: rows.length,
      view, projection: duesLib.projectMonths(rows, today, 6), daysBetween: duesLib.daysBetween,
    });
  } catch (err) { next(err); }
});

app.post('/facturas', requireAuth, async (req, res, next) => {
  try {
    const p = duesLib.parseForm(req.body);
    if (!p.ok) return res.redirect('/facturas?error=' + encodeURIComponent(p.error));
    const v = p.value;
    await db.query(
      'INSERT INTO dues (user_id, title, category, amount, due_date, recurrence, pay_url, notes, remind_days, notify_email, auto_expense) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [req.session.userId, v.title, v.category, v.amount, v.dueDate, v.recurrence, v.payUrl, v.notes, v.remindDays, v.notifyEmail, v.autoExpense]
    );
    res.redirect('/facturas?flash=' + encodeURIComponent('¡Factura guardada! Te avisaremos antes de la fecha.'));
  } catch (err) { next(err); }
});

// Marcar pagado: si se repite, la fecha avanza al siguiente período; si no, queda como pagado.
// Si la factura tiene valor y "registrar gasto" activo, se crea el gasto en Finanzas.
app.post('/facturas/:id/pagar', requireAuth, async (req, res, next) => {
  try {
    const today = duesLib.localToday();
    // Todo en una transacción y con la fila bloqueada: dos clics/peticiones simultáneas no duplican el gasto.
    const out = await db.transaction(async (q) => {
      const [d] = await q('SELECT * FROM dues WHERE id = ? AND user_id = ? AND is_paid = 0 FOR UPDATE', [Number(req.params.id) || 0, req.session.userId]);
      if (!d) return null;
      let extra = '';
      if (d.auto_expense && Number(d.amount) > 0) {
        await q('INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, ?, ?, ?, ?, ?)', [req.session.userId, 'gasto', d.amount, d.category, d.title, today]);
        extra = ' Se registró también como gasto en Finanzas.';
      }
      if (d.recurrence === 'monthly' || d.recurrence === 'yearly') {
        const unit = d.recurrence === 'monthly' ? 'MONTH' : 'YEAR';
        await q(`UPDATE dues SET due_date = DATE_ADD(due_date, INTERVAL 1 ${unit}), paid_at = ?, reminded_for = NULL WHERE id = ? AND user_id = ?`, [today, d.id, req.session.userId]);
        return '¡Pagado! La próxima fecha ya quedó programada.' + extra;
      }
      await q('UPDATE dues SET is_paid = 1, paid_at = ? WHERE id = ? AND user_id = ?', [today, d.id, req.session.userId]);
      return '¡Marcado como pagado!' + extra;
    });
    res.redirect(out ? '/facturas?flash=' + encodeURIComponent(out) : '/facturas');
  } catch (err) { next(err); }
});

app.post('/facturas/:id/reabrir', requireAuth, async (req, res, next) => {
  try {
    await db.query('UPDATE dues SET is_paid = 0, paid_at = NULL, reminded_for = NULL WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    res.redirect('/facturas');
  } catch (err) { next(err); }
});

app.post('/facturas/:id/delete', requireAuth, async (req, res, next) => {
  try {
    await db.query('DELETE FROM dues WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    res.redirect('/facturas?flash=' + encodeURIComponent('Factura eliminada.'));
  } catch (err) { next(err); }
});

// ---------- Proyectos (vista dedicada, module 'trabajo') ----------
const PROJECT_STATUSES = ['pendiente', 'en_progreso', 'completado'];
app.get('/trabajo', requireAuth, async (req, res, next) => {
  try {
    const items = await db.query(
      "SELECT * FROM module_items WHERE user_id = ? AND module = 'trabajo' ORDER BY item_date IS NULL, item_date ASC, id DESC LIMIT 300",
      [req.session.userId]
    );
    const [cnt] = await db.query("SELECT COUNT(*) total, COALESCE(SUM(status = 'completado'), 0) done FROM module_items WHERE user_id = ? AND module = 'trabajo'", [req.session.userId]);
    const byStatus = { pendiente: [], en_progreso: [], completado: [] };
    items.forEach((it) => { (byStatus[it.status] || byStatus.pendiente).push(it); });
    const total = Number(cnt.total) || 0;
    const completedPct = total ? Math.round((Number(cnt.done) / total) * 100) : 0;
    res.render('trabajo', {
      user: res.locals.user,
      items,
      byStatus,
      total,
      completedPct,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

app.post('/trabajo', requireAuth, async (req, res) => {
  const { category, itemDate, numberValue, notes, status } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/trabajo');
  await db.query(
    'INSERT INTO module_items (user_id, module, title, category, item_date, number_value, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [req.session.userId, 'trabajo', title, V.text(category, { max: 120, label: 'La categoría' }), V.date(itemDate), V.num(numberValue), PROJECT_STATUSES.includes(status) ? status : 'pendiente', V.text(notes, { max: 500, label: 'Las notas' })]
  );
  res.redirect('/trabajo?flash=' + encodeURIComponent('¡Proyecto creado! Aparece en la columna “Por hacer”.'));
});

app.post('/trabajo/:id/status', requireAuth, async (req, res) => {
  const { status } = req.body;
  if (!PROJECT_STATUSES.includes(status)) return res.redirect('/trabajo');
  await db.query("UPDATE module_items SET status = ? WHERE id = ? AND user_id = ? AND module = 'trabajo'", [status, req.params.id, req.session.userId]);
  res.redirect('/trabajo');
});

// ---------- Hábitos (vista dedicada) ----------
app.get('/habitos', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    const showAll = req.query.todo === '1';
    const [items, dateRows, nameRows] = await Promise.all([
      db.query(
        "SELECT * FROM module_items WHERE user_id = ? AND module = 'habitos' ORDER BY item_date DESC, id DESC" + (showAll ? '' : ' LIMIT 150'),
        [uid]
      ),
      // una fila por día con registros: sirve para rachas (todo el historial) y para los conteos de la semana
      db.query("SELECT item_date d, COUNT(*) n FROM module_items WHERE user_id = ? AND module = 'habitos' AND item_date IS NOT NULL GROUP BY item_date", [uid]),
      db.query("SELECT COALESCE(NULLIF(category, ''), title) name, COUNT(*) count, MAX(item_date) lastDate, MAX(id) maxId FROM module_items WHERE user_id = ? AND module = 'habitos' GROUP BY name", [uid]),
    ]);
    const totalItems = nameRows.reduce((t, r) => t + Number(r.count), 0);
    const hiddenItems = Math.max(totalItems - items.length, 0);
    const habitDays = new Set(dateRows.map((r) => r.d));
    const weekMap = {};
    dateRows.forEach((r) => { weekMap[r.d] = Number(r.n); });

    const todayK = dates.localToday();
    let currentStreak = 0;
    for (let i = 0; i < 365; i++) {
      if (habitDays.has(dates.addDays(todayK, -i))) currentStreak++;
      else break;
    }

    let bestStreak = 0;
    const sortedDates = [...habitDays].sort();
    let run = 0;
    let prev = null;
    sortedDates.forEach((d) => {
      if (prev) {
        const diffDays = dates.daysBetween(prev, d);
        run = diffDays === 1 ? run + 1 : 1;
      } else {
        run = 1;
      }
      bestStreak = Math.max(bestStreak, run);
      prev = d;
    });

    const weekdayNames7 = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const last7 = dates.lastDays(7, todayK).map((key) => ({ key, label: weekdayNames7[dates.weekdayIdx(key)] }));
    const weekCounts = last7.map((d) => weekMap[d.key] || 0);
    const weekCompletionPct = Math.round((last7.filter((d) => habitDays.has(d.key)).length / 7) * 100);

    const prevWeek = dates.lastDays(14, todayK).slice(0, 7);
    const prevWeekCompletionPct = Math.round((prevWeek.filter((k) => habitDays.has(k)).length / 7) * 100);

    const calendarDays = dates.lastDays(35, todayK).map((key) => ({ key, day: Number(key.slice(8)), filled: habitDays.has(key) }));

    // empates: primero el de registro más reciente (igual que al recorrer la lista por fecha descendente)
    const habitList = nameRows.map((r) => ({ name: r.name, count: Number(r.count), lastDate: r.lastDate, maxId: r.maxId }))
      .sort((a, b) => b.count - a.count || String(b.lastDate || '').localeCompare(String(a.lastDate || '')) || b.maxId - a.maxId);

    res.render('habitos', {
      user: res.locals.user,
      items,
      currentStreak,
      bestStreak,
      weekdayNames7,
      weekCounts,
      weekCompletionPct,
      prevWeekCompletionPct,
      calendarDays,
      habitList,
      hiddenItems,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

// ---------- Alimentación ----------
const MEAL_TYPES = ['desayuno', 'almuerzo', 'cena', 'merienda'];

app.get('/nutricion', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    const weekStart = dates.mondayOf(dates.localToday());
    const [recipes, planItems, shoppingLists, recentLogs, mealTypeRows] = await Promise.all([
      db.query('SELECT * FROM recipes WHERE user_id = ? ORDER BY created_at DESC LIMIT 200', [uid]),
      db.query('SELECT * FROM meal_plan_items WHERE user_id = ? AND week_start = ?', [uid, weekStart]),
      db.query('SELECT * FROM shopping_lists WHERE user_id = ? ORDER BY created_at DESC LIMIT 30', [uid]),
      db.query('SELECT * FROM meal_logs WHERE user_id = ? ORDER BY log_date DESC, id DESC LIMIT 8', [uid]),
      db.query('SELECT meal_type, COUNT(*) AS c, COALESCE(SUM(CASE WHEN log_date = CURDATE() THEN kcal END), 0) AS kcal_today FROM meal_logs WHERE user_id = ? GROUP BY meal_type', [uid]),
    ]);
    const mealTypeCounts = MEAL_TYPES.map((mt) => {
      const row = mealTypeRows.find((r) => r.meal_type === mt);
      return row ? row.c : 0;
    });
    const listIds = shoppingLists.map((l) => l.id);
    let itemsByList = {};
    if (listIds.length) {
      const items = await db.query(
        `SELECT * FROM shopping_list_items WHERE shopping_list_id IN (${listIds.map(() => '?').join(',')}) ORDER BY is_checked ASC, id ASC`,
        listIds
      );
      items.forEach((it) => { (itemsByList[it.shopping_list_id] = itemsByList[it.shopping_list_id] || []).push(it); });
    }
    const planByCell = {};
    planItems.forEach((p) => { planByCell[`${p.day_of_week}_${p.meal_type}`] = p; });

    res.render('nutricion', {
      user: res.locals.user,
      recipes,
      weekStart,
      planByCell,
      mealTypes: MEAL_TYPES,
      shoppingLists,
      itemsByList,
      recentLogs,
      mealTypeCounts,
      kcalToday: (mealTypeRows || []).reduce((a, r) => a + Number(r.kcal_today || 0), 0),
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

app.post('/nutricion/recetas', requireAuth, async (req, res) => {
  const { title, category, imageUrl, prepMinutes, servings, instructions } = req.body;
  if (!title || !title.trim()) return res.redirect('/nutricion');
  await db.query(
    'INSERT INTO recipes (user_id, title, category, image_url, prep_minutes, servings, instructions) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.session.userId, title.trim(), (category || '').trim() || null, (imageUrl || '').trim() || null, prepMinutes || null, servings || null, (instructions || '').trim() || null]
  );
  res.redirect('/nutricion?flash=' + encodeURIComponent('¡Receta guardada! Ya puedes agregarla a tu plan semanal.'));
});

app.post('/nutricion/recetas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM recipes WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/nutricion');
});

app.get('/nutricion/recetas/:id', requireAuth, async (req, res, next) => {
  try {
    const [recipe] = await db.query('SELECT * FROM recipes WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (!recipe) return next();
    const ingredients = await db.query(
      'SELECT ri.id, ri.quantity, i.name FROM recipe_ingredients ri JOIN ingredients i ON i.id = ri.ingredient_id WHERE ri.recipe_id = ? ORDER BY ri.id',
      [recipe.id]
    );
    res.render('receta', { user: res.locals.user, recipe, ingredients, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/nutricion/recetas/:id/ingredientes', requireAuth, async (req, res, next) => {
  try {
    const { name, quantity } = req.body;
    if (!name || !name.trim()) return res.redirect('/nutricion/recetas/' + req.params.id);
    const [recipe] = await db.query('SELECT id FROM recipes WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (!recipe) return next();
    await db.query('INSERT INTO ingredients (user_id, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)', [req.session.userId, name.trim()]);
    const [ingredient] = await db.query('SELECT id FROM ingredients WHERE user_id = ? AND name = ?', [req.session.userId, name.trim()]);
    await db.query('INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity) VALUES (?, ?, ?)', [recipe.id, ingredient.id, (quantity || '').trim() || null]);
    res.redirect('/nutricion/recetas/' + req.params.id);
  } catch (err) { next(err); }
});

app.post('/nutricion/ingredientes/:id/delete', requireAuth, async (req, res) => {
  const [row] = await db.query(
    'SELECT ri.id AS ri_id, r.id AS recipe_id FROM recipe_ingredients ri JOIN recipes r ON r.id = ri.recipe_id WHERE ri.id = ? AND r.user_id = ?',
    [req.params.id, req.session.userId]
  );
  if (!row) return res.redirect('/nutricion');
  await db.query('DELETE FROM recipe_ingredients WHERE id = ?', [row.ri_id]);
  res.redirect('/nutricion/recetas/' + row.recipe_id);
});

app.post('/nutricion/plan', requireAuth, async (req, res) => {
  const { dayOfWeek, mealType } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'La comida' });
  const rid = V.int(req.body.recipeId, { min: 1, label: 'La receta' });
  const recipeId = rid ? ((await db.query('SELECT id FROM recipes WHERE id = ? AND user_id = ?', [rid, req.session.userId]))[0] || {}).id || null : null;
  if (!MEAL_TYPES.includes(mealType)) return res.redirect('/nutricion');
  const weekStart = dates.mondayOf(dates.localToday());
  const day = Number(dayOfWeek);
  if (!Number.isInteger(day) || day < 0 || day > 6) return res.redirect('/nutricion');
  await db.query('DELETE FROM meal_plan_items WHERE user_id = ? AND week_start = ? AND day_of_week = ? AND meal_type = ?', [req.session.userId, weekStart, day, mealType]);
  if (recipeId || title) {
    await db.query(
      'INSERT INTO meal_plan_items (user_id, week_start, day_of_week, meal_type, recipe_id, title) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.userId, weekStart, day, mealType, recipeId, title]
    );
  }
  res.redirect('/nutricion');
});

app.post('/nutricion/compras', requireAuth, async (req, res) => {
  const { title } = req.body;
  if (!title || !title.trim()) return res.redirect('/nutricion');
  await db.query('INSERT INTO shopping_lists (user_id, title) VALUES (?, ?)', [req.session.userId, title.trim()]);
  res.redirect('/nutricion');
});

app.post('/nutricion/compras/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM shopping_lists WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/nutricion');
});

app.post('/nutricion/compras/:id/items', requireAuth, async (req, res, next) => {
  try {
    const { name, quantity } = req.body;
    if (!name || !name.trim()) return res.redirect('/nutricion');
    const [list] = await db.query('SELECT id FROM shopping_lists WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (!list) return next();
    await db.query('INSERT INTO shopping_list_items (shopping_list_id, name, quantity) VALUES (?, ?, ?)', [list.id, name.trim(), (quantity || '').trim() || null]);
    res.redirect('/nutricion');
  } catch (err) { next(err); }
});

app.post('/nutricion/items/:id/toggle', requireAuth, async (req, res) => {
  const [row] = await db.query(
    'SELECT sli.id FROM shopping_list_items sli JOIN shopping_lists sl ON sl.id = sli.shopping_list_id WHERE sli.id = ? AND sl.user_id = ?',
    [req.params.id, req.session.userId]
  );
  if (row) await db.query('UPDATE shopping_list_items SET is_checked = NOT is_checked WHERE id = ?', [row.id]);
  res.redirect('/nutricion');
});

app.post('/nutricion/items/:id/delete', requireAuth, async (req, res) => {
  const [row] = await db.query(
    'SELECT sli.id FROM shopping_list_items sli JOIN shopping_lists sl ON sl.id = sli.shopping_list_id WHERE sli.id = ? AND sl.user_id = ?',
    [req.params.id, req.session.userId]
  );
  if (row) await db.query('DELETE FROM shopping_list_items WHERE id = ?', [row.id]);
  res.redirect('/nutricion');
});

// Vista previa en vivo de calorías mientras el usuario escribe (cálculo local, sin servicios externos).
app.get('/api/estimar', requireAuth, (req, res) => {
  const q = String(req.query.q || '').slice(0, 200);
  if (req.query.tipo === 'actividad') {
    const b = health.estimateBurn(q, req.query.min, res.locals.user && res.locals.user.weight_kg);
    return res.json({ kcal: b.kcal, known: b.known, defaultWeight: !!b.defaultWeight });
  }
  const m = health.estimateMeal(q);
  res.json({ kcal: m.kcal, items: m.items.map((i) => i.name) });
});

app.post('/nutricion/registro', requireAuth, async (req, res) => {
  const { logDate, mealType } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'La comida' });
  if (!MEAL_TYPES.includes(mealType) || !title) return res.redirect('/nutricion');
  // Calorías: las que escribe el usuario o, si las deja vacías, la estimación automática del texto.
  const manual = parseInt(req.body.kcal, 10);
  const kcal = manual > 0 && manual < 10000 ? manual : health.estimateMeal(title).kcal;
  await db.query('INSERT INTO meal_logs (user_id, log_date, meal_type, title, kcal) VALUES (?, ?, ?, ?, ?)', [req.session.userId, V.date(logDate, { def: dates.localToday(), label: 'La fecha' }), mealType, title, kcal]);
  res.redirect('/nutricion');
});

app.post('/nutricion/registro/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM meal_logs WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/nutricion');
});

// ---------- Aprendizaje ----------
app.get('/estudios', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    const [courses, sessions, notes, materials, goals, weekRows] = await Promise.all([
      db.query('SELECT * FROM courses WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [uid]),
      // 8 sesiones recientes + total de minutos (subconsulta); la semana sale agrupada por día: no se traen todas las sesiones
      db.query('SELECT s.*, (SELECT COALESCE(SUM(minutes), 0) FROM study_sessions WHERE user_id = ?) AS total_minutes FROM study_sessions s WHERE s.user_id = ? ORDER BY s.session_date DESC, s.id DESC LIMIT 8', [uid, uid]),
      db.query('SELECT * FROM learning_notes WHERE user_id = ? ORDER BY created_at DESC LIMIT 10', [uid]),
      db.query('SELECT * FROM learning_materials WHERE user_id = ? ORDER BY created_at DESC LIMIT 10', [uid]),
      db.query('SELECT * FROM learning_goals WHERE user_id = ? ORDER BY (due_date IS NULL), due_date ASC, id DESC LIMIT 100', [uid]),
      db.query('SELECT session_date AS d, SUM(minutes) AS m FROM study_sessions WHERE user_id = ? AND session_date >= ? GROUP BY session_date', [uid, dates.mondayOf(dates.localToday())]),
    ]);
    const courseIds = courses.map((c) => c.id);
    let lessonsByCourse = {};
    if (courseIds.length) {
      const lessons = await db.query(
        `SELECT * FROM lessons WHERE course_id IN (${courseIds.map(() => '?').join(',')}) ORDER BY order_index ASC, id ASC`,
        courseIds
      );
      lessons.forEach((l) => { (lessonsByCourse[l.course_id] = lessonsByCourse[l.course_id] || []).push(l); });
    }
    const totalMinutes = sessions.length ? Number(sessions[0].total_minutes) : 0;
    const minutesByWeekday = [0, 0, 0, 0, 0, 0, 0];
    weekRows.forEach((r) => { minutesByWeekday[dates.weekdayIdx(String(r.d).slice(0, 10))] += Number(r.m); });
    const minutesThisWeek = minutesByWeekday.reduce((a, b) => a + b, 0);
    const weekdayNames7 = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

    res.render('estudios', {
      user: res.locals.user,
      courses,
      lessonsByCourse,
      sessions,
      notes,
      materials,
      goals,
      totalMinutes,
      minutesThisWeek,
      weekdayNames7,
      minutesByWeekday,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

// Un curso solo se puede vincular si es del usuario (evita errores de llave foránea y vincular cursos ajenos).
async function ownedCourse(userId, id) {
  const n = V.int(id, { min: 1, label: 'El curso' });
  if (!n) return null;
  const [c] = await db.query('SELECT id FROM courses WHERE id = ? AND user_id = ?', [n, userId]);
  return c ? c.id : null;
}
app.post('/estudios/cursos', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/estudios');
  await db.query('INSERT INTO courses (user_id, title, category) VALUES (?, ?, ?)', [req.session.userId, title, V.text(req.body.category, { max: 80, label: 'La categoría' })]);
  res.redirect('/estudios?flash=' + encodeURIComponent('¡Curso creado! Agrega lecciones para ir marcando tu avance.'));
});

app.post('/estudios/cursos/:id/progreso', requireAuth, async (req, res) => {
  const pct = Math.min(100, Math.max(0, parseInt(req.body.progressPct, 10) || 0));
  await db.query('UPDATE courses SET progress_pct = ? WHERE id = ? AND user_id = ?', [pct, req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/cursos/:id/estado', requireAuth, async (req, res) => {
  const { status } = req.body;
  if (!['activo', 'pausado', 'completado'].includes(status)) return res.redirect('/estudios');
  await db.query('UPDATE courses SET status = ? WHERE id = ? AND user_id = ?', [status, req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/cursos/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM courses WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/cursos/:id/lecciones', requireAuth, async (req, res, next) => {
  try {
    const [course] = await db.query('SELECT id FROM courses WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (!course) return next();
    const { title } = req.body;
    if (!title || !title.trim()) return res.redirect('/estudios');
    await db.query('INSERT INTO lessons (course_id, title) VALUES (?, ?)', [course.id, title.trim()]);
    res.redirect('/estudios');
  } catch (err) { next(err); }
});

app.post('/estudios/lecciones/:id/toggle', requireAuth, async (req, res) => {
  const [row] = await db.query(
    'SELECT l.id FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = ? AND c.user_id = ?',
    [req.params.id, req.session.userId]
  );
  if (row) {
    await db.query('UPDATE lessons SET is_done = NOT is_done WHERE id = ?', [row.id]);
    // El avance del curso sigue a sus lecciones (se puede ajustar a mano después).
    await db.query(
      'UPDATE courses c SET c.progress_pct = (SELECT ROUND(100 * SUM(l.is_done) / COUNT(*)) FROM lessons l WHERE l.course_id = c.id) WHERE c.id = (SELECT course_id FROM lessons WHERE id = ?) AND c.user_id = ?',
      [row.id, req.session.userId]
    );
  }
  res.redirect('/estudios');
});

app.post('/estudios/sesiones', requireAuth, async (req, res) => {
  const { courseId, sessionDate, minutes, notes } = req.body;
  const mins = V.int(minutes, { min: 0, max: 1440, label: 'Los minutos' });
  if (!mins) return res.redirect('/estudios');
  await db.query(
    'INSERT INTO study_sessions (user_id, course_id, session_date, minutes, notes) VALUES (?, ?, ?, ?, ?)',
    [req.session.userId, await ownedCourse(req.session.userId, courseId), V.date(sessionDate, { def: dates.localToday(), label: 'La fecha' }), mins, V.text(notes, { max: 500, label: 'Las notas' })]
  );
  res.redirect('/estudios?flash=' + encodeURIComponent('¡Sesión registrada! Sigue así.'));
});

app.post('/estudios/sesiones/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM study_sessions WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/notas', requireAuth, async (req, res) => {
  const { body, courseId } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/estudios');
  await db.query('INSERT INTO learning_notes (user_id, course_id, title, body) VALUES (?, ?, ?, ?)', [req.session.userId, await ownedCourse(req.session.userId, courseId), title, V.text(body, { max: 20000, label: 'El contenido' })]);
  res.redirect('/estudios');
});

app.post('/estudios/notas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM learning_notes WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/materiales', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/estudios');
  const url = V.text(req.body.url, { max: 500, label: 'El enlace' });
  // el enlace se muestra como <a href>: solo http(s) (un "javascript:" sería un XSS al hacer clic)
  if (url && !/^https?:\/\//i.test(url)) throw new V.InputError('El enlace debe empezar por http:// o https://');
  await db.query('INSERT INTO learning_materials (user_id, course_id, title, url, type) VALUES (?, ?, ?, ?, ?)', [req.session.userId, await ownedCourse(req.session.userId, req.body.courseId), title, url, V.text(req.body.type, { max: 40, label: 'El tipo' })]);
  res.redirect('/estudios');
});

app.post('/estudios/materiales/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM learning_materials WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/objetivos', requireAuth, async (req, res) => {
  const { description, courseId, startDate, dueDate } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/estudios');
  await db.query(
    'INSERT INTO learning_goals (user_id, course_id, title, description, start_date, due_date) VALUES (?, ?, ?, ?, ?, ?)',
    [req.session.userId, await ownedCourse(req.session.userId, courseId), title, V.text(description, { max: 1000, label: 'La descripción' }), V.date(startDate, { label: 'La fecha de inicio' }), V.date(dueDate, { label: 'La fecha límite' })]
  );
  res.redirect('/estudios?flash=' + encodeURIComponent('¡Objetivo creado! Actualiza su progreso cuando avances.'));
});

app.post('/estudios/objetivos/:id/progreso', requireAuth, async (req, res) => {
  const pct = Math.min(100, Math.max(0, parseInt(req.body.progressPct, 10) || 0));
  await db.query('UPDATE learning_goals SET progress_pct = ? WHERE id = ? AND user_id = ?', [pct, req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/objetivos/:id/estado', requireAuth, async (req, res) => {
  const { status } = req.body;
  if (!['activo', 'pausado', 'completado'].includes(status)) return res.redirect('/estudios');
  await db.query('UPDATE learning_goals SET status = ? WHERE id = ? AND user_id = ?', [status, req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/objetivos/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM learning_goals WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

require('./lib/profile').mount(app, { requireAuth, db });

// ---------- Documentos ----------
const DOCS_UPLOAD_ROOT = path.join(__dirname, 'uploads', 'documents');
const DOCS_ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const DOCS_MAX_SIZE = 15 * 1024 * 1024; // 15 MB

const docsUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(DOCS_UPLOAD_ROOT, String(req.session.userId));
      fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).slice(0, 10);
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: DOCS_MAX_SIZE },
  fileFilter: (req, file, cb) => {
    const ok = DOCS_ALLOWED_MIME.has(file.mimetype);
    if (!ok) req.fileRejected = true; // antes se descartaba en silencio y el documento quedaba "guardado" sin archivo
    cb(null, ok);
  },
});

// Cuota de almacenamiento por usuario (el límite por archivo solo no evita llenar el disco con muchos archivos).
const DOCS_QUOTA = 300 * 1024 * 1024;

// El tipo declarado por el navegador no es de fiar: se comprueba la firma real del archivo.
const SIGNATURES = {
  'application/pdf': [Buffer.from('%PDF')],
  'image/png': [Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  'image/jpeg': [Buffer.from([0xff, 0xd8, 0xff])],
  'image/webp': [Buffer.from('RIFF')],
  'application/msword': [Buffer.from([0xd0, 0xcf, 0x11, 0xe0])],
  'application/vnd.ms-excel': [Buffer.from([0xd0, 0xcf, 0x11, 0xe0])],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [Buffer.from('PK')],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': [Buffer.from('PK')],
};
async function sniffOk(filePath, mime) {
  const fh = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(1024);
    const { bytesRead } = await fh.read(buf, 0, 1024, 0);
    const head = buf.subarray(0, bytesRead);
    if (mime === 'text/plain' || mime === 'text/csv') return !head.includes(0); // texto: sin bytes nulos
    return (SIGNATURES[mime] || []).some((sig) => head.subarray(0, sig.length).equals(sig));
  } finally { await fh.close(); }
}

app.get('/documentos', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    const folderId = req.query.folder ? Number(req.query.folder) : null;
    const q = (req.query.q || '').trim();
    const folders = await db.query('SELECT * FROM doc_folders WHERE user_id = ? ORDER BY name LIMIT 300', [uid]);
    let documents;
    if (q) {
      documents = await db.query('SELECT * FROM documents WHERE user_id = ? AND title LIKE ? ORDER BY created_at DESC LIMIT 200', [uid, `%${q}%`]);
    } else if (folderId) {
      documents = await db.query('SELECT * FROM documents WHERE user_id = ? AND folder_id = ? ORDER BY created_at DESC LIMIT 200', [uid, folderId]);
    } else {
      documents = await db.query('SELECT * FROM documents WHERE user_id = ? AND folder_id IS NULL ORDER BY created_at DESC LIMIT 200', [uid]);
    }
    const favorites = await db.query('SELECT * FROM documents WHERE user_id = ? AND is_favorite = 1 ORDER BY created_at DESC LIMIT 6', [uid]);
    const recent = await db.query('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC LIMIT 6', [uid]);
    const currentFolder = folderId ? folders.find((f) => f.id === folderId) : null;

    const [totalRow] = await db.query('SELECT COUNT(*) AS c, COALESCE(SUM(file_size), 0) AS bytes FROM documents WHERE user_id = ?', [uid]);
    const categoryRows = await db.query(
      "SELECT COALESCE(category, 'General') AS category, COUNT(*) AS c FROM documents WHERE user_id = ? GROUP BY COALESCE(category, 'General') ORDER BY c DESC LIMIT 6",
      [uid]
    );
    const expiringSoon = await db.query(
      'SELECT COUNT(*) AS c FROM documents WHERE user_id = ? AND expires_at IS NOT NULL AND expires_at >= CURDATE() AND expires_at <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)',
      [uid]
    );

    res.render('documentos', {
      user: res.locals.user,
      folders,
      documents,
      favorites,
      recent,
      currentFolder,
      view: req.query.view === 'list' ? 'list' : 'grid',
      q,
      totalDocs: totalRow.c,
      totalBytes: totalRow.bytes,
      categoryRows,
      expiringSoonCount: expiringSoon[0].c,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

app.post('/documentos/carpetas', requireAuth, async (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) return res.redirect('/documentos');
  await db.query('INSERT INTO doc_folders (user_id, name) VALUES (?, ?)', [req.session.userId, name.trim()]);
  res.redirect('/documentos');
});

app.post('/documentos/carpetas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM doc_folders WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/documentos');
});

app.post('/documentos', requireAuth, async (req, res, next) => {
  try {
    const [used] = await db.query('SELECT COALESCE(SUM(file_size), 0) AS bytes FROM documents WHERE user_id = ?', [req.session.userId]);
    if (Number(used.bytes) >= DOCS_QUOTA) return res.redirect('/documentos?flash=' + encodeURIComponent('Llegaste al límite de almacenamiento (300 MB). Elimina documentos que ya no necesites.'));
  } catch (e) { return next(e); }
  docsUpload.single('file')(req, res, async (err) => {
    if (err instanceof multer.MulterError) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera el límite de 15 MB' : 'No se pudo subir el archivo';
      return res.redirect('/documentos?flash=' + encodeURIComponent(msg));
    }
    const drop = () => (req.file ? fs.promises.unlink(req.file.path).catch(() => {}) : null);
    try {
      if (req.fileRejected) return res.redirect('/documentos?flash=' + encodeURIComponent('Ese tipo de archivo no está permitido. Sube PDF, Word, Excel, texto, CSV o imágenes (PNG, JPG, WebP).'));
      const { category, fileUrl, expiresAt, notes, folderId } = req.body;
      const title = V.text(req.body.title, { max: 255, label: 'El título' });
      if (!title) { await drop(); return res.redirect('/documentos'); }
      if (req.file) {
        const [used] = await db.query('SELECT COALESCE(SUM(file_size), 0) AS bytes FROM documents WHERE user_id = ?', [req.session.userId]);
        if (Number(used.bytes) + req.file.size > DOCS_QUOTA) { await drop(); return res.redirect('/documentos?flash=' + encodeURIComponent('Este archivo supera tu espacio disponible (300 MB en total).')); }
        if (!(await sniffOk(req.file.path, req.file.mimetype))) { await drop(); return res.redirect('/documentos?flash=' + encodeURIComponent('El contenido del archivo no corresponde a su tipo. No se guardó.')); }
      }
      const link = V.text(fileUrl, { max: 500, label: 'El enlace' });
      if (link && !/^https?:\/\//i.test(link)) throw new V.InputError('El enlace debe empezar por http:// o https://');
      // la carpeta debe ser del usuario
      let folder = null;
      const fid = V.int(folderId, { min: 1, label: 'La carpeta' });
      if (fid) { const [f] = await db.query('SELECT id FROM doc_folders WHERE id = ? AND user_id = ?', [fid, req.session.userId]); folder = f ? f.id : null; }
      const filePath = req.file ? path.relative(DOCS_UPLOAD_ROOT, req.file.path) : null;
      await db.query(
        `INSERT INTO documents
          (user_id, folder_id, title, category, file_url, expires_at, notes, file_path, file_original_name, file_mime, file_size)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.session.userId, folder, title, V.text(category, { max: 80, label: 'La categoría' }),
          link, V.date(expiresAt, { label: 'La fecha de vencimiento' }), V.text(notes, { max: 500, label: 'Las notas' }),
          filePath, req.file ? req.file.originalname : null, req.file ? req.file.mimetype : null, req.file ? req.file.size : null,
        ]
      );
      res.redirect('/documentos?flash=' + encodeURIComponent('¡Documento guardado! Lo encuentras abajo, en tu lista.'));
    } catch (error) {
      await drop();
      if (error instanceof V.InputError) return res.redirect('/documentos?flash=' + encodeURIComponent(error.message));
      console.error('[documentos]', error);
      res.redirect('/documentos?flash=' + encodeURIComponent('No pudimos guardar el documento. Revisa que el archivo sea válido e inténtalo de nuevo.'));
    }
  });
});

app.post('/documentos/:id/favorito', requireAuth, async (req, res) => {
  await db.query('UPDATE documents SET is_favorite = NOT is_favorite WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/documentos');
});

app.get('/documentos/:id/descargar', requireAuth, async (req, res, next) => {
  try {
    const [doc] = await db.query('SELECT * FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (!doc || !doc.file_path) return next();
    const absPath = path.join(DOCS_UPLOAD_ROOT, String(req.session.userId), path.basename(doc.file_path));
    if (!(await fs.promises.access(absPath).then(() => true, () => false))) return next();
    res.download(absPath, doc.file_original_name || doc.title);
  } catch (err) { next(err); }
});

app.post('/documentos/:id/delete', requireAuth, async (req, res) => {
  const [doc] = await db.query('SELECT * FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  if (doc) {
    await db.query('DELETE FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (doc.file_path) {
      const absPath = path.join(DOCS_UPLOAD_ROOT, String(req.session.userId), path.basename(doc.file_path));
      await fs.promises.unlink(absPath).catch(() => {});
    }
  }
  res.redirect('/documentos');
});

// ---------- Tareas ----------
app.get('/tareas', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    // Pendientes: todas (siempre son pocas). Completadas: las 100 más recientes; "?todas=1" carga el historial.
    // Los totales salen de un COUNT en SQL, no de contar filas traídas.
    const showAllDone = req.query.todas === '1';
    const ORDER = 'ORDER BY due_date IS NULL, due_date ASC, id DESC';
    const [pending, done, [counts], areaRows] = await Promise.all([
      db.query(`SELECT * FROM tasks WHERE user_id = ? AND is_done = 0 ${ORDER}`, [uid]),
      showAllDone
        ? db.query(`SELECT * FROM tasks WHERE user_id = ? AND is_done = 1 ${ORDER}`, [uid])
        : db.query(`SELECT * FROM (SELECT * FROM tasks WHERE user_id = ? AND is_done = 1 ORDER BY due_date IS NULL ASC, due_date DESC, id DESC LIMIT 100) r ${ORDER}`, [uid]),
      db.query('SELECT COUNT(*) AS total, COALESCE(SUM(is_done), 0) AS done FROM tasks WHERE user_id = ?', [uid]),
      db.query("SELECT DISTINCT COALESCE(NULLIF(area, ''), 'Sin área') AS a FROM tasks WHERE user_id = ?", [uid]),
    ]);
    const tasks = pending.concat(done);
    const known = new Set(tasks.map((t) => t.area || 'Sin área'));
    const extraAreas = areaRows.map((r) => r.a).filter((a) => !known.has(a));
    const taskTotal = Number(counts.total) || 0;
    const doneTotal = Number(counts.done) || 0;
    res.render('tareas', { user: res.locals.user, tasks, taskTotal, doneTotal, hiddenDone: Math.max(doneTotal - done.length, 0), extraAreas, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/tareas', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/tareas');
  await db.query(
    'INSERT INTO tasks (user_id, title, due_date, priority, area) VALUES (?, ?, ?, ?, ?)',
    [req.session.userId, title, V.date(req.body.dueDate, { label: 'La fecha límite' }), V.oneOf(req.body.priority, ['baja', 'media', 'alta'], { def: 'media', label: 'La prioridad' }), V.text(req.body.area, { max: 80, label: 'El área' })]
  );
  res.redirect('/tareas?flash=' + encodeURIComponent('¡Tarea añadida! Ya aparece en tu lista.'));
});

app.post('/tareas/:id/toggle', requireAuth, async (req, res) => {
  await db.query(
    'UPDATE tasks SET is_done = NOT is_done WHERE id = ? AND user_id = ?',
    [req.params.id, req.session.userId]
  );
  res.redirect('/tareas');
});

app.post('/tareas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM tasks WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/tareas');
});

// ---------- Calendario ----------
app.get('/calendario', requireAuth, async (req, res, next) => {
  try {
    const events = await db.query(
      'SELECT * FROM events WHERE user_id = ? ORDER BY event_date ASC, event_time ASC',
      [req.session.userId]
    );
    res.render('calendario', { user: res.locals.user, events, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/calendario', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title || !req.body.eventDate) return res.redirect('/calendario');
  await db.query(
    'INSERT INTO events (user_id, title, event_date, event_time, category) VALUES (?, ?, ?, ?, ?)',
    [req.session.userId, title, V.date(req.body.eventDate, { required: true, label: 'La fecha del evento' }), V.time(req.body.eventTime), V.text(req.body.category, { max: 80, label: 'La categoría' })]
  );
  res.redirect('/calendario?flash=' + encodeURIComponent('¡Evento agendado! Ya está en tu calendario.'));
});

app.post('/calendario/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM events WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/calendario');
});

// ---------- Finanzas ----------
app.get('/finanzas', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    const MONTHS_BACK = 5;
    const months = [];
    for (let i = MONTHS_BACK; i >= 0; i--) months.push(dates.monthKey(-i));
    const month = months[MONTHS_BACK];
    const prevMonth = dates.monthKey(-1);

    // Todo el cálculo (mes, mes anterior, 6 meses, categorías) se hace en SQL con índices:
    // antes se traían TODOS los movimientos del usuario y se sumaban en JavaScript.
    // La lista muestra los más recientes; "?todo=1" carga el historial completo.
    const showAll = req.query.todo === '1';
    const LIST_LIMIT = 120;
    const [monthRows, catRows, [{ n: totalTx }], transactions, budgets, monthSpent] = await Promise.all([
      db.query("SELECT DATE_FORMAT(tx_date, '%Y-%m') AS m, type, SUM(amount) AS s FROM transactions WHERE user_id = ? AND tx_date >= ? GROUP BY m, type", [uid, months[0] + '-01']),
      db.query("SELECT category, SUM(amount) AS s FROM transactions WHERE user_id = ? AND type = 'gasto' GROUP BY category", [uid]),
      db.query('SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?', [uid]),
      db.query(`SELECT * FROM transactions WHERE user_id = ? ORDER BY tx_date DESC, id DESC${showAll ? '' : ' LIMIT ' + LIST_LIMIT}`, [uid]),
      db.query('SELECT * FROM budgets WHERE user_id = ? ORDER BY category', [uid]),
      db.query("SELECT category, SUM(amount) AS s FROM transactions WHERE user_id = ? AND type = 'gasto' AND tx_date >= ? AND tx_date < ? GROUP BY category", [uid, month + '-01', nextMonthStart(month)]),
    ]);
    const sumOf = (m, type) => Number((monthRows.find((r) => r.m === m && r.type === type) || {}).s) || 0;
    const income = sumOf(month, 'ingreso');
    const expense = sumOf(month, 'gasto');
    const prevIncome = sumOf(prevMonth, 'ingreso');
    const prevExpense = sumOf(prevMonth, 'gasto');
    const pctChange = (cur, prev) => (!prev ? null : Math.round(((cur - prev) / prev) * 100));
    const monthlySeries = months.map((m) => {
      const inc = sumOf(m, 'ingreso');
      const exp = sumOf(m, 'gasto');
      const [y, mm] = m.split('-');
      return { label: `${['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'][Number(mm) - 1]} ${y.slice(2)}`, income: inc, expense: exp, balance: inc - exp };
    });

    const catTotals = {};
    catRows.forEach((r) => { catTotals[r.category] = Number(r.s) || 0; });
    const spentByCategory = {};
    monthSpent.forEach((r) => { spentByCategory[r.category] = Number(r.s) || 0; });
    const budgetRows = budgets.map((b) => ({ ...b, spent: spentByCategory[b.category] || 0 }));

    res.render('finanzas', {
      user: res.locals.user,
      transactions,
      catTotals,
      totalTx,
      showAll,
      income,
      expense,
      balance: income - expense,
      incomeChangePct: pctChange(income, prevIncome),
      expenseChangePct: pctChange(expense, prevExpense),
      balanceChangePct: pctChange(income - expense, prevIncome - prevExpense),
      monthlySeries,
      budgetRows,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

app.post('/finanzas/presupuesto', requireAuth, async (req, res) => {
  const category = V.text(req.body.category, { max: 80, label: 'La categoría' });
  const limit = V.num(req.body.monthlyLimit, { min: 0, label: 'El límite mensual' });
  if (!category || !limit || limit <= 0) return res.redirect('/finanzas');
  await db.query(
    'INSERT INTO budgets (user_id, category, monthly_limit) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE monthly_limit = VALUES(monthly_limit)',
    [req.session.userId, category, limit]
  );
  res.redirect('/finanzas?flash=' + encodeURIComponent('¡Presupuesto guardado! Te mostraremos cuánto llevas gastado.'));
});

app.post('/finanzas/presupuesto/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM budgets WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/finanzas');
});

app.post('/finanzas', requireAuth, async (req, res) => {
  const type = req.body.type;
  const amt = V.num(req.body.amount, { min: 0, label: 'El monto' });
  const category = V.text(req.body.category, { max: 80, label: 'La categoría' });
  if (!['ingreso', 'gasto'].includes(type) || !amt || amt <= 0 || !category) return res.redirect('/finanzas');
  await db.query(
    'INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, ?, ?, ?, ?, ?)',
    [req.session.userId, type, amt, category, V.text(req.body.description, { max: 255, label: 'La descripción' }), V.date(req.body.txDate, { def: dates.localToday(), label: 'La fecha' })]
  );
  res.redirect('/finanzas?flash=' + encodeURIComponent('¡Movimiento registrado! Ya puedes verlo en tus movimientos y estadísticas.'));
});

app.post('/finanzas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM transactions WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/finanzas');
});

// ---------- Salud y bienestar ----------
app.get('/salud', requireAuth, async (req, res, next) => {
  try {
    const [logs, appointments] = await Promise.all([
      db.query('SELECT * FROM health_logs WHERE user_id = ? ORDER BY log_date DESC, id DESC LIMIT 14', [req.session.userId]),
      // solo se muestran las próximas citas: las pasadas no se traen
      db.query('SELECT * FROM medical_appointments WHERE user_id = ? AND appt_date >= ? ORDER BY appt_date ASC, appt_time ASC LIMIT 50', [req.session.userId, dates.localToday()]),
    ]);
    const today = dates.localToday();
    const upcomingAppointments = appointments.filter((a) => a.appt_date >= today);
    const latest = logs[0] || null;
    const withSleep = logs.filter((l) => l.sleep_hours !== null);
    const avgSleep = withSleep.length
      ? withSleep.reduce((s, l) => s + Number(l.sleep_hours), 0) / withSleep.length
      : null;
    res.render('salud', {
      user: res.locals.user,
      logs,
      upcomingAppointments,
      latest,
      avgSleep,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

app.post('/salud/registro', requireAuth, async (req, res) => {
  const { logDate, weightKg, sleepHours, mood, notes } = req.body;
  await db.query(
    'INSERT INTO health_logs (user_id, log_date, weight_kg, sleep_hours, mood, notes) VALUES (?, ?, ?, ?, ?, ?)',
    [
      req.session.userId,
      V.date(logDate, { def: dates.localToday(), label: 'La fecha' }),
      V.num(weightKg, { min: 1, digits: 5, label: 'El peso' }),
      V.num(sleepHours, { min: 0, max: 24, digits: 4, label: 'Las horas de sueño' }),
      V.oneOf(mood, ['mal', 'regular', 'bien', 'excelente'], { label: 'El ánimo' }),
      V.text(notes, { max: 500, label: 'Las notas' }),
    ]
  );
  res.redirect('/salud?flash=' + encodeURIComponent('¡Registro guardado! Verás tu evolución en las gráficas.'));
});

app.post('/salud/registro/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM health_logs WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/salud');
});

app.post('/salud/citas', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title || !req.body.apptDate) return res.redirect('/salud');
  await db.query(
    'INSERT INTO medical_appointments (user_id, title, specialty, appt_date, appt_time, notes) VALUES (?, ?, ?, ?, ?, ?)',
    [req.session.userId, title, V.text(req.body.specialty, { max: 120, label: 'La especialidad' }), V.date(req.body.apptDate, { required: true, label: 'La fecha de la cita' }), V.time(req.body.apptTime), V.text(req.body.notes, { max: 500, label: 'Las notas' })]
  );
  res.redirect('/salud?flash=' + encodeURIComponent('¡Cita agendada! La verás en “Próximas”.'));
});

app.post('/salud/citas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM medical_appointments WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/salud');
});

const MODULES = {
  fitness: { title: 'Fitness', titleExample: 'Salir a correr 30 minutos', subtitle: 'Tus entrenamientos y actividad física', icon: '<path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>', titleLabel: 'Actividad', categoryLabel: 'Tipo', categoryPlaceholder: 'Cardio, Fuerza, Yoga...', dateLabel: 'Fecha', numberLabel: 'Duración (min)', numberStep: '1' },
  habitos: { title: 'Agua y hábitos', titleExample: 'Tomar agua', subtitle: 'Hidratación y hábitos diarios', icon: '<path d="M12 3c3 4 6 7.2 6 10.5A6 6 0 016 13.5C6 10.2 9 7 12 3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>', titleLabel: 'Hábito', categoryLabel: 'Categoría', categoryPlaceholder: 'Agua, Meditar, Leer...', dateLabel: 'Fecha', numberLabel: 'Cantidad (ml / veces)', numberStep: '1' },
  trabajo: { title: 'Trabajo', titleExample: 'Enviar la propuesta al cliente', subtitle: 'Proyectos y pendientes laborales', icon: '<rect x="3" y="7" width="18" height="12" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2" stroke="currentColor" stroke-width="1.6"/>', titleLabel: 'Título', categoryLabel: 'Proyecto / Cliente', categoryPlaceholder: 'Proyecto X...', dateLabel: 'Fecha límite', numberLabel: 'Horas estimadas', numberStep: '0.5' },
  hogar: { title: 'Familia y hogar', titleExample: 'Limpiar la cocina', subtitle: 'Tareas y pendientes del hogar', icon: '<path d="M4 10l8-6 8 6v8a2 2 0 01-2 2H6a2 2 0 01-2-2v-8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 20v-6h6v6" stroke="currentColor" stroke-width="1.6"/>', titleLabel: 'Tarea', categoryLabel: 'Área', categoryPlaceholder: 'Limpieza, Mantenimiento...', dateLabel: 'Fecha', numberLabel: 'Costo estimado', numberStep: '0.01' },
  viajes: { title: 'Viajes', subtitle: 'Viajes planeados y presupuesto', icon: '<path d="M3 13l6-1.5L14 4l2 1-3.5 7.5L19 11l2 2-6 2-2 5-2-1 1-4.5-5 1.5-2-2z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>', titleLabel: 'Destino', categoryLabel: 'Tipo', categoryPlaceholder: 'Vacaciones, Trabajo...', dateLabel: 'Fecha de salida', numberLabel: 'Presupuesto', numberStep: '0.01' },
  objetivos: { title: 'Objetivos', subtitle: 'Metas personales y su progreso', icon: '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="4.5" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>', titleLabel: 'Meta', categoryLabel: 'Área', categoryPlaceholder: 'Personal, Profesional...', dateLabel: 'Fecha objetivo', numberLabel: 'Progreso (%)', numberStep: '1' },
};

function baseUrl(req) {
  return `${req.protocol}://${req.get('host')}`;
}

app.get('/tienda', requireAuth, async (req, res, next) => {
  try {
    const products = await db.query(
      `SELECT p.*, (purch.id IS NOT NULL) AS owned
       FROM products p
       LEFT JOIN purchases purch ON purch.product_id = p.id AND purch.user_id = ?
       WHERE p.status = 'activo'
       ORDER BY p.created_at DESC`,
      [req.session.userId]
    );
    addPackInfo(products);
    res.render('tienda', { user: res.locals.user, products, flash: req.query.flash || null, error: req.query.error || null });
  } catch (err) { next(err); }
});

app.get('/tienda/:id', requireAuth, async (req, res, next) => {
  try {
    const [product] = await db.query(
      `SELECT p.*, (purch.id IS NOT NULL) AS owned
       FROM products p
       LEFT JOIN purchases purch ON purch.product_id = p.id AND purch.user_id = ?
       WHERE p.id = ? AND p.status = 'activo'`,
      [req.session.userId, req.params.id]
    );
    if (!product) return next();
    const ss = await settings.getAllSettings();
    const pkLib = require('./lib/packs');
    const pack = product.pack_key ? pkLib.get(product.pack_key) : null;
    let preview = [], goal = null;
    if (pack) {
      const q = pkLib.resolveParams(pack, {});
      goal = pack.goal ? pack.goal(q) : null;
      [1, 2, 3, 7].filter((n) => n <= pack.days).forEach((n) => { const d = pack.day(n, q); preview.push({ n, title: d.title, amount: d.amount || 0, rest: !!d.rest }); });
    }
    res.render('tienda-producto', {
      preview, goal, money: pkLib.money,
      user: res.locals.user,
      product,
      pack,
      mpEnabled: !!ss.mercadopago_access_token,
      ppEnabled: !!(ss.paypal_client_id && ss.paypal_secret) && payments.paypalSupports(product.currency),
      error: req.query.error || null,
    });
  } catch (err) { next(err); }
});

app.post('/tienda/:id/comprar', requireAuth, async (req, res, next) => {
  try {
    const [product] = await db.query("SELECT * FROM products WHERE id = ? AND status = 'activo'", [req.params.id]);
    if (!product) return next();

    if (product.is_free || Number(product.price_cents) === 0) {
      await store.grantPurchase(req.session.userId, product, null);
      return res.redirect((product.pack_key ? '/planes' : '/mis-compras') + '?flash=' + encodeURIComponent(product.pack_key ? '¡Listo! Tu plan ya está activo: aquí ves qué te toca hoy.' : '¡Listo! Ya está activo.'));
    }

    const provider = req.body.provider;
    const back = (msg) => res.redirect(`/tienda/${product.id}?error=` + encodeURIComponent(msg));
    if (provider !== 'mercadopago' && provider !== 'paypal') return back('Método de pago no válido');
    // Ya lo tiene: no se cobra dos veces.
    const [owned] = await db.query('SELECT id FROM purchases WHERE user_id = ? AND product_id = ?', [req.session.userId, product.id]);
    if (owned) return res.redirect('/mis-compras?flash=' + encodeURIComponent('Ya tienes este producto.'));
    if (provider === 'paypal' && !payments.paypalSupports(product.currency)) return back('PayPal no admite pagos en ' + product.currency + '. Paga con Mercado Pago.');
    const ss = await settings.getAllSettings();
    if (provider === 'mercadopago' && !ss.mercadopago_access_token) return back('Mercado Pago no está configurado todavía');
    if (provider === 'paypal' && !(ss.paypal_client_id && ss.paypal_secret)) return back('PayPal no está configurado todavía');
    // Evita llenar la tabla de órdenes pendientes (reintentos o abuso).
    const [pend] = await db.query("SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'pendiente' AND created_at > DATE_SUB(NOW(), INTERVAL 1 HOUR)", [req.session.userId]);
    if (Number(pend.n) >= 10) return back('Tienes varios pagos en curso. Espera unos minutos e inténtalo de nuevo.');
    const amount = product.price_cents / 100;
    const orderResult = await db.query(
      'INSERT INTO orders (user_id, product_id, provider, amount_cents, currency, status) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.userId, product.id, provider, product.price_cents, product.currency, 'pendiente']
    );
    const orderId = orderResult.insertId;
    const base = baseUrl(req);

    if (provider === 'mercadopago') {
      const pref = await payments.createMercadoPagoPreference({
        accessToken: ss.mercadopago_access_token,
        title: product.title,
        amount,
        currency: product.currency,
        externalReference: String(orderId),
        successUrl: `${base}/checkout/retorno/mercadopago`,
        failureUrl: `${base}/tienda/${product.id}?error=` + encodeURIComponent('El pago no se completó'),
        pendingUrl: `${base}/checkout/retorno/mercadopago`,
        notificationUrl: `${base}/webhooks/mercadopago`,
      });
      return res.redirect(pref.init_point || pref.sandbox_init_point);
    }

    if (provider === 'paypal') {
      const ppOrder = await payments.createPaypalOrder({
        clientId: ss.paypal_client_id,
        secret: ss.paypal_secret,
        mode: ss.paypal_mode || 'sandbox',
        amount,
        currency: product.currency,
        externalReference: String(orderId),
        returnUrl: `${base}/checkout/retorno/paypal?order=${orderId}`,
        cancelUrl: `${base}/tienda/${product.id}?error=` + encodeURIComponent('El pago fue cancelado'),
      });
      await db.query('UPDATE orders SET provider_ref = ? WHERE id = ?', [ppOrder.id, orderId]);
      const approveLink = (ppOrder.links || []).find((l) => l.rel === 'approve');
      return res.redirect(approveLink ? approveLink.href : `/tienda/${product.id}?error=` + encodeURIComponent('No se pudo iniciar el pago con PayPal'));
    }

    return back('Método de pago no válido');
  } catch (err) {
    console.error('Error iniciando compra:', err.message);
    return res.redirect(`/tienda/${req.params.id}?error=` + encodeURIComponent('No se pudo iniciar el pago. Intenta de nuevo.'));
  }
});

const checkoutOk = (res, product) => res.redirect((product && product.pack_key ? '/planes' : '/mis-compras') + '?flash=' + encodeURIComponent(product && product.pack_key ? '¡Pago confirmado! Tu plan ya está activo: aquí ves qué te toca hoy.' : '¡Pago confirmado! Ya está activo.'));

app.get('/checkout/retorno/mercadopago', requireAuth, async (req, res, next) => {
  try {
    const { payment_id, external_reference, status } = req.query;
    const orderId = Number(external_reference);
    const [order] = await db.query('SELECT * FROM orders WHERE id = ? AND user_id = ? AND provider = ?', [orderId, req.session.userId, 'mercadopago']);
    if (!order) return res.redirect('/tienda?error=' + encodeURIComponent('Orden no encontrada'));
    const ss = await settings.getAllSettings();
    if (order.status === 'pagado') {
      // Ya cobrada: si por un fallo anterior no se entregó, se entrega ahora (idempotente).
      const r = await orders.settleOrder(orderId, null);
      return r.ok ? checkoutOk(res, r.product) : res.redirect('/tienda?error=' + encodeURIComponent(r.error));
    }
    if (payment_id && ss.mercadopago_access_token) {
      const payment = await payments.getMercadoPagoPayment({ accessToken: ss.mercadopago_access_token, paymentId: payment_id });
      // El pago debe ser de ESTA orden (referencia, moneda y monto), no cualquier pago aprobado.
      const bad = orders.checkMercadoPagoPayment(payment, order);
      if (!bad) {
        const r = await orders.settleOrder(orderId, payment_id);
        return r.ok ? checkoutOk(res, r.product) : res.redirect('/tienda?error=' + encodeURIComponent(r.error));
      }
      if (payment.status === 'approved') return res.redirect('/tienda?error=' + encodeURIComponent(bad));
    }
    return res.redirect('/tienda?error=' + encodeURIComponent(`El pago quedó en estado: ${String(status || 'pendiente').slice(0, 30)}`));
  } catch (err) { next(err); }
});

app.get('/checkout/retorno/paypal', requireAuth, async (req, res, next) => {
  try {
    const orderId = Number(req.query.order);
    const [order] = await db.query('SELECT * FROM orders WHERE id = ? AND user_id = ? AND provider = ?', [orderId, req.session.userId, 'paypal']);
    if (!order) return res.redirect('/tienda?error=' + encodeURIComponent('Orden no encontrada'));
    if (order.status === 'pagado') {
      const r = await orders.settleOrder(orderId, null);
      return r.ok ? checkoutOk(res, r.product) : res.redirect('/tienda?error=' + encodeURIComponent(r.error));
    }
    if (!order.provider_ref) return res.redirect('/tienda?error=' + encodeURIComponent('El pago no se completó'));

    const ss = await settings.getAllSettings();
    const capture = await payments.capturePaypalOrder({
      clientId: ss.paypal_client_id,
      secret: ss.paypal_secret,
      mode: ss.paypal_mode || 'sandbox',
      orderId: order.provider_ref,
    });
    const bad = orders.checkPaypalCapture(capture, order);
    if (bad) return res.redirect('/tienda?error=' + encodeURIComponent(bad));
    const r = await orders.settleOrder(orderId, order.provider_ref);
    return r.ok ? checkoutOk(res, r.product) : res.redirect('/tienda?error=' + encodeURIComponent(r.error));
  } catch (err) { next(err); }
});

app.post('/webhooks/mercadopago', async (req, res) => {
  try {
    const paymentId = req.query['data.id'] || (req.body && req.body.data && req.body.data.id);
    if (!paymentId || !/^\d{1,20}$/.test(String(paymentId))) return res.sendStatus(200);
    const accessToken = await settings.getSetting('mercadopago_access_token');
    if (!accessToken) return res.sendStatus(200);
    const payment = await payments.getMercadoPagoPayment({ accessToken, paymentId });
    const orderId = Number(payment.external_reference);
    if (payment.status === 'approved' && orderId) {
      const [order] = await db.query("SELECT * FROM orders WHERE id = ? AND provider = 'mercadopago'", [orderId]);
      if (order && !orders.checkMercadoPagoPayment(payment, order)) {
        const r = await orders.settleOrder(orderId, paymentId);
        if (!r.ok) console.error('Webhook MP: orden', orderId, r.error);
      }
    }
    res.sendStatus(200);
  } catch (err) {
    // 500 (no 200): Mercado Pago reintenta el aviso más tarde; con 200 se perdería la compra.
    console.error('Error en webhook de Mercado Pago:', err.message);
    res.sendStatus(500);
  }
});

app.get('/mis-compras', requireAuth, async (req, res, next) => {
  try {
    const purchases = await db.query(
      `SELECT pu.id AS purchase_id, pu.created_at AS purchased_at, p.*
       FROM purchases pu JOIN products p ON p.id = pu.product_id
       WHERE pu.user_id = ? ORDER BY pu.created_at DESC`,
      [req.session.userId]
    );
    res.render('mis-compras', { user: res.locals.user, purchases, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/push/suscribir', requireAuth, async (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!endpoint || !keys || !keys.p256dh || !keys.auth) return res.status(400).json({ ok: false });
  try {
    await db.query(
      'INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), p256dh = VALUES(p256dh), auth = VALUES(auth)',
      [req.session.userId, endpoint, keys.p256dh, keys.auth]
    );
    res.json({ ok: true });
  } catch {
    res.status(500).json({ ok: false });
  }
});

app.get('/modulos', requireAuth, (req, res) => {
  res.render('modulos', { user: res.locals.user, modules: MODULES });
});

app.get('/:mod', requireAuth, async (req, res, next) => {
  const cfg = MODULES[req.params.mod];
  if (!cfg) return next();
  try {
    // Lista acotada a los 150 registros más recientes; "?todo=1" carga el historial. Los totales salen de un COUNT.
    const showAll = req.query.todo === '1';
    const items = await db.query(
      'SELECT * FROM module_items WHERE user_id = ? AND module = ? ORDER BY item_date IS NULL, item_date DESC, id DESC' + (showAll ? '' : ' LIMIT 150'),
      [req.session.userId, req.params.mod]
    );
    let hiddenItems = 0;
    if (!showAll && items.length === 150) {
      const [c] = await db.query('SELECT COUNT(*) n FROM module_items WHERE user_id = ? AND module = ?', [req.session.userId, req.params.mod]);
      hiddenItems = Math.max(Number(c.n) - items.length, 0);
    }
    let burn = null;
    if (req.params.mod === 'fitness') {
      const wk = res.locals.user && res.locals.user.weight_kg;
      const weekAgo = dates.addDays(dates.localToday(), -6);
      burn = { week: 0, today: 0, defaultWeight: !(Number(wk) > 20) };
      const today = dates.localToday();
      const kcalOf = (it) => health.estimateBurn((it.title || '') + ' ' + (it.category || ''), it.number_value, wk).kcal;
      items.forEach((it) => { it.kcal = kcalOf(it); });
      // el gasto calórico de la semana se calcula con los registros de los últimos 7 días, no solo con la lista visible
      const recent = hiddenItems
        ? await db.query('SELECT * FROM module_items WHERE user_id = ? AND module = ? AND (item_date >= ? OR (item_date IS NULL AND created_at >= ?)) LIMIT 500', [req.session.userId, req.params.mod, weekAgo, weekAgo])
        : items;
      recent.forEach((it) => {
        const kcal = it.kcal !== undefined ? it.kcal : kcalOf(it);
        const d = it.item_date ? String(it.item_date).slice(0, 10) : (it.created_at ? dates.localToday(new Date(it.created_at)) : '');
        if (kcal && d >= weekAgo) burn.week += kcal;
        if (kcal && d === today) burn.today += kcal;
      });
    }
    res.render('module', { user: res.locals.user, mod: req.params.mod, cfg, items, burn, hiddenItems, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/:mod', requireAuth, async (req, res, next) => {
  const cfg = MODULES[req.params.mod];
  if (!cfg) return next();
  const { category, itemDate, numberValue, notes } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/' + req.params.mod);
  await db.query(
    'INSERT INTO module_items (user_id, module, title, category, item_date, number_value, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.session.userId, req.params.mod, title, V.text(category, { max: 120, label: 'La categoría' }), V.date(itemDate), V.num(numberValue), V.text(notes, { max: 500, label: 'Las notas' })]
  );
  res.redirect('/' + req.params.mod + '?flash=' + encodeURIComponent('¡Registro guardado! Ya aparece en tu historial.'));
});

app.post('/:mod/:id/delete', requireAuth, async (req, res, next) => {
  if (!MODULES[req.params.mod]) return next();
  await db.query('DELETE FROM module_items WHERE id = ? AND user_id = ? AND module = ?', [req.params.id, req.session.userId, req.params.mod]);
  res.redirect('/' + req.params.mod);
});

function friendly(req, res, status, title, text) {
  if (req.xhr || (req.get('accept') || '').includes('application/json') || req.is('json')) return res.status(status).json({ error: text });
  return res.status(status).render('error', { status, title, text, loggedIn: !!(req.session && req.session.userId), siteSettings: res.locals.siteSettings || settings.DEFAULTS });
}
app.use((req, res) => friendly(req, res, 404, 'No encontramos esa página', 'Puede que el enlace esté mal escrito o que la página ya no exista.'));
app.use((err, req, res, next) => {
  // Entrada inválida de un formulario: se vuelve a la página de origen con el motivo (no es un error del servidor).
  if (err instanceof V.InputError && !res.headersSent && req.method === 'POST') {
    let back = '/dashboard';
    try { const r = req.get('referer'); if (r) back = new URL(r).pathname; } catch { /* sin referer */ }
    return res.redirect(back + '?flash=' + encodeURIComponent(err.message));
  }
  const id = crypto.randomBytes(3).toString('hex');
  console.error('[error ' + id + ']', req.method, req.originalUrl, err);
  if (res.headersSent) return next(err);
  friendly(req, res, 500, 'Algo salió mal de nuestro lado', 'No se pudo completar lo que pediste. Tus datos están a salvo. Inténtalo de nuevo en un momento; si sigue pasando, cuéntanos con este código: ' + id + '.');
});

db.ping()
  .then(() => db.migrate())
  .then(() => settings.encryptExisting().catch((e) => console.error('[seguridad] cifrado de credenciales:', e.message)))
  .then(() => require('./lib/plans').seedOnce().catch((e) => console.error('[planes] catálogo', e.message)))
  .then(() => {
    const server = app.listen(PORT, () => {
      console.log(`NEXORA escuchando en http://localhost:${PORT}`);
      notify.startScheduler();
    });
    require('./lib/lifecycle').shutdownOnSignals(server, 'nexora', () => db.getPool().end());
  })
  .catch((err) => {
    console.error('No se pudo conectar a la base de datos:', err.message);
    process.exit(1);
  });
