// Config del CSS de Tailwind compilado (public/css/tw.css). Tras añadir clases nuevas en vistas o JS:
//   npm install && npm run build:css   y subir public/css/tw.css
module.exports = {
  content: ['./views/**/*.ejs', './admin/views/**/*.ejs', './public/js/*.js', './lib/*.js', './server.js'],
  theme: { extend: { fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui'] } } },
  plugins: [],
};
