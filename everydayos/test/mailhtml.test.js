// Correo con diseño: estructura, logo, botón, y que lo que escriben los usuarios nunca se convierta en HTML.
const assert = require('assert'), M = require('../lib/mailhtml'), N = require('../lib/nudge');
let failed = 0;
const check = (n, f) => { try { f(); console.log('ok - ' + n); } catch (e) { failed++; console.log('FAIL - ' + n + '\n  ' + e.message); } };
const text = N.build({ name: 'Ana', brandName: 'Cloubly Life', userId: 1, date: '2026-12-11', sections: [
  { cat: 'tareas', items: ['• Pagar <b>seguro</b>: venció hace 2 días.'] }, { cat: 'ahorro', items: ['• Viaje: llevas 9 días sin aportar.'] }] }).text;
check('estructura: encabezado con marca, títulos, lista, botón y pie', () => {
  const h = M.render({ brand: 'Cloubly Life', text, color: '#246bfd', siteUrl: 'https://life.cloubly.com', cta: { label: 'Abrir Cloubly Life', path: '/dashboard' } });
  assert.ok(h.startsWith('<!doctype html>') && h.includes('Cloubly Life'));
  assert.ok(h.includes('<h2') && h.includes('Tus pendientes') && h.includes('Tus metas de ahorro') && h.includes('<li'));
  assert.ok(h.includes('href="https://life.cloubly.com/dashboard"') && h.includes('https://life.cloubly.com/avisos'));
  assert.ok(!h.includes('— Cloubly Life</p>'), 'la firma no se repite');
});
check('logo: solo con https o ruta del sitio; si no, el nombre', () => {
  assert.ok(M.render({ brand: 'X', text: 'Hola', logoUrl: 'https://cdn.x.com/l.png' }).includes('<img src="https://cdn.x.com/l.png"'));
  assert.ok(M.render({ brand: 'X', text: 'Hola', logoUrl: '/m/l.png', siteUrl: 'https://x.com' }).includes('src="https://x.com/m/l.png"'));
  assert.ok(!M.render({ brand: 'X', text: 'Hola', logoUrl: 'javascript:alert(1)' }).includes('<img'));
});
check('seguridad: el texto de usuarios se escapa y el color no se inyecta', () => {
  const h = M.render({ brand: 'X<script>', text: 'Hola\n\n• <img src=x onerror=alert(1)>', color: 'red;}</style><script>x', logoUrl: 'https://a.com/"onerror="x' });
  assert.ok(!h.includes('<script>') && !h.includes('<img src=x') && !/onerror="x/.test(h) && h.includes('&lt;img'));
  assert.ok(h.includes('#246bfd') && !h.includes('red;}'));
});
check('sin sitio configurado no hay botón roto', () => assert.ok(!M.render({ brand: 'X', text: 'Hola', cta: { label: 'a', path: '/x' } }).includes('<a href="/x"')));
if (failed) { console.log('FALLAS: ' + failed); process.exit(1); }
console.log('Correo con diseño: todo en orden');
