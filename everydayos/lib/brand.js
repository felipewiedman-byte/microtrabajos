// Nombre de la marca: lo que el admin escribe en "Nombre del sitio" reemplaza "NEXORA" en todo lo que
// ve el usuario (páginas, textos de ayuda, respuestas JSON, correos y avisos). El nombre se limpia al
// leerlo (sin < > " ' ` \ &) para que sea seguro en HTML, atributos y cadenas de JavaScript.
const settings = require('./settings');
const DEFAULT = 'NEXORA';
let cache = { name: DEFAULT, at: 0 };

const clean = (n) => String(n || '').replace(/[<>"'`\\&\r\n\t]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
const apply = (text, name) => (name && name !== DEFAULT && typeof text === 'string' ? text.split(DEFAULT).join(name) : text);

async function getName() {
  if (Date.now() - cache.at < 15000) return cache.name;
  try { cache = { name: clean(await settings.getSetting('site_name')) || DEFAULT, at: Date.now() }; } catch { /* conserva el último nombre */ }
  return cache.name;
}

// Aplica el nombre a las vistas (res.render) y a las respuestas JSON (res.json) de cada petición.
function middleware() {
  return async (req, res, next) => {
    const name = await getName();
    res.locals.siteName = name;
    if (name === DEFAULT) return next();
    const render = res.render.bind(res);
    res.render = function (view, options, cb) {
      if (typeof options === 'function') { cb = options; options = undefined; }
      render(view, options, (err, html) => {
        if (err) return cb ? cb(err) : res.req.next(err);
        html = apply(html, name);
        return cb ? cb(null, html) : res.send(html);
      });
    };
    res.json = function (obj) { res.type('application/json'); return res.send(apply(JSON.stringify(obj), name)); };
    next();
  };
}

module.exports = { clean, apply, getName, middleware, DEFAULT };
