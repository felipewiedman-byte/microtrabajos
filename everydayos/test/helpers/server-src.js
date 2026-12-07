'use strict';
// Código de las rutas de la app de usuarios: server.js + routes/*.js (las secciones se movieron a módulos).
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
module.exports = () => [path.join(ROOT, 'server.js'), ...fs.readdirSync(path.join(ROOT, 'routes')).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, 'routes', f))]
  .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
