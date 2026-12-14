require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const settings = require('./lib/settings');
const { fmtBytes, fmtDate, fmtDateTime, money } = require('./lib/util');
const { TYPES, LICENSES, ui, AI } = require('./lib/labels');
const ART = require('./lib/art');
const { userState, sameToken } = require('./lib/util');
// Un error no capturado se registra en vez de pasar desapercibido (pm2 reinicia si el proceso muere)
process.on('unhandledRejection', (e) => console.error('unhandledRejection:', e));
process.on('uncaughtException', (e) => { console.error('uncaughtException:', e); setTimeout(() => process.exit(1), 100).unref(); });
if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) console.warn('AVISO: falta SESSION_SECRET en .env; se usa un valor de desarrollo');
const onAccent = (hex) => { const n = parseInt(String(hex).slice(1), 16); const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l > 0.55 ? '#000000' : '#ffffff'; };

const BOT = /bot\b|bot[\/ ;)]|crawl|spider|slurp|facebookexternalhit|whatsapp|telegrambot|bingpreview|lighthouse/i;
const app = express();
const BASE_URL = (process.env.BASE_URL || 'http://localhost:3100').replace(/\/$/, '');
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
if (process.env.TRUST_PROXY) app.set('trust proxy', 1);
app.use(require('compression')());   // HTML/CSS/JS/JSON comprimidos: menos ancho de banda
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use('/api/lote', express.json({ limit: '6mb' }));   // el lote incluye la huella acústica de hasta 50 archivos
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public'), { etag: true, setHeaders: (res, f) => {
  res.setHeader('Cache-Control', /\.(css|js)$/.test(f) ? 'public, max-age=300, must-revalidate' : 'public, max-age=604800');
} }));
app.use('/vendor/hash-wasm.js', (req, res) => res.sendFile(path.join(__dirname, 'node_modules/hash-wasm/dist/index.umd.js'), { maxAge: '7d' }));
app.use(session({
  store: process.env.SESSIONS === 'memory' ? undefined : new (require('./lib/sessionstore'))(),
  secret: process.env.SESSION_SECRET || 'dev-only', resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: 30 * 864e5 },
}));
// Política de seguridad de contenido: solo se ejecutan scripts propios o los que llevan el código de un solo uso (nonce) de esta respuesta.
// Los estilos en línea se permiten (el diseño los usa); imágenes y conexiones HTTPS siguen abiertas para R2 y las vistas previas.
app.use((req, res, next) => {
  res.locals.nonce = crypto.randomBytes(16).toString('base64');
  if (process.env.CSP !== 'off') res.setHeader('Content-Security-Policy', ["default-src 'self'", `script-src 'self' 'nonce-${res.locals.nonce}' 'wasm-unsafe-eval'`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:", "font-src 'self' data:", 'connect-src \'self\' https:', "media-src 'self' blob: https:", "worker-src 'self' blob:", "frame-src 'self' https:",
    "frame-ancestors 'self'", "base-uri 'self'", "object-src 'none'"].join('; '));
  next();
});
app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Ajustes del sitio (nombre, logo, textos, SEO) disponibles en todas las vistas
app.use(async (req, res, next) => {
  try {
    // Áreas privadas y certificados individuales: que los buscadores no los guarden (aunque alguien comparta el enlace)
    if (/^\/v\/[^/]+\/./.test(req.path) || /^\/(admin|panel|cuenta|obras|registrar|registrar-lote|capturar|pagar|pago|entrar|salir|recuperar|restablecer|media|libro\.json|api)(\/|$)/.test(req.path)) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    // Cuenta bloqueada o cambio de rol: se aplica enseguida a las sesiones abiertas
    if (req.session.user) {
      const st = await userState(req.session.user.id);
      if (!st || st.disabled) req.session.user = null;
      else if (!!st.is_admin !== !!req.session.user.is_admin || (st.avatar_v || null) !== (req.session.user.avatar_v || null)) req.session.user = { ...req.session.user, is_admin: !!st.is_admin, avatar_v: st.avatar_v || null };
    }
    const S = settings.pub(await settings.all());
    // Robots y rastreadores no necesitan sesión: no se guarda una fila por cada visita suya (los formularios no los usan)
    const bot = !req.session.user && !req.session.csrf && BOT.test(req.get('user-agent') || '');
    if (!bot && !req.session.csrf) { req.session.csrf = crypto.randomBytes(16).toString('hex'); req.session.cookie.maxAge = 864e5; }   // visitantes sin cuenta (y bots): sesión de 1 día; con login, 30 días
    Object.assign(res.locals, { PATH: req.path,
      S, BASE_URL, R: require('./lib/rights'), TYPES, LICENSES, ui, AI, ART, SOL: require('./lib/soluciones'), onAccent, fmtBytes, fmtDate, fmtDateTime, money, mediaUrl: settings.mediaUrl, csrf: req.session.csrf || '',
      user: req.session.user || null, title: undefined, canonical: BASE_URL + req.path,
    });
    next();
  } catch (e) { next(e); }
});
// CSRF para toda petición que cambia datos (los webhooks de pago se validan consultando al proveedor)
app.use((req, res, next) => {
  if (req.method !== 'POST' || req.path.startsWith('/webhooks/') || req.path.startsWith('/api/v1/')) return next();
  const t = req.body?._csrf || req.get('x-csrf');
  if (sameToken(t, req.session.csrf)) return next();
  res.status(403).render('msg', { title: 'Sesión caducada', text: 'Recarga la página e inténtalo de nuevo.' });
});

app.use(require('./routes/puente'));
app.use(require('./routes/api'));
app.use(require('./routes/public'));
app.use(require('./routes/pagos'));
app.use(require('./routes/cuenta'));
app.use('/admin', require('./routes/admin'));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('msg', { title: 'Error', text: 'Algo falló. Inténtalo de nuevo.' });
});

if (require.main === module) {
  const port = Number(process.env.PORT || 3100);
  app.listen(port, () => console.log(`Autoría escuchando en ${BASE_URL} (puerto ${port})`));
  require('./lib/anchor').start(); require('./lib/pagos').start(); require('./lib/rss').start();
}
module.exports = app;
