// Reglas del negocio: planes, horarios, dinero, mensajes de pedido y enlaces.
const { one, all, settings, now } = require('./db');
const Plans = require('./plans');
const Texts = require('./texts');

const Countries = require('./countries');
const I = require('./i18n');
const CURRENCIES = {
  COP: 'Peso colombiano', MXN: 'Peso mexicano', ARS: 'Peso argentino', CLP: 'Peso chileno', PEN: 'Sol peruano', USD: 'Dólar estadounidense', EUR: 'Euro', BRL: 'Real brasileño', UYU: 'Peso uruguayo', BOB: 'Boliviano', PYG: 'Guaraní', DOP: 'Peso dominicano', GTQ: 'Quetzal', CRC: 'Colón costarricense',
  VES: 'Bolívar venezolano', HNL: 'Lempira', NIO: 'Córdoba', CAD: 'Dólar canadiense', GBP: 'Libra esterlina', CHF: 'Franco suizo', SEK: 'Corona sueca', NOK: 'Corona noruega', DKK: 'Corona danesa', PLN: 'Esloti', CZK: 'Corona checa', RON: 'Leu rumano', HUF: 'Forinto',
  TRY: 'Lira turca', ILS: 'Nuevo séquel', AED: 'Dírham emiratí', SAR: 'Riyal saudí', EGP: 'Libra egipcia', MAD: 'Dírham marroquí', NGN: 'Naira', GHS: 'Cedi', KES: 'Chelín keniano', ZAR: 'Rand', INR: 'Rupia india', PKR: 'Rupia pakistaní', BDT: 'Taka', IDR: 'Rupia indonesia',
  PHP: 'Peso filipino', VND: 'Dong', THB: 'Baht', MYR: 'Ringgit', SGD: 'Dólar singapurense', HKD: 'Dólar de Hong Kong', CNY: 'Yuan', JPY: 'Yen', KRW: 'Won', AUD: 'Dólar australiano', NZD: 'Dólar neozelandés',
};
// Zonas horarias: las de los países de la lista (con su nombre) y, además, cualquiera que reconozca el sistema.
const TZ = {};
for (const c of Countries.LIST) for (const z of c.tz) if (!TZ[z]) TZ[z] = c.tz.length > 1 ? `${c.name} · ${z.split('/').pop().replace(/_/g, ' ')}` : c.name;
const ALL_TZ = (() => { try { return new Set([...Intl.supportedValuesOf('timeZone'), 'UTC']); } catch { return new Set(Object.keys(TZ)); } })();
const validTz = (z) => typeof z === 'string' && (!!TZ[z] || ALL_TZ.has(z));
// Para los selectores: primero las zonas con nombre de país y luego el resto, por región.
const tzGroups = () => {
  const rest = {}; for (const z of ALL_TZ) if (!TZ[z]) { const r = z.split('/')[0]; (rest[r] = rest[r] || []).push(z); }
  return { named: Object.entries(TZ), rest: Object.entries(rest).sort(([a], [b]) => a.localeCompare(b)).map(([r, l]) => [r, l.sort()]) };
};
const KINDS = { productos: 'Productos', comida: 'Comida y bebidas', servicios: 'Servicios' };
const DAYS = [['mon', 'Lunes'], ['tue', 'Martes'], ['wed', 'Miércoles'], ['thu', 'Jueves'], ['fri', 'Viernes'], ['sat', 'Sábado'], ['sun', 'Domingo']];
const STATUS = { new: ['Nuevo', 'warn'], confirmed: ['Confirmado', 'info'], preparing: ['Preparando', 'info'], ready: ['Enviado', 'accent'], done: ['Entregado', 'ok'], cancelled: ['Cancelado', ''] };
const RESERVED = new Set(['admin', 'panel', 'api', 'static', 'media', 'ingresar', 'registro', 'salir', 'recuperar', 'restablecer', 'planes', 'demo', 't', 'www', 'app', 'ayuda', 'terminos', 'privacidad']);

// ---------- Planes ----------
const planName = (key) => key === 'free' ? 'Sin plan' : (Plans.get(key) || {}).name || key;
function planOf(user) {
  if (!user) return 'free';
  if (user.role === 'admin') return 'pro';
  if (['basic', 'pro'].includes(user.plan) && (!user.plan_until || user.plan_until > now())) return user.plan;
  if (user.trial_until && user.trial_until > now()) return 'trial';
  return 'free'; // sin plan vigente: el catálogo queda en pausa (no se borra nada)
}
const trialDaysLeft = (user) => user && user.trial_until && user.trial_until > now() ? Math.ceil((user.trial_until - now()) / 86400000) : 0;
const productLimit = (user) => { const p = planOf(user); return p === 'free' ? 0 : parseInt((Plans.get(p) || {}).product_limit, 10) || 0; };
const quotaBytes = (user) => { const p = planOf(user); return p === 'free' ? 0 : Math.round((parseFloat((Plans.get(p) || {}).quota_mb) || 0) * 1048576); };
const can = (user, feature) => {
  if (user && user.role === 'admin') return true;
  const p = planOf(user);
  return p !== 'free' && !!((Plans.get(p) || {}).features || {})[feature];
};

// ---------- Dinero ----------
const ZERO = new Set(['COP', 'CLP', 'PYG', 'CRC', 'JPY', 'KRW', 'VND', 'IDR']);
const LOCALE = { COP: 'es-CO', MXN: 'es-MX', ARS: 'es-AR', CLP: 'es-CL', PEN: 'es-PE', USD: 'en-US', EUR: 'es-ES', BRL: 'pt-BR', UYU: 'es-UY', BOB: 'es-BO', PYG: 'es-PY', DOP: 'es-DO', GTQ: 'es-GT', CRC: 'es-CR' };
const localeOf = (cur) => LOCALE[cur] || 'es';
// Configuración regional del negocio: idioma + país (es-CO, en-US, pt-BR...). Sin país, la de su moneda.
const shopLocale = (shop) => {
  const lang = I.norm(shop && shop.lang), c = shop && shop.country;
  if (c) { try { new Intl.NumberFormat(`${lang}-${c}`); return `${lang}-${c}`; } catch { /* se usa el idioma solo */ } }
  return shop && shop.lang && shop.lang !== 'es' ? lang : localeOf(shop && shop.currency);
};
const fmtCache = new Map();
function money(cents, cur = 'COP', locale) {
  const frac = !ZERO.has(cur) && cents % 100 !== 0 ? 2 : 0;
  const loc = locale || localeOf(cur), k = loc + cur + frac;
  let f = fmtCache.get(k);
  if (!f) { f = new Intl.NumberFormat(loc, { style: 'currency', currency: cur, minimumFractionDigits: frac, maximumFractionDigits: frac }); fmtCache.set(k, f); }
  return f.format(cents / 100);
}

// ---------- Horarios ----------
// hours = { mon: ['08:00','18:00'], ... } ; un día sin entrada está cerrado.
function parseHours(raw) { try { const h = JSON.parse(raw || '{}'); return h && typeof h === 'object' ? h : {}; } catch { return {}; } }
function hoursFromForm(b) {
  const h = {};
  for (const [d] of DAYS) {
    const o = String(b['h_' + d + '_o'] || ''), c = String(b['h_' + d + '_c'] || '');
    if (b['h_' + d + '_on'] && /^\d\d:\d\d$/.test(o) && /^\d\d:\d\d$/.test(c)) h[d] = [o, c];
  }
  return JSON.stringify(h);
}
function openState(shop) {
  const h = parseHours(shop.hours), L = shop.lang, t = I.tr(L), ft = (x) => I.fmtTime(x, L);
  if (!Object.keys(h).length) return { open: true, label: '', known: false };
  let parts;
  try { parts = new Intl.DateTimeFormat('en-US', { timeZone: shop.tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()); }
  catch { return { open: true, label: '', known: false }; }
  const get = (t) => parts.find((p) => p.type === t).value;
  const dayIdx = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday'));
  const mins = parseInt(get('hour'), 10) * 60 + parseInt(get('minute'), 10);
  const toM = (s) => parseInt(s.slice(0, 2), 10) * 60 + parseInt(s.slice(3), 10);
  const today = h[DAYS[dayIdx][0]], prev = h[DAYS[(dayIdx + 6) % 7][0]];
  if (today) {
    const [o, c] = [toM(today[0]), toM(today[1])];
    if (c > o ? mins >= o && mins < c : mins >= o) return { open: true, label: t('Abierto hasta las {t}', { t: ft(today[1]) }), known: true };
  }
  if (prev) { const [o, c] = [toM(prev[0]), toM(prev[1])]; if (c <= o && mins < c) return { open: true, label: t('Abierto hasta las {t}', { t: ft(prev[1]) }), known: true }; }
  if (today && mins < toM(today[0])) return { open: false, label: t('Cerrado · abre a las {t}', { t: ft(today[0]) }), known: true };
  for (let i = 1; i <= 7; i++) {
    const d = h[DAYS[(dayIdx + i) % 7][0]];
    if (d) return { open: false, label: i === 1 ? t('Cerrado · abre mañana a las {t}', { t: ft(d[0]) }) : t('Cerrado · abre el {dia} a las {t}', { dia: I.norm(L) === 'es' ? DAYS[(dayIdx + i) % 7][1].toLowerCase() : I.weekday(L, (dayIdx + i) % 7), t: ft(d[0]) }), known: true };
  }
  return { open: false, label: t('Cerrado'), known: true };
}
function fmtTime(s) { const [h, m] = s.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'a. m.' : 'p. m.'}`; }

// ---------- Textos y enlaces ----------
function slugify(s) {
  const base = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return base.length >= 3 ? base : (base + '-tienda').replace(/^-/, '');
}
function uniqueSlug(wanted, exceptId = 0) {
  let base = slugify(wanted);
  if (RESERVED.has(base)) base += '-tienda';
  let slug = base, i = 1;
  while (one('SELECT 1 x FROM shops WHERE slug=? AND id<>?', slug, exceptId)) slug = `${base}-${++i}`;
  return slug;
}
// Formas de pago del negocio: una por línea ("Nequi: 300 123 4567"). El nombre es lo que va antes de los dos puntos o del primer número.
function payMethods(shop) {
  return String(shop.payment_info || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 8)
    .map((text) => ({ text, label: (text.split(/[:\d]/)[0].trim() || text).slice(0, 40) }));
}
const waLink = (num, text) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
function orderText(shop, o, items, paid = false) {
  const t = I.tr(shop.lang), loc = shopLocale(shop), m = (c) => money(c, shop.currency, loc);
  const v = {
    codigo: o.code, items: items.map((it) => `• ${it.qty} × ${it.name}${it.opt ? ` (${it.opt})` : ''} — ${m(it.price_cents * it.qty)}`).join('\n'), subtotal: m(o.total_cents - o.delivery_cents + o.discount_cents),
    descuento_linea: o.discount_cents ? `${t('Descuento')}${o.coupon_code ? ' (' + o.coupon_code + ')' : ''}: -${m(o.discount_cents)}` : '', envio_linea: o.delivery_cents ? `${t('Domicilio')}: ${m(o.delivery_cents)}` : '',
    total: m(o.total_cents), pagado: paid ? t('✅ Pagado en línea') : '', cliente: o.customer_name, pago_linea: o.pay_choice ? `💳 ${t('Pago')}: ${o.pay_choice}` : '',
    tipo: o.mode === 'delivery' ? `${t('Domicilio')}: ${o.address}` : t('Recoge en el local'), nota_linea: o.note ? `📝 ${o.note}` : '',
  };
  // Las líneas que quedan vacías (y sus emojis sueltos) se eliminan; se evitan más de una línea en blanco seguida.
  // La plantilla se procesa línea por línea: se quita solo la línea de un dato vacío (pago, nota, descuento…)
  // y se respetan los espacios entre bloques que escribió el administrador.
  const keys = Object.keys(v), tok = (k) => `\u0000${k}\u0000`;
  const tpl = Texts.get('order_msg', Object.fromEntries(keys.map((k) => [k, tok(k)])), shop.lang).split('\n');
  const out = [];
  for (const line of tpl) {
    const hasVar = line.includes('\u0000');
    const filled = line.replace(/\u0000(\w+)\u0000/g, (_, k) => v[k] ?? '');
    if (hasVar && !filled.replace(/[\s•·:*_-]/g, '').trim()) continue;
    out.push(filled);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
// Color de texto legible (blanco o negro) sobre el color de marca del negocio.
function inkOn(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (!m) return '#fff';
  const [r, g, b] = [1, 2, 3].map((i) => parseInt(m[i], 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#0f172a' : '#fff';
}
// Letra con el mayor contraste real (WCAG) sobre un color: oscura o blanca. Sirve para botones y encabezados con colores de marca claros.
function inkStrong(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (!m) return '#fff';
  const [r, g, b] = [1, 2, 3].map((i) => parseInt(m[i], 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (L + 0.05) / (0.0087 + 0.05) > 1.05 / (L + 0.05) ? '#0f172a' : '#fff'; // 0.0087 = luminancia de #0f172a
}
const dayKey = (t = now()) => new Date(t).toISOString().slice(0, 10);

function topCategoriesWithProducts(shopId) {
  const cats = all('SELECT id, name FROM categories WHERE shop_id=? ORDER BY sort, id', shopId);
  const prods = all('SELECT * FROM products WHERE shop_id=? AND active=1 ORDER BY featured DESC, sort, id', shopId);
  return { cats, prods };
}

module.exports = { COUNTRIES: Countries.LIST, LANGS: I.LANGS, shopLocale, tzGroups, validTz, planName, trialDaysLeft, quotaBytes, payMethods, localeOf, inkOn, inkStrong, CURRENCIES, TZ, KINDS, DAYS, STATUS, RESERVED, planOf, productLimit, can, money, parseHours, hoursFromForm, openState, fmtTime, slugify, uniqueSlug, waLink, orderText, dayKey, topCategoriesWithProducts, ZERO };
