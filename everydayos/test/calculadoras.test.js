// Calculadoras públicas: fórmulas verificadas de forma independiente + la página se dibuja con sus 5 formularios.
const assert = require('assert'), path = require('path'), ejs = require('ejs'), fs = require('fs');
const C = require('../public/lazy/calculadoras.js');
let failed = 0;
const check = (n, f) => { try { f(); console.log('ok - ' + n); } catch (e) { failed++; console.log('FAIL - ' + n + '\n  ' + e.message); } };
const near = (a, b, t = 0.02) => assert.ok(Math.abs(a - b) <= t, a + ' != ' + b);

check('crédito: la cuota deja el saldo en cero al último mes (simulación)', () => {
  const r = C.credito(20000000, 24, 48, 'ea'); let saldo = 20000000; const i = Math.pow(1.24, 1 / 12) - 1;
  for (let m = 0; m < 48; m++) saldo = saldo * (1 + i) - r.cuota;
  assert.ok(Math.abs(saldo) < 5, 'saldo final ' + saldo); near(r.total, r.cuota * 48, 0.01); near(r.intereses, r.total - 20000000, 0.01);
  near(C.credito(1200000, 0, 12, 'm').cuota, 100000); near(C.credito(1000000, 2, 1, 'm').cuota, 1020000);
});
check('ahorro: sin interés es suma simple; con interés crece más', () => {
  near(C.ahorro(1000000, 100000, 0, 10).saldo, 2000000);
  const a = C.ahorro(0, 300000, 10, 24); assert.ok(a.saldo > 7200000 && a.rendimiento > 0); near(a.aportado, 7200000);
});
check('IVA: sumar y quitar son inversos', () => {
  const s = C.iva(100000, 19, 'sumar'); near(s.total, 119000); near(s.iva, 19000);
  const q = C.iva(119000, 19, 'quitar'); near(q.base, 100000); near(q.iva, 19000);
});
check('prima y cesantías: salario x días / 360 e intereses del 12%', () => {
  near(C.prima(1800000, 180).prima, 900000);
  const c = C.cesantias(1800000, 360); near(c.cesantias, 1800000); near(c.intereses, 216000); near(c.total, 2016000);
  near(C.cesantias(1800000, 180).intereses, 1800000 / 2 * 180 * 0.12 / 360);
});
check('entradas inválidas devuelven null (nunca NaN ni negativos)', () => {
  assert.strictEqual(C.credito(-5, 10, 12, 'ea'), null); assert.strictEqual(C.credito(1000, 10, 0, 'ea'), null); assert.strictEqual(C.credito(NaN, 10, 12), null);
  assert.strictEqual(C.ahorro(0, 0, 5, 12), null); assert.strictEqual(C.iva(100, 500, 'sumar'), null); assert.strictEqual(C.prima(0, 100), null); assert.strictEqual(C.prima(1000, 400), null); assert.strictEqual(C.cesantias(1000, 0), null);
});
check('número escrito a la colombiana: "1.800.000" y "12,5"', () => { assert.strictEqual(C.num('1.800.000'), 1800000); assert.strictEqual(C.num('12,5'), 12.5); assert.ok(isNaN(C.num('abc'))); });
check('la página se dibuja con los 5 formularios, sin CDNs ni scripts en línea', () => {
  let html; ejs.renderFile(path.join(__dirname, '..', 'views', 'calculadoras.ejs'), {}, (e, h) => { if (e) throw e; html = h; });
  assert.strictEqual((html.match(/data-calc="/g) || []).length, 5); assert.ok(!/https?:\/\/(?!life\.)/.test(html.replace(/https?:\/\/(www\.)?life\.cloubly\.com/g, ''))); assert.ok(!/<script>[^<]/.test(html));
  assert.ok(fs.statSync(path.join(__dirname, '..', 'public/lazy/calculadoras.js')).size < 8 * 1024);
});
check('suscripciones: suma mensual y anual (lo anual se divide en 12) y categorías nuevas', () => {
  const D = require('../lib/dues');
  const r = D.subscriptions([{ id: 1, title: 'Netflix', category: 'Suscripciones', recurrence: 'monthly', amount: '30000', is_paid: 0 }, { id: 2, title: 'Dominio', category: 'Suscripciones', recurrence: 'yearly', amount: '120000', is_paid: 0 },
    { id: 3, title: 'Luz', category: 'Servicios públicos', recurrence: 'monthly', amount: '90000', is_paid: 0 }, { id: 4, title: 'Gym', category: 'Suscripciones', recurrence: 'none', amount: '50000', is_paid: 0 }]);
  assert.strictEqual(r.count, 2); assert.strictEqual(r.monthly, 40000); assert.strictEqual(r.yearly, 480000); assert.strictEqual(r.items[0].title, 'Netflix');
  assert.strictEqual(D.subscriptions([]).count, 0);
  assert.ok(D.CATEGORIES.some((c) => /^Vehículo/.test(c)) && D.CATEGORIES.includes('Garantía') && D.CATEGORIES.every((c) => c.length <= 40));
});
console.log(failed ? `\n${failed} fallaron` : '\nCalculadoras: todo en orden'); process.exit(failed ? 1 : 0);
