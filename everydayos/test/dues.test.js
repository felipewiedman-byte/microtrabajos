// Pruebas de lib/dues.js (validación, urgencia, proyección) y de que la vista renderiza.
const assert = require('assert');
const path = require('path');
const ejs = require('ejs');
const d = require('../lib/dues');

const ok = (m) => console.log('ok - ' + m);
// Validación
assert.strictEqual(d.parseForm({ title: '', dueDate: '2026-12-20' }).ok, false);
assert.strictEqual(d.parseForm({ title: 'x', dueDate: '2026-02-30' }).ok, false, 'fecha imposible');
assert.strictEqual(d.parseForm({ title: 'x', dueDate: '2026-12-20', amount: 'abc' }).ok, false);
const p = d.parseForm({ title: ' SOAT ', dueDate: '2026-12-20', amount: '$ 450.000', payUrl: 'javascript:alert(1)', recurrence: 'yearly', remindDays: '99', category: 'Inventada' });
assert.ok(p.ok); assert.strictEqual(p.value.title, 'SOAT'); assert.strictEqual(p.value.amount, 450000);
assert.strictEqual(p.value.payUrl, null, 'rechaza javascript:'); assert.strictEqual(p.value.remindDays, 30, 'tope de días');
assert.strictEqual(p.value.category, 'Otro', 'categoría desconocida'); assert.strictEqual(p.value.recurrence, 'yearly');
assert.strictEqual(d.safeUrl('https://www.epm.com.co/pagos').startsWith('https://'), true);
assert.strictEqual(d.safeUrl('ftp://x.com'), null);
ok('dues: validación del formulario, montos en formato colombiano y enlaces seguros');
// Urgencia
assert.strictEqual(d.dueLabel('2026-12-06', '2026-12-06'), 'Vence hoy');
assert.strictEqual(d.dueLabel('2026-12-05', '2026-12-06'), 'Venció ayer');
assert.strictEqual(d.dueLabel('2026-12-09', '2026-12-06'), 'Vence en 3 días');
const rows = [
  { id: 1, title: 'Luz', due_date: '2026-12-03', amount: 100, recurrence: 'monthly', is_paid: 0 },
  { id: 2, title: 'SOAT', due_date: '2027-03-10', amount: 500, recurrence: 'yearly', is_paid: 0 },
  { id: 3, title: 'Agua', due_date: '2026-12-07', amount: 50, recurrence: 'none', is_paid: 0 },
  { id: 4, title: 'Pagada', due_date: '2026-11-01', amount: 10, recurrence: 'none', is_paid: 1, paid_at: '2026-12-02' },
];
const c = d.classify(rows, '2026-12-06');
assert.strictEqual(c.groups.overdue.length, 1); assert.strictEqual(c.groups.week.length, 1); assert.strictEqual(c.groups.later.length, 1);
assert.strictEqual(c.kpis.toPayMonth, 150); assert.strictEqual(c.kpis.paidMonth, 1);
ok('dues: clasificación por urgencia y totales');
// Proyección
const pr = d.projectMonths(rows, '2026-12-06', 6);
assert.strictEqual(pr.length, 6); assert.strictEqual(pr[0].total, 150, 'dic: Luz vencida + Agua');
assert.strictEqual(pr[1].total, 100, 'ene: solo Luz mensual'); assert.strictEqual(pr[3].total, 600, 'mar: Luz + SOAT anual');
ok('dues: proyección de 6 meses con repeticiones');
// Vista
(async () => {
  const view = d.classify(rows, '2026-12-06');
  const base = { safeJson: require('../lib/security').safeJson, user: { name: 'Ana' }, flash: null, error: null, today: '2026-12-06', categories: d.CATEGORIES, total: rows.length, projection: pr, daysBetween: d.daysBetween };
  const opt = { views: [path.join(__dirname, '..', 'views')] };
  const html = await ejs.renderFile(path.join(__dirname, '..', 'views', 'vencimientos.ejs'), Object.assign({ view }, base), opt);
  assert.ok(html.includes('Venció hace 3 días') && html.includes('Luz'));
  assert.ok(!/href="javascript:/i.test(html));
  await ejs.renderFile(path.join(__dirname, '..', 'views', 'vencimientos.ejs'), Object.assign({}, base, { total: 0, view: d.classify([], '2026-12-06'), projection: d.projectMonths([], '2026-12-06') }), opt);
  ok('vencimientos.ejs renderiza (con datos y vacío)');
})().catch((e) => { console.log('FALLÓ: ' + e.message); process.exit(1); });
