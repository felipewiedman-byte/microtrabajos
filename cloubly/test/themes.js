// Reglas de los temas: gratis vs. con función del plan, y color del precio.
const T = require('../lib/themes');
let pass = 0; const ok = (n, c, x) => { if (!c) { console.error('✗ ' + n, x ?? ''); process.exit(1); } pass++; };
ok('clásico y minimal son gratis', T.THEMES.clasico.free && T.THEMES.minimal.free);
ok('luxury, glass, oscuro y vivo requieren el plan', !T.THEMES.luxury.free && !T.THEMES.glass.free && !T.THEMES.oscuro.free && !T.THEMES.vivo.free);
ok('sin la función, un tema de pago vuelve a clásico', T.effective({ theme: 'oscuro' }, false) === 'clasico');
ok('con la función se aplica', T.effective({ theme: 'oscuro' }, true) === 'oscuro');
ok('un tema gratis se conserva sin la función', T.effective({ theme: 'minimal' }, false) === 'minimal');
ok('tema desconocido o vacío = clásico', T.effective({ theme: 'x' }, true) === 'clasico' && T.effective({}, true) === 'clasico');
ok('color del precio: solo con la función y hex válido', T.priceColor({ price_color: '#aabbcc' }, true) === '#aabbcc' && T.priceColor({ price_color: '#aabbcc' }, false) === '' && T.priceColor({ price_color: 'red' }, true) === '' && T.priceColor({ price_color: '' }, true) === '');
console.log(`✔ ${pass} comprobaciones de temas`);
