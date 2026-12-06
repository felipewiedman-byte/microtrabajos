// Pruebas del parser de entrada rápida (Telegram) y de la vista.
const assert = require('assert');
const { parseMessage: p } = require('../lib/quick');
const T = '2026-12-06';
const ok = (m) => console.log('ok - ' + m);
const eq = (m, exp) => { const r = p(m, T); Object.keys(exp).forEach((k) => assert.strictEqual(r[k], exp[k], `${m} → ${k}: ${r[k]}`)); };

eq('almuerzo 18000', { kind: 'movimiento', type: 'gasto', amount: 18000, category: 'Comida' });
eq('gasto 18.000 taxi', { amount: 18000, category: 'Transporte' });
eq('cafe 5k', { amount: 5000 });
eq('pague 85000 la luz', { category: 'Servicios' });
eq('+500000 salario', { type: 'ingreso', amount: 500000, category: 'Salario' });
eq('ingreso 1.200.000 sueldo', { type: 'ingreso', amount: 1200000 });
eq('tarea llamar al banco mañana', { kind: 'tarea', title: 'llamar al banco', due: '2026-12-07' });
eq('tarea comprar pan', { kind: 'tarea', due: null });
eq('tarea', { kind: 'unknown' });
eq('hola', { kind: 'unknown' });
eq('/start ABC123', { kind: 'vincular', code: 'ABC123' });
eq('/vincular abc 123', { kind: 'vincular', code: 'ABC' });
eq('/ayuda', { kind: 'ayuda' }); eq('hoy', { kind: 'hoy' }); eq('facturas', { kind: 'facturas' });
eq('gasto 0 nada', { kind: 'unknown' });
assert.strictEqual(p('x'.repeat(5000) + ' 100', T).kind !== undefined, true);
ok('quick: parser entiende gastos, ingresos, tareas, comandos y rechaza lo ambiguo');

// Asistente de datos: detección de intención (pura).
const { intent } = require('../lib/insights');
const it = (q) => intent(q, T);
assert.strictEqual(it('¿Cuánto gasté este mes en comida?').kind, 'gastos');
assert.strictEqual(it('cuanto gaste la semana pasada').range.from, '2026-11-23');
assert.strictEqual(it('cuanto gaste el mes pasado').range.to, '2026-11-30');
assert.strictEqual(it('¿Qué facturas tengo pendientes?').kind, 'facturas');
assert.strictEqual(it('que tareas tengo para hoy').today, true);
assert.strictEqual(it('cuanto he ahorrado').kind, 'balance');
assert.strictEqual(it('como registro un gasto'), null, 'las preguntas de ayuda siguen yendo a la guía');
assert.strictEqual(it('hola'), null);
ok('insights: intención de preguntas sobre datos y fechas relativas');
assert.strictEqual(it('como van mis metas de ahorro').kind, 'metas');
ok('insights: preguntas sobre metas de ahorro');
