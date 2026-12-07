const crypto = require('crypto');

// Cabeceras de seguridad básicas (sin CSP: las vistas usan scripts/estilos
// en línea y una CSP estricta rompería la interfaz).
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.removeHeader('X-Powered-By');
  if (process.env.COOKIE_SECURE === '1') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  }
  next();
}

// ---------------- CSRF ----------------
// Token por sesión. Se inyecta solo en las vistas renderizadas: un campo
// oculto en cada <form method="post"> (y en el action de los multipart, cuyo
// cuerpo aún no está parseado al validar) y un <meta name="csrf-token"> para
// los fetch(). Se valida en todo POST/PUT/PATCH/DELETE salvo `exemptPrefixes`
// (webhooks de terceros, que no llevan sesión).
function csrf({ exemptPrefixes = ['/webhooks/'] } = {}) {
  return (req, res, next) => {
    if (!req.session) return next();
    // El token se crea SOLO cuando hace falta (al pintar un formulario o en una sesión iniciada).
    // Antes se creaba en todas las peticiones: cada bot o escáner dejaba una sesión nueva en la BD.
    const ensure = () => {
      if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(24).toString('hex');
      res.locals.csrfToken = req.session.csrfToken;
      return req.session.csrfToken;
    };
    if (req.session.csrfToken) res.locals.csrfToken = req.session.csrfToken;

    // Inyección en el HTML renderizado.
    const origRender = res.render;
    res.render = function render(view, options, callback) {
      if (typeof options === 'function') { callback = options; options = undefined; }
      origRender.call(this, view, options, (err, html) => {
        if (err) return callback ? callback(err) : req.next(err);
        const needs = typeof html === 'string' && (req.session.userId || req.session.adminId || /<form\b[^>]*method\s*=\s*["']?post/i.test(html));
        const out = needs ? injectToken(html, ensure()) : html;
        return callback ? callback(null, out) : this.send(out);
      });
    };

    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    if (exemptPrefixes.some((p) => req.path.startsWith(p))) return next();

    const token = req.session.csrfToken;
    const sent = req.get('x-csrf-token') || (req.body && req.body._csrf) || req.query._csrf;
    if (token && typeof sent === 'string' && sent.length === token.length
        && crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(token))) {
      return next();
    }
    res.status(403);
    if (req.accepts(['html', 'json']) === 'json' || req.is('json')) return res.json({ error: 'Sesión de seguridad inválida. Recarga la página.' });
    return res.send('Sesión de seguridad inválida o expirada. Recarga la página e inténtalo de nuevo.');
  };
}

function injectToken(html, token) {
  if (typeof html !== 'string') return html;
  let out = html.replace(/<form\b([^>]*)>/gi, (full, attrs) => {
    if (!/method\s*=\s*["']?post/i.test(attrs)) return full;
    let a = attrs;
    if (/multipart\/form-data/i.test(a)) {
      a = a.replace(/action\s*=\s*"([^"]*)"/i, (m, url) => `action="${url}${url.includes('?') ? '&' : '?'}_csrf=${token}"`);
    }
    return `<form${a}><input type="hidden" name="_csrf" value="${token}">`;
  });
  if (out.includes('</head>')) {
    out = out.replace('</head>', `<meta name="csrf-token" content="${token}"></head>`);
  }
  return out;
}

// ---------------- Límite de intentos ----------------
// En memoria (suficiente para un solo proceso pm2). Acotado: nunca guarda más de MAX_KEYS claves.
const MAX_KEYS = 20000;
function makeStore(windowMs) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }, Math.min(windowMs, 60 * 1000));
  timer.unref();
  const get = (key, now) => {
    let h = hits.get(key);
    if (!h || h.reset <= now) {
      if (hits.size >= MAX_KEYS) hits.delete(hits.keys().next().value); // descarta la más antigua
      h = { n: 0, reset: now + windowMs }; hits.set(key, h);
    }
    return h;
  };
  return { hits, get };
}
const tooMany = (res, h, now) => {
  res.setHeader('Retry-After', Math.ceil((h.reset - now) / 1000));
  return res.status(429).send('Demasiados intentos. Espera unos minutos e inténtalo de nuevo.');
};

// Cuenta TODAS las peticiones por clave (por defecto la IP). Útil para registro, búsquedas, compras…
function rateLimit({ windowMs = 15 * 60 * 1000, max = 10, key = (req) => req.ip } = {}) {
  const st = makeStore(windowMs);
  return (req, res, next) => {
    const now = Date.now();
    const h = st.get(String(key(req)), now);
    h.n += 1;
    if (h.n > max) return tooMany(res, h, now);
    next();
  };
}

// Cuenta SOLO los intentos fallidos (contraseña incorrecta) y se vacía al acertar. Así 10 inicios de sesión
// correctos desde una misma oficina no bloquean a nadie, y un atacante solo bloquea el par IP+cuenta que ataca.
//   const lim = failLimiter({ max: 8, key: (req) => req.ip + '|' + email });
//   router.post('/login', lim.guard, … lim.fail(req) si falla … lim.clear(req) si acierta)
function failLimiter({ windowMs = 15 * 60 * 1000, max = 8, key = (req) => req.ip } = {}) {
  const st = makeStore(windowMs);
  const k = (req) => String(key(req));
  return {
    guard(req, res, next) {
      const now = Date.now();
      const h = st.hits.get(k(req));
      if (h && h.reset > now && h.n >= max) return tooMany(res, h, now);
      next();
    },
    fail(req) { st.get(k(req), Date.now()).n += 1; },
    clear(req) { st.hits.delete(k(req)); },
  };
}

// JSON seguro para incrustar en <script> dentro de una vista (<%- safeJson(x) %>):
// escapa < > & y los separadores de línea U+2028/2029, de modo que un valor
// escrito por el usuario (p. ej. una categoría) nunca pueda cerrar el <script>.
function safeJson(value) {
  const json = JSON.stringify(value);
  return (json === undefined ? 'null' : json)
    .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

module.exports = { securityHeaders, csrf, rateLimit, failLimiter, injectToken, safeJson };
