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
const packs = require('../lib/packs');
t('plan quema: minutos alcanzan la meta', () => { const pk = packs.get('quema-calorias-14'); const d = pk.day(1, { kcal: 300, kg: 70 }); const b = h.estimateBurn(d.activity, d.minutes, 70).kcal; assert.ok(b >= 270 && b <= 340, 'kcal ' + b); });
t('planes nuevos tienen 14/30/28 días y día 1 válido', () => { [['quema-calorias-14', 14], ['control-calorias-30', 30], ['hiit-quema-grasa-4-semanas', 28]].forEach(([k, n]) => { const pk = packs.get(k); assert.strictEqual(pk.days, n); assert.ok(pk.day(1, packs.resolveParams(pk, {})).title); }); });
t('todos los planes generan cada día sin error', () => { packs.PACKS.forEach((pk) => { const q = packs.resolveParams(pk, {}); for (let n = 1; n <= pk.days; n++) { const d = pk.day(n, q); assert.ok(d && d.title && d.detail, pk.key + ' día ' + n); } }); });
t('claves de planes únicas', () => assert.strictEqual(new Set(packs.PACKS.map((p) => p.key)).size, packs.PACKS.length));
t('un número sin unidad no cuenta como minutos', () => { assert.strictEqual(h.estimateBurn('Rutina de fuerza 3 días principiantes', null, 70).kcal, null); assert.strictEqual(h.parseMinutes('4 series de 10'), 0); });
t('"30 minutos" en el título sí cuenta', () => assert.strictEqual(h.estimateBurn('Correr 30 Minutos', null, 70).kcal, 343));
const coach = require('../lib/coach');
const P = (k, free) => ({ id: k.length, title: k, pack_key: k, price_cents: free ? 0 : 790000, is_free: free ? 1 : 0 });
const ALL = packs.PACKS.map((p) => P(p.key, p.priceCop === 0));
t('coach: gasta casi todo -> auditoría primero, con cifras reales', () => { const r = coach.recommend({ income: 2000000, expense: 1900000, topCategories: [{ category: 'Mercado', total: 700000 }], habitStreak: 3, hasFitness: true, hasGoals: true, hasDebts: false }, ALL); assert.strictEqual(r[0].key, 'auditoria-gastos-14'); assert.ok(/1\.900\.000/.test(r[0].reason)); });
t('coach: con deudas, ordenar deudas va primero', () => assert.strictEqual(coach.recommend({ income: 1, expense: 0, topCategories: [], habitStreak: 1, hasFitness: true, hasGoals: true, hasDebts: true }, ALL)[0].key, 'ordena-tus-deudas-90'));
t('coach: máximo 3, sin repetidos y solo planes disponibles', () => { const r = coach.recommend({ income: 3000000, expense: 1000000, topCategories: [{ category: 'Comida', total: 300000 }], habitStreak: 0, hasFitness: false, hasGoals: false, hasDebts: false }, ALL); assert.ok(r.length === 3 && new Set(r.map((x) => x.key)).size === 3); assert.deepStrictEqual(coach.recommend({ income: 3000000, expense: 1000000, topCategories: [], habitStreak: 0, hasFitness: false, hasGoals: false, hasDebts: false }, []), []); });
t('coach: cuentas nuevas reciben objetivos para elegir', () => assert.ok(coach.starterGoals(ALL).length >= 4));
if (fail) { console.log(fail + ' FAIL'); process.exit(1); }
