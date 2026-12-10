// Página de bienvenida: entrega public/bienvenida.html con los logos que ya están configurados:
// el de Cloubly (admin → Marca) y el de Cloubly Life (admin de Life → Ajustes → "Logo completo", leído de /api/marca).
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '..', 'public', 'bienvenida.html');
const LIFE = (process.env.LIFE_URL || 'https://life.cloubly.com').replace(/\/$/, '');
let life = '', lifeAt = 0, lifeBusy = false, memo = null;

// Se consulta en segundo plano (nunca hace esperar una visita) y se renueva cada 10 minutos.
function refreshLife() {
  if (lifeBusy) return; lifeBusy = true;
  fetch(LIFE + '/api/marca', { signal: AbortSignal.timeout(4000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { const u = String((j && j.logo_wide) || ''); life = /^https:\/\/[^\s"'<>]+$/.test(u) ? u : /^\/[^\s"'<>/][^\s"'<>]*$/.test(u) ? LIFE + u : ''; })
    .catch(() => {})
    .finally(() => { lifeAt = Date.now(); lifeBusy = false; });
}
refreshLife(); setInterval(refreshLife, 10 * 60 * 1000).unref();

function send(res, st) {
  if (Date.now() - lifeAt > 11 * 60 * 1000) refreshLife();
  const logo = st.logo_dark || st.logo_light || '', white = st.logo_dark ? '0' : '1'; // sin logo para fondo oscuro, se tiñe de blanco
  const m = fs.statSync(FILE).mtimeMs;
  if (!memo || memo.m !== m || memo.logo !== logo || memo.life !== life) {
    let html = fs.readFileSync(FILE, 'utf8');
    if (logo && /^[\w.-]+$/.test(logo)) html = html.replace('id="logo"', `id="logo" data-src="/m/${logo}" data-w="${white}"`);
    if (life) html = html.replace('id="logo-life"', `id="logo-life" data-src="${life}"`);
    memo = { m, logo, life, html, origin: life ? new URL(life).origin : '' };
  }
  // El logo de Life vive en otro sitio: solo esa dirección se agrega a las imágenes permitidas de esta página.
  const csp = res.get('Content-Security-Policy');
  if (csp && memo.origin) res.set('Content-Security-Policy', csp.replace("img-src 'self' data: blob:", `img-src 'self' data: blob: ${memo.origin}`));
  res.set('Cache-Control', 'no-cache').type('html').send(memo.html);
}
module.exports = { send };
