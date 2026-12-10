'use strict';
// Life Pro: acceso por tiempo (se paga 1, 3 o 12 meses con el mismo cobro de la Tienda; al vencer se vuelve a pagar).
// El plan gratis tiene topes que SIEMPRE se validan en el servidor. Nunca se borra nada al llegar al tope ni al vencer Pro:
// solo se impide crear más / entrar a las secciones Pro hasta renovar.
const db = require('./db');
const settings = require('./settings');

const PRO_TYPE = 'pro';
const SECTIONS = { asistente: 'el Asistente', deudas: 'Deudas', familia: 'Familia', documentos: 'Documentos' };
const DEFAULT_PRODUCTS = [
  { months: 1, title: 'Life Pro · 1 mes', price: 11990 },
  { months: 3, title: 'Life Pro · 3 meses', price: 29990 },
  { months: 12, title: 'Life Pro · 12 meses', price: 99990 },
];

const isPro = (user) => !!(user && user.pro_until && new Date(user.pro_until).getTime() > Date.now());

// Topes del plan gratis (editables en el admin). Valor inválido -> el de por defecto.
async function limits() {
  const ss = await settings.getAllSettings();
  const n = (v, d) => { const x = parseInt(v, 10); return Number.isFinite(x) && x >= 0 && x <= 100000 ? x : d; };
  return { tasks: n(ss.free_limit_tasks, 7), habits: n(ss.free_limit_habits, 2), goals: n(ss.free_limit_goals, 1) };
}

// Cuenta lo que ya tiene el usuario en cada tope.
const usage = {
  tasks: async (uid) => Number((await db.query('SELECT COUNT(*) n FROM tasks WHERE user_id = ? AND is_done = 0', [uid]))[0].n),
  goals: async (uid) => Number((await db.query('SELECT COUNT(*) n FROM savings_goals WHERE user_id = ?', [uid]))[0].n),
  habits: async (uid) => Number((await db.query("SELECT COUNT(DISTINCT LOWER(title)) n FROM module_items WHERE user_id = ? AND module = 'habitos'", [uid]))[0].n),
};
const LABEL = { tasks: 'tareas activas', habits: 'hábitos', goals: 'metas de ahorro' };

// null si puede crear uno más; si no, el mensaje para mostrarle.
async function overLimit(user, key) {
  if (isPro(user)) return null;
  const max = (await limits())[key];
  if ((await usage[key](user.id)) < max) return null;
  return `Llegaste a tus ${max} ${LABEL[key]} del plan gratis. Con Life Pro no tienes límite.`;
}

// Entrar a una sección Pro: sin Pro vuelve a la pantalla "Hazte Pro".
const requireProSection = (slug) => (req, res, next) => {
  if (isPro(res.locals.user)) return next();
  return res.redirect('/pro?need=' + slug);
};

// Suma meses desde hoy o desde el vencimiento actual (renovar antes no pierde días).
async function extend(userId, months, q = db.query) {
  await q('UPDATE users SET pro_until = DATE_ADD(GREATEST(COALESCE(pro_until, NOW()), NOW()), INTERVAL ? MONTH), plan = ? WHERE id = ?', [months, 'pro', userId]);
  try { require('./auth').invalidateUser(userId); } catch {}
}

// Se llama al cerrar una orden pagada. Una orden solo suma tiempo una vez (retorno del navegador + webhook + revisor).
async function grantFromOrder(order, product, q) {
  const r = await q('UPDATE orders SET pro_granted = 1 WHERE id = ? AND pro_granted = 0', [order.id]);
  if (r.affectedRows < 1) return false;
  await extend(order.user_id, Number(product.pro_months) || 1, q);
  return true;
}

async function seedProducts(conn) {
  const [rows] = await conn.query("SELECT COUNT(*) c FROM products WHERE type = ?", [PRO_TYPE]);
  if (rows[0].c > 0) return;
  for (const p of DEFAULT_PRODUCTS) {
    await conn.query("INSERT INTO products (type, title, description, price_cents, currency, is_free, status, pro_months) VALUES (?, ?, ?, ?, 'COP', 0, 'activo', ?)",
      [PRO_TYPE, p.title, 'Sin límites y con todas las secciones.', p.price * 100, p.months]);
  }
}

// Portada (con el precio de Pro) y pantalla "Hazte Pro". Se monta en el mismo lugar donde estaba la portada.
function mount(app, { db: _db, requireAuth }) {
  let planCache = { at: 0, price: '11.990' };
  async function landingPlans() {
    if (Date.now() - planCache.at < 300000) return planCache; // 5 min en memoria: la portada no consulta la base en cada visita
    try {
      const [r] = await _db.query("SELECT MIN(price_cents) AS m FROM products WHERE type = 'pro' AND status = 'activo' AND pro_months = 1");
      if (r && r.m) planCache = { at: Date.now(), price: Math.round(Number(r.m) / 100).toLocaleString('es-CO') };
      else planCache.at = Date.now();
    } catch { planCache.at = Date.now(); }
    return planCache;
  }
  app.get('/', async (req, res, next) => {
    if (req.session.userId) return res.redirect('/dashboard');
    try { res.render('landing', { planPrice: (await landingPlans()).price, planLim: await limits() }); } catch (err) { next(err); }
  });
  app.get('/pro', requireAuth, async (req, res, next) => {
    try {
      const [products, lim] = await Promise.all([
        _db.query("SELECT id, title, price_cents, currency, pro_months FROM products WHERE type = 'pro' AND status = 'activo' ORDER BY pro_months"),
        limits(),
      ]);
      res.render('pro', { user: res.locals.user, products, lim, need: SECTIONS[req.query.need] || null, limitMsg: String(req.query.limit || '').slice(0, 160) || null, flash: req.query.flash || null });
    } catch (err) { next(err); }
  });
}

module.exports = { mount, PRO_TYPE, SECTIONS, isPro, limits, overLimit, requireProSection, grantFromOrder, extend, seedProducts, usage };
