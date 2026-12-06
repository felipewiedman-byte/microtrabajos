const assert = require('assert');
const h = require('../lib/health');
let fail = 0;
function t(n, f) { try { f(); console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + ': ' + e.message); } }
t('comida con cantidades', () => { const r = h.estimateMeal('2 huevos, arepa con queso y cafe'); assert.strictEqual(r.kcal, 601); });
t('comida desconocida da null', () => assert.strictEqual(h.estimateMeal('xyz qwerty').kcal, null));
t('comida genérica', () => assert.strictEqual(h.estimateMeal('almuerzo').kcal, 650));
t('correr 30 min a 70 kg', () => assert.strictEqual(h.estimateBurn('Correr', 30, 70).kcal, 343));
t('peso real cambia el cálculo', () => assert.ok(h.estimateBurn('Correr', 30, 90).kcal > h.estimateBurn('Correr', 30, 60).kcal));
t('sin minutos no inventa', () => assert.strictEqual(h.estimateBurn('yoga', '', 70).kcal, null));
t('minutos en texto', () => assert.strictEqual(h.parseMinutes('1 hora 30 min'), 90));
if (fail) { console.log(fail + ' FAIL'); process.exit(1); }
