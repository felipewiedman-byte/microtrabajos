// Base de datos SQLite (módulo nativo de Node.js 22+): esquema, ajustes y ayudantes.
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'vitrina.db'));
// Ejecuta una sentencia de esquema (índices, etc.) sin que un fallo tumbe el arranque: lo registra y sigue. Útil si la base trae tablas de versiones antiguas.
function tryExec(sql, label) { try { db.exec(sql); return true; } catch (e) { console.error(`[Vitrina] Esquema: no se pudo ${label || sql.slice(0, 70)} (${e.message})`); return false; } }
db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',
  status TEXT NOT NULL DEFAULT 'active',
  plan TEXT NOT NULL DEFAULT 'free',
  plan_until INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'productos',
  whatsapp TEXT NOT NULL DEFAULT '',
  messenger TEXT NOT NULL DEFAULT '',
  instagram TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'COP',
  tz TEXT NOT NULL DEFAULT 'America/Bogota',
  color TEXT NOT NULL DEFAULT '#0f766e',
  logo TEXT,
  cover TEXT,
  hours TEXT NOT NULL DEFAULT '{}',
  pickup_on INTEGER NOT NULL DEFAULT 1,
  delivery_on INTEGER NOT NULL DEFAULT 0,
  delivery_fee_cents INTEGER NOT NULL DEFAULT 0,
  min_order_cents INTEGER NOT NULL DEFAULT 0,
  payment_info TEXT NOT NULL DEFAULT '',
  accepting INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_cat_shop ON categories(shop_id, sort);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL,
  compare_cents INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  stock INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  featured INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_prod_shop ON products(shop_id, active, sort);
CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'pct',
  value INTEGER NOT NULL,
  min_cents INTEGER NOT NULL DEFAULT 0,
  max_uses INTEGER NOT NULL DEFAULT 0,
  uses INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE(shop_id, code)
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'pickup',
  address TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  items TEXT NOT NULL,
  subtotal_cents INTEGER NOT NULL,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  delivery_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL,
  coupon_code TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  status TEXT NOT NULL DEFAULT 'new',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ord_shop ON orders(shop_id, created_at DESC);
CREATE TABLE IF NOT EXISTS visits (
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (shop_id, day)
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rate_limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, reset_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS auth_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, token_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
`);

const CREATE_SECRETS = `CREATE TABLE IF NOT EXISTS shop_secrets (shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE, k TEXT NOT NULL, v TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (shop_id, k))`;
db.exec(CREATE_SECRETS);
for (const sql of [
  "ALTER TABLE orders ADD COLUMN pay_status TEXT NOT NULL DEFAULT 'none'", "ALTER TABLE orders ADD COLUMN pay_method TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE orders ADD COLUMN pay_ref TEXT NOT NULL DEFAULT ''", 'ALTER TABLE orders ADD COLUMN paid_at INTEGER',
  'ALTER TABLE shops ADD COLUMN pay_mp INTEGER NOT NULL DEFAULT 0',
  // Opciones por producto (talla, color, adicionales), fotos extra, zonas de domicilio, estilo, medición y dominio propio.
  "ALTER TABLE products ADD COLUMN options TEXT NOT NULL DEFAULT ''", "ALTER TABLE products ADD COLUMN images TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE shops ADD COLUMN zones TEXT NOT NULL DEFAULT ''", "ALTER TABLE shops ADD COLUMN layout TEXT NOT NULL DEFAULT 'list'",
  "ALTER TABLE shops ADD COLUMN fb_pixel TEXT NOT NULL DEFAULT ''", "ALTER TABLE shops ADD COLUMN ga_id TEXT NOT NULL DEFAULT ''",
  'ALTER TABLE shops ADD COLUMN domain TEXT', "ALTER TABLE shops ADD COLUMN seo_title TEXT NOT NULL DEFAULT ''", "ALTER TABLE shops ADD COLUMN seo_desc TEXT NOT NULL DEFAULT ''", "ALTER TABLE shops ADD COLUMN seo_keywords TEXT NOT NULL DEFAULT ''", 'ALTER TABLE shops ADD COLUMN seo_image TEXT', "ALTER TABLE users ADD COLUMN notice_sent TEXT NOT NULL DEFAULT ''", 'ALTER TABLE users ADD COLUMN google_sub TEXT', 'ALTER TABLE shops ADD COLUMN order_seq INTEGER', 'ALTER TABLE shops ADD COLUMN agenda_on INTEGER NOT NULL DEFAULT 0', "ALTER TABLE orders ADD COLUMN ship_carrier TEXT NOT NULL DEFAULT ''", "ALTER TABLE orders ADD COLUMN ship_code TEXT NOT NULL DEFAULT ''", 'ALTER TABLE shops ADD COLUMN agenda_days INTEGER NOT NULL DEFAULT 14', 'ALTER TABLE shops ADD COLUMN agenda_step INTEGER NOT NULL DEFAULT 30', 'ALTER TABLE shops ADD COLUMN agenda_cap INTEGER NOT NULL DEFAULT 1', 'ALTER TABLE products ADD COLUMN duration INTEGER', 'ALTER TABLE users ADD COLUMN trial_until INTEGER', 'ALTER TABLE users ADD COLUMN last_login INTEGER', "ALTER TABLE orders ADD COLUMN pay_choice TEXT NOT NULL DEFAULT ''",
  // Duración (min) de la "Cita" genérica del negocio, para reservar sin tener servicios en el catálogo.
  'ALTER TABLE shops ADD COLUMN appt_duration INTEGER NOT NULL DEFAULT 30',
  // País (código ISO) e idioma de lo que ve el cliente final: es, en o pt.
  "ALTER TABLE shops ADD COLUMN country TEXT NOT NULL DEFAULT ''", "ALTER TABLE shops ADD COLUMN lang TEXT NOT NULL DEFAULT 'es'",
  // Seña (anticipo) de las citas: modo (off, percent, fixed), valor (porcentaje o centavos) y política; PayPal propio del negocio.
  "ALTER TABLE shops ADD COLUMN dep_mode TEXT NOT NULL DEFAULT 'off'", 'ALTER TABLE shops ADD COLUMN dep_value INTEGER NOT NULL DEFAULT 0', "ALTER TABLE shops ADD COLUMN dep_policy TEXT NOT NULL DEFAULT ''", 'ALTER TABLE shops ADD COLUMN pay_pp INTEGER NOT NULL DEFAULT 0',
  // Plantillas por sector (ejemplos marcados para poder borrarlos), tiendas de demostración y paso "compartir" de la bienvenida.
  'ALTER TABLE products ADD COLUMN sample INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE shops ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE shops ADD COLUMN shared_at INTEGER',
  // Temas visuales del catálogo: tema, color del precio y altura de la portada.
  "ALTER TABLE shops ADD COLUMN theme TEXT NOT NULL DEFAULT 'clasico'", "ALTER TABLE shops ADD COLUMN price_color TEXT NOT NULL DEFAULT ''", "ALTER TABLE shops ADD COLUMN cover_mode TEXT NOT NULL DEFAULT 'normal'", "ALTER TABLE shops ADD COLUMN hero_tone TEXT NOT NULL DEFAULT 'dark'",
  // Hasta cuántas horas antes puede el cliente cancelar o cambiar su cita (-1: no puede).
  'ALTER TABLE shops ADD COLUMN cust_cutoff INTEGER NOT NULL DEFAULT 12',
  // Rubro del negocio (uno de lib/templates.js: barberia, restaurante...), para el directorio público. Vacío = sin definir.
  "ALTER TABLE shops ADD COLUMN sector TEXT NOT NULL DEFAULT ''",
  // Coordenadas aproximadas (de la dirección, vía geocodificación) para el mapa del directorio. Nulas si no se pudo ubicar.
  'ALTER TABLE shops ADD COLUMN lat REAL', 'ALTER TABLE shops ADD COLUMN lng REAL',
  // IP real del registro (no solo su huella hasheada) y ubicación aproximada: evidencia si hay que reportar abuso.
  "ALTER TABLE users ADD COLUMN reg_ip TEXT NOT NULL DEFAULT ''", "ALTER TABLE users ADD COLUMN reg_geo TEXT NOT NULL DEFAULT ''",
  // Comisión de plataforma (marketplace_fee) cobrada en ese pedido, guardada al crear el cobro: para reportarla después.
  'ALTER TABLE orders ADD COLUMN mp_fee_cents INTEGER NOT NULL DEFAULT 0',
]) { try { db.exec(sql); } catch { /* la columna ya existe */ } }
// Migración única: a los negocios que ya existían se les asigna el país según su zona horaria (para el prefijo del teléfono y el formato).
try {
  const Countries = require('./countries');
  for (const r of db.prepare("SELECT id, tz FROM shops WHERE country=''").all()) { const c = Countries.fromTz(r.tz); if (c) db.prepare('UPDATE shops SET country=? WHERE id=?').run(c, r.id); }
} catch (e) { console.error('[Vitrina] Migración de países falló (el sitio sigue funcionando):', e.message); }
// Migración única: el tema "Elegante" (serif) se reemplaza por "Luxury"; las demos recuperan un tema de muestra acorde.
try {
if (!db.prepare("SELECT 1 x FROM settings WHERE key='themes_v2'").get()) {
  db.exec("UPDATE shops SET theme='luxury' WHERE theme='elegante'");
  db.exec("INSERT INTO settings(key,value) VALUES ('themes_v2','1')");
}
} catch (e) { console.error('[Vitrina] Migración themes_v2 falló (el sitio sigue funcionando):', e.message); }
// Migración única: el estilo "Tienda" ya no es el de por defecto. Los negocios que habían quedado en "Tienda" sin elegirlo vuelven a "Lista"
// (siguen pudiendo elegir "Tienda" en Mi negocio → Estilo del catálogo).
try {
if (!db.prepare("SELECT 1 x FROM settings WHERE key='layout_list_v1'").get()) {
  db.exec("UPDATE shops SET layout='list' WHERE layout='market'");
  db.exec("INSERT INTO settings(key,value) VALUES ('layout_list_v1','1')");
}
} catch (e) { console.error('[Vitrina] Migración layout_list_v1 falló (el sitio sigue funcionando):', e.message); }
// Migración única: los negocios de PRODUCTOS pasan al estilo "Tienda" (el estilo de tienda en línea). Siguen pudiendo elegir Lista o Cuadrícula.
try {
if (!db.prepare("SELECT 1 x FROM settings WHERE key='layout_market_v2'").get()) {
  db.exec("UPDATE shops SET layout='market' WHERE layout='list' AND kind='productos'");
  db.exec("INSERT INTO settings(key,value) VALUES ('layout_market_v2','1')");
}
} catch (e) { console.error('[Vitrina] Migración layout_market_v2 falló (el sitio sigue funcionando):', e.message); }
// Índices para que contar pedidos nuevos y numerar pedidos no dependa de cuántos pedidos tenga el negocio.
tryExec('CREATE INDEX IF NOT EXISTS idx_ord_status ON orders(shop_id, status, pay_status)');
tryExec('UPDATE shops SET order_seq=(SELECT COUNT(*) FROM orders o WHERE o.shop_id=shops.id) WHERE order_seq IS NULL');
tryExec('CREATE UNIQUE INDEX IF NOT EXISTS idx_user_google ON users(google_sub) WHERE google_sub IS NOT NULL');
tryExec('CREATE UNIQUE INDEX IF NOT EXISTS idx_shop_domain ON shops(domain) WHERE domain IS NOT NULL');
// Índices parciales: las tareas periódicas (conciliar pagos, limpiar sesiones) solo miran las filas pendientes en vez de recorrer toda la tabla.
tryExec("CREATE INDEX IF NOT EXISTS idx_ord_paypend ON orders(created_at) WHERE pay_status='pending'");
tryExec('CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires)');

// ---------- Ayudantes con caché de sentencias preparadas ----------
const stmts = new Map();
const prep = (sql) => { let s = stmts.get(sql); if (!s) { s = db.prepare(sql); stmts.set(sql, s); } return s; };
const one = (sql, ...p) => prep(sql).get(...p);
const all = (sql, ...p) => prep(sql).all(...p);
const run = (sql, ...p) => prep(sql).run(...p);
const now = () => Date.now();
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch { /* ya cerrada */ } throw e; }
}

// ---------- Ajustes editables desde el administrador (caché de 30 s) ----------
const DEFAULTS = {
  site_name: 'Vitrina',
  site_tagline: 'Tu catálogo en un link. Los pedidos llegan a tu WhatsApp.',
  price_basic: '4', price_pro: '8', price_currency: 'USD',
  limit_free: '10', limit_basic: '200', limit_pro: '1000',
  contact_whatsapp: '', support_email: '',
  signups_open: '1', trial_days: '14', limit_trial: '10', quota_trial_mb: '20', quota_basic_mb: '300', quota_pro_mb: '1500',
  // Marca y navegación (todo editable desde Admin → Marca)
  brand_color: '#0f766e', logo_light: '', logo_dark: '', favicon: '',
  nav: 'Cómo funciona | /#como\nFunciones | /#funciones\nPrecios | /#precios', nav_cta_label: 'Crear mi catálogo', nav_cta_url: '/registro', nav_login_label: 'Ingresar',
  footer_text: 'Tu catálogo profesional en un link, con pedidos por WhatsApp y Messenger, para negocios de cualquier tamaño.',
  footer_links: 'Producto | Cómo funciona | /#como\nProducto | Funciones | /#funciones\nProducto | Precios | /#precios\nProducto | Crear mi catálogo | /registro\nCuenta | Ingresar | /ingresar\nCuenta | Recuperar contraseña | /recuperar\nLegal | Términos de uso | /terminos\nLegal | Privacidad | /privacidad',
  // Cobros
  plans_common: 'Pedidos por WhatsApp y Messenger\nInventario con “agotado” automático\nCódigo QR y compartir en redes',
  smtp_host: '', smtp_port: '587', smtp_secure: '', smtp_user: '', smtp_from: '',
  // SEO y redes (Admin → Sitio web → SEO y redes)
  seo_title: '', seo_keywords: '', seo_image: '', google_verify: '', bing_verify: '',
  mp_enabled: '0', plat_mp_on: '0', plat_pp_on: '0', plat_pp_mode: 'sandbox',
  // Mercado Pago para plataformas: cada negocio conecta SU cuenta (OAuth) y Cloubly recibe una comisión por venta.
  mp_marketplace_on: '0', mp_marketplace_id: '', mp_fee_pct: '3',
};
let cache = null, cacheAt = 0;
function settings() {
  if (cache && now() - cacheAt < 30000) return cache;
  const o = { ...DEFAULTS };
  for (const r of all('SELECT key, value FROM settings')) o[r.key] = r.value;
  cache = o; cacheAt = now();
  return o;
}
function setSetting(key, value) {
  run('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, String(value));
  cache = null;
}

// Migración única: las cuentas anteriores (plan gratis) reciben una prueba desde hoy para no quedar pausadas de golpe.
try {
if (!one("SELECT 1 x FROM settings WHERE key='trial_v1'")) {
  const days = parseInt(settings().trial_days, 10) || 0;
  if (days > 0) run("UPDATE users SET trial_until=? WHERE role='owner' AND trial_until IS NULL AND plan='free'", now() + days * 86400000);
  run("INSERT INTO settings(key,value) VALUES ('trial_v1','1')");
  cache = null;
}
} catch (e) { console.error('[Vitrina] Migración trial_v1 falló (el sitio sigue funcionando):', e.message); }

module.exports = { tryExec, db, DATA_DIR, one, all, run, now, tx, settings, setSetting, DEFAULTS };
