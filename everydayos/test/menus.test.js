// Menús con cantidades: cada día suma la meta de calorías (±14 %), sin textos rotos y con porciones razonables.
const assert = require('assert'), X = require('../lib/menus'), P = require('../lib/packs');
let failed = 0;
const check = (n, f) => { try { f(); console.log('ok - ' + n); } catch (e) { failed++; console.log('FAIL - ' + n + '\n  ' + e.message); } };
check('cada día suma la meta de calorías en todo el rango', () => {
  for (const k of [1200, 1400, 1600, 1800, 2000, 2200, 2500, 3000, 3500, 4000]) for (let n = 1; n <= 30; n++) {
    const d = X.day(n, k, [['d', 0.25], ['a', 0.35], ['m', 0.15], ['c', 0.25]]);
    assert.ok(Math.abs(d.total - k) / k <= 0.14, `${k} kcal día ${n}: suma ${d.total}`);
    assert.ok(!/NaN|undefined|\[object/.test(d.text), d.text);
  }
});
check('cada comida dice qué, cuánto y cómo', () => {
  Object.values(X.M).flat().forEach((t) => { const m = X.build(t, 500); assert.ok(m.text.length > 15 && m.how.length > 15 && m.kcal > 0, t.n); assert.ok(/\d/.test(m.text), t.n); });
});
check('los planes de comida entregan el menú completo y cambian cada día', () => {
  for (const k of ['control-calorias-30', 'menu-economico-14-dias', 'desayunos-saludables-14']) {
    const pk = P.get(k), q = P.resolveParams(pk, {});
    const a = pk.day(1, q).detail, b = pk.day(2, q).detail;
    assert.ok(/ g de | huevo|tazas?|tajada|arepa/.test(a) && /kcal/.test(a) && a !== b, k);
  }
  const c = P.get('control-calorias-30'), t1 = c.day(1, { kcal: 1500 }).detail, t2 = c.day(1, { kcal: 2800 }).detail;
  assert.notStrictEqual(t1, t2, 'las porciones cambian con la meta');
});
check('las calorías nunca superan lo razonable en una sola comida', () => {
  for (let n = 1; n <= 30; n++) X.day(n, 4000, [['d', 0.25], ['a', 0.35], ['m', 0.15], ['c', 0.25]]).meals.forEach((m) => assert.ok(m.kcal <= 1900, m.n + ' ' + m.kcal));
});
if (failed) { console.log('FALLAS: ' + failed); process.exit(1); }
console.log('Menús con cantidades: todo en orden');
