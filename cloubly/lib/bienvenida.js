// Página de bienvenida: entrega public/bienvenida.html con el logo que ya está configurado en el admin (Marca).
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '..', 'public', 'bienvenida.html');
let memo = null;
function send(res, st) {
  const logo = st.logo_dark || st.logo_light || '', white = st.logo_dark ? '0' : '1'; // sin logo para fondo oscuro, se tiñe de blanco
  const m = fs.statSync(FILE).mtimeMs;
  if (!memo || memo.m !== m || memo.logo !== logo) {
    const src = logo && /^[\w.-]+$/.test(logo) ? ` data-src="/m/${logo}" data-w="${white}"` : '';
    memo = { m, logo, html: fs.readFileSync(FILE, 'utf8').replace('id="logo"', 'id="logo"' + src) };
  }
  res.set('Cache-Control', 'no-cache').type('html').send(memo.html);
}
module.exports = { send };
