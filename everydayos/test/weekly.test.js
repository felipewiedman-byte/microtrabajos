// Pruebas del resumen semanal: conclusiones solo con datos reales, comparaciones y vista.
const assert = require('assert');
const path = require('path');
const ejs = require('ejs');
const w = require('../lib/weekly');
const ok = (m) => console.log('ok - ' + m);
const today = '2026-12-06'; // semana actual: 2026-11-30 .. 2026-12-06; anterior: 11-23 .. 11-29
const empty = { tasks: [], overdueTasks: 0, habits: [], tx: [], dues: [], study: [], health: [] };

const e = w.analyze(empty, today);
assert.strictEqual(e.hasData, false); assert.strictEqual(e.notes.length, 0, 'sin datos no inventa conclusiones');
ok('weekly: sin datos no genera conclusiones');

const raw = Object.assign({}, empty, {
  tx: [
    { type: 'gasto', amount: 150000, category: 'Mercado', tx_date: '2026-12-02' },
    { type: 'gasto', amount: 50000, category: 'Ocio', tx_date: '2026-12-04' },
    { type: 'gasto', amount: 100000, category: 'Mercado', tx_date: '2026-11-25' },
    { type: 'ingreso', amount: 1000000, category: 'Salario', tx_date: '2026-12-01' },
  ],
  habits: ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-11-24'].map((d) => ({ item_date: d })),
  tasks: [{ is_done: 1, due_date: '2026-12-01' }, { is_done: 0, due_date: '2026-12-05' }, { is_done: 1, due_date: '2026-11-20' }],
  overdueTasks: 2,
  dues: [{ title: 'Luz', amount: 85000, due_date: '2026-12-03', is_paid: 0 }, { title: 'SOAT', amount: 450000, due_date: '2026-12-10', is_paid: 0 }],
  study: [{ session_date: '2026-12-02', minutes: 90 }, { session_date: '2026-11-25', minutes: 60 }],
  health: [{ log_date: '2026-12-02', sleep_hours: 6 }, { log_date: '2026-12-03', sleep_hours: 5.5 }],
});
const a = w.analyze(raw, today);
assert.strictEqual(a.kpis.spend, 200000); assert.strictEqual(a.kpis.spendChange, 100, 'gasto +100% vs semana anterior');
assert.strictEqual(a.kpis.habitDays, 5); assert.strictEqual(a.kpis.tasksTotal, 2); assert.strictEqual(a.kpis.tasksDone, 1);
assert.strictEqual(a.kpis.duesOverdue, 1); assert.strictEqual(a.kpis.duesNext7, 1); assert.strictEqual(a.kpis.studyMinutes, 90);
assert.deepStrictEqual(a.series.spend, [0, 0, 150000, 0, 50000, 0, 0]);
const txt = a.notes.map((n) => n.text).join(' | ');
assert.ok(/100% más/.test(txt) && /Mercado/.test(txt) && /75%/.test(txt), 'categoría top con su porcentaje');
assert.ok(/1 factura vencida/.test(txt) && /Esta semana vencen 1 factura/.test(txt));
assert.ok(/5 de 7 días/.test(txt) && /atrasadas/.test(txt) && /5,8 h/.test(txt));
assert.ok(a.notes.some((n) => n.tone === 'warn'));
assert.ok(w.toText('Ana', a).includes('Tu semana'));
ok('weekly: comparación con la semana anterior, categoría principal, facturas, hábitos, estudio y sueño');

(async () => {
  const opt = { views: [path.join(__dirname, '..', 'views')] };
  const base = { safeJson: require('../lib/security').safeJson, user: { name: 'Ana' }, flash: null, weeklyEmail: false, smtpOk: false };
  const h1 = await ejs.renderFile(path.join(__dirname, '..', 'views', 'resumen.ejs'), Object.assign({ summary: a }, base), opt);
  assert.ok(h1.includes('Lo que notamos') && h1.includes('Mercado'));
  await ejs.renderFile(path.join(__dirname, '..', 'views', 'resumen.ejs'), Object.assign({ summary: e }, base, { weeklyEmail: true, smtpOk: true }), opt);
  ok('resumen.ejs renderiza (con datos y vacío)');
})().catch((err) => { console.log('FALLÓ: ' + err.message); process.exit(1); });
