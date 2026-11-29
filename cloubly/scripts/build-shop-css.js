// Genera public/css/app-shop.css: solo la parte de app.css que usan las páginas públicas de la tienda
// (tienda, pedido, cita, reseña, gracias). app.css trae también el panel, el administrador y la portada,
// que un cliente de una tienda nunca ve (en la tienda solo se usa ~6 %).
// Criterio conservador: una regla se conserva si cada clase/id de su selector aparece (o su prefijo, para clases
// armadas en JS como "st-"+estado) en las vistas, partials o JS de esas páginas. Si dudas, se conserva.
// Uso (solo desarrollo, requiere `npm i postcss` fuera del proyecto):  NODE_PATH=<ruta> node scripts/build-shop-css.js
const fs = require('fs'), path = require('path');
const postcss = require('postcss');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['views/shop.ejs', 'views/cita.ejs', 'views/track.ejs', 'views/thanks.ejs', 'views/review.ejs', 'views/partials/head.ejs', 'views/partials/foot.ejs', 'views/partials/logo.ejs', 'views/partials/geo.ejs',
  'public/js/app.js', 'public/js/shop.js', 'public/js/cita.js', 'public/js/track.js', 'public/js/ticket.js'];
// Solo se leen los lugares donde pueden aparecer clases: atributos class/id de las vistas y cadenas de texto del JS
// (no identificadores ni textos corridos), para que palabras comunes como "side" o "plan" no mantengan reglas del panel.
const classy = (f) => {
  let t = ''; try { t = read(f); } catch { return ''; }
  if (f.endsWith('.ejs')) return [...t.matchAll(/\b(?:class|id|for|data-[\w-]+)\s*=\s*"([^"]*)"/g)].map((m) => m[1]).join(' ') + ' ' + [...t.matchAll(/<%[^%]*%>/g)].map((m) => m[0]).join(' ').match(/(['"])[\w -]+\1/g)?.join(' ');
  return [...t.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]).join(' ');
};
const corpus = files.map(classy).join('\n');
const words = new Set(corpus.match(/[A-Za-z_][\w-]*/g));
// Clase conocida: aparece como palabra completa, o su prefijo ("st-") aparece en JS/EJS para armarla (p. ej. 'st-' + estado).
const known = (name) => { if (words.has(name)) return true; for (let i = name.indexOf('-'); i > 0; i = name.indexOf('-', i + 1)) if (words.has(name.slice(0, i + 1))) return true; return false; };
const keepSel = (sel) => { const t = [...sel.matchAll(/[.#]([A-Za-z_][\w-]*)/g)].map((m) => m[1]); return t.every(known); };
const css = read('public/css/app.css'), tree = postcss.parse(css);
let kept = 0, dropped = 0;
tree.walkRules((r) => {
  if (r.parent && r.parent.type === 'atrule' && /keyframes$/i.test(r.parent.name)) return;
  const sels = r.selectors.filter(keepSel);
  if (!sels.length) { r.remove(); dropped++; } else { r.selectors = sels; kept++; }
});
tree.walkAtRules((a) => { if (a.nodes && !a.nodes.length) a.remove(); });
const head = '/* Generado por scripts/build-shop-css.js desde app.css: solo lo que usan las páginas públicas de la tienda. No editar a mano. */\n';
fs.writeFileSync(path.join(root, 'public/css/app-shop.css'), head + tree.toString().replace(/\n{2,}/g, '\n'));
console.log(`reglas conservadas ${kept}, descartadas ${dropped}`);
