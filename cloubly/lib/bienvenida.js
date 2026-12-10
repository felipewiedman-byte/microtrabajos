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

// Textos de la bienvenida editables en admin → Páginas (vacío = el texto de siempre). [clave, id, ¿admite salto de línea?]
const TXT = [['bv_cl_h', 't-clh', 1], ['bv_cl_p', 't-clp', 0], ['bv_cl_go', 't-clg', 0], ['bv_li_h', 't-lih', 1], ['bv_li_p', 't-lip', 0], ['bv_li_go', 't-lig', 0]];
function send(res, st) {
  if (Date.now() - lifeAt > 11 * 60 * 1000) refreshLife();
  const logo = st.logo_dark || st.logo_light || '', white = st.logo_dark ? '0' : '1'; // sin logo para fondo oscuro, se tiñe de blanco
  const m = fs.statSync(FILE).mtimeMs;
  // Tamaños elegidos en el admin (Páginas → Página de bienvenida), siempre dentro de un rango razonable.
  const px = (k, d, lo, hi) => { const n = parseInt(st[k], 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const sizes = `--bvl:${px('bv_logo', 30, 16, 120)}px;--bvlife:${px('bv_life', 30, 16, 120)}px;--bvt:${px('bv_title', 60, 28, 120)}px;--bvp:${px('bv_text', 17, 12, 28)}px`;
  // Vista previa al compartir (WhatsApp, Facebook, X): usa la imagen SEO del admin (Ajustes → SEO).
  const base = String(res.locals.baseUrl || '').replace(/\/$/, '');
  const img = base && /^[\w.-]+$/.test(st.seo_image || '') ? `${base}/m/${st.seo_image}` : '';
  // Título, descripción, palabras clave y verificaciones: los mismos que se editan en admin → SEO y redes.
  const seo = JSON.stringify([st.seo_title, st.site_tagline, st.seo_keywords, st.google_verify, st.bing_verify, st.brand_color, TXT.map((t) => st[t[0]])]);
  if (!memo || memo.m !== m || memo.img !== img || memo.seo !== seo || memo.logo !== logo || memo.life !== life || memo.sizes !== sizes) {
    let html = fs.readFileSync(FILE, 'utf8');
    const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const ttl = esc(st.seo_title || (html.match(/<title>([^<]*)<\/title>/) || [])[1] || 'Cloubly'), dsc = esc(st.site_tagline || (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '');
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${ttl}</title>`).replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${dsc}">`);
    const ver = (k) => String(st[k] || '').replace(/[^\w.-]/g, '');
    const og = (st.seo_keywords ? `<meta name="keywords" content="${esc(st.seo_keywords)}">` : '') + (ver('google_verify') ? `<meta name="google-site-verification" content="${ver('google_verify')}">` : '') + (ver('bing_verify') ? `<meta name="msvalidate.01" content="${ver('bing_verify')}">` : '') + `<meta property="og:type" content="website"><meta property="og:locale" content="es_LA"><meta property="og:site_name" content="Cloubly"><meta property="og:title" content="${ttl}"><meta property="og:description" content="${dsc}">` +
      (base ? `<link rel="canonical" href="${esc(base)}/"><meta property="og:url" content="${esc(base)}/">` : '') +
      (img ? `<meta property="og:image" content="${esc(img)}"><meta property="og:image:alt" content="Cloubly y Cloubly Life"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(img)}">` : '<meta name="twitter:card" content="summary">');
    const escT = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    for (const [k, id, br] of TXT) {
      const v = String(st[k] || '').trim().slice(0, 160); if (!v) continue;
      const body = br ? v.split(/\r?\n/).map(escT).join('<br>') : escT(v);
      html = html.replace(new RegExp(`(<(?:h2|p|span)[^>]* id="${id}"[^>]*>)[^<]*(?:<br>[^<]*)*`), (m0, a) => a + body);
    }
    if (/^#[0-9a-fA-F]{6}$/.test(st.brand_color || '')) html = html.replace(/<meta name="theme-color" content="[^"]*">/, `<meta name="theme-color" content="${st.brand_color}">`);
    html = html.replace('</head>', `${og}<style>:root{${sizes}}</style>\n</head>`);
    if (logo && /^[\w.-]+$/.test(logo)) html = html.replace('id="logo"', `id="logo" data-src="/m/${logo}" data-w="${white}"`);
    if (life) html = html.replace('id="logo-life"', `id="logo-life" data-src="${life}"`);
    memo = { m, logo, life, sizes, img, seo, html, origin: life ? new URL(life).origin : '' };
  }
  // El logo de Life vive en otro sitio: solo esa dirección se agrega a las imágenes permitidas de esta página.
  const csp = res.get('Content-Security-Policy');
  if (csp && memo.origin) res.set('Content-Security-Policy', csp.replace("img-src 'self' data: blob:", `img-src 'self' data: blob: ${memo.origin}`));
  res.set('Cache-Control', 'no-cache').type('html').send(memo.html);
}
module.exports = { send };
