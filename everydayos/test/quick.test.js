// Captura rápida: frases habladas -> movimiento. Lógica pura, sin base de datos.
const assert = require('assert');
const { parseQuick: p } = require('../lib/quick');
const T = '2026-12-08';
let fail = 0;
const t = (n, f) => { try { f(); console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + ': ' + e.message); } };
const eq = (txt, exp) => { const r = p(txt, T); assert.ok(r.ok, txt + ' no se entendió'); Object.keys(exp).forEach((k) => assert.strictEqual(r[k], exp[k], `${txt}: ${k} = ${r[k]}`)); };

t('"18 mil" son 18.000 y almuerzo es Comida', () => eq('almuerzo 18 mil', { type: 'gasto', amount: 18000, category: 'Comida', date: T }));
t('separador de miles y "ayer"', () => eq('ayer taxi 12.500', { amount: 12500, category: 'Transporte', date: '2026-12-07' }));
t('ingresos se reconocen por el verbo', () => eq('me pagaron 2 millones', { type: 'ingreso', amount: 2000000 }));
t('sueldo es Salario', () => eq('sueldo 3.500.000', { type: 'ingreso', category: 'Salario', amount: 3500000 }));
t('con varios números gana el monto, no la cantidad', () => eq('2 cafes 8000', { amount: 8000, category: 'Comida' }));
t('símbolo $ y "gasté"', () => eq('gasté $45.000 en mercado', { amount: 45000, category: 'Mercado', description: 'Mercado' }));
t('"hace 3 días" y k', () => eq('hace 3 dias gasolina 60k', { amount: 60000, date: '2026-12-05', category: 'Transporte' }));
t('fecha dd/mm no se confunde con el monto', () => eq('05/12 netflix 40000', { amount: 40000, date: '2026-12-05', category: 'Entretenimiento' }));
t('decimales con "millones"', () => eq('pagué arriendo 1.2 millones', { amount: 1200000, category: 'Arriendo' }));
t('categoría desconocida se marca para que el usuario elija', () => eq('xyz 5000', { category: 'Otros', guessed: true }));
t('sin monto no inventa nada', () => { assert.strictEqual(p('hola', T).ok, false); assert.strictEqual(p('', T).ok, false); assert.strictEqual(p('almuerzo', T).ok, false); });
t('un monto absurdo se rechaza', () => assert.strictEqual(p('compra 99999999999999', T).ok, false));
t('una fecha futura se ignora (queda hoy)', () => eq('cine 30/12 20 mil', { amount: 20000, date: T }));
t('"todos los meses" marca el movimiento como fijo y no ensucia la descripción', () => eq('arriendo 800 mil todos los meses', { amount: 800000, category: 'Arriendo', monthly: true, description: 'Arriendo' }));
t('sin esa frase no es fijo', () => eq('almuerzo 18 mil', { monthly: false }));
t('texto largo o raro no rompe', () => { const r = p('x'.repeat(500) + ' 100', T); assert.ok(r.ok === true || r.ok === false); });
console.log(fail ? `\n${fail} FAIL` : '\nCaptura rápida: todo en orden');
process.exit(fail ? 1 : 0);
