// Fechas importantes: próxima ocurrencia (año bisiesto incluido), avisos solo en los días correctos y validación.
const assert = require('assert'), F = require('../lib/fechas');
let failed = 0;
const check = (n, f) => { try { f(); console.log('ok - ' + n); } catch (e) { failed++; console.log('FAIL - ' + n + '\n  ' + e.message); } };
const row = (o) => Object.assign({ title: 'X', kind: 'Otro', event_date: '2026-01-01', yearly: 0, remind_days: 3 }, o);
check('cada año: este año si no ha pasado y el próximo si ya pasó', () => {
  assert.strictEqual(F.next(row({ event_date: '1990-12-20', yearly: 1 }), '2026-12-11'), '2026-12-20');
  assert.strictEqual(F.next(row({ event_date: '1990-12-11', yearly: 1 }), '2026-12-11'), '2026-12-11');
  assert.strictEqual(F.next(row({ event_date: '1990-03-05', yearly: 1 }), '2026-12-11'), '2027-03-05');
});
check('29 de febrero cae el 28 en años no bisiestos', () => {
  assert.strictEqual(F.next(row({ event_date: '2000-02-29', yearly: 1 }), '2026-12-11'), '2027-02-28');
  assert.strictEqual(F.next(row({ event_date: '2000-02-29', yearly: 1 }), '2027-12-11'), '2028-02-29');
});
check('una sola vez: pasada no aparece', () => {
  assert.strictEqual(F.next(row({ event_date: '2026-12-01' }), '2026-12-11'), null);
  assert.strictEqual(F.next(row({ event_date: '2026-12-15' }), '2026-12-11'), '2026-12-15');
});
check('avisos: el día elegido, la víspera y el propio día; no los demás', () => {
  const r = (d) => [row({ title: 'Mamá', kind: 'Cumpleaños', event_date: '1970-' + d, yearly: 1, remind_days: 3 })];
  assert.deepStrictEqual(F.lines(r('12-14'), '2026-12-11'), ['• Mamá (cumple 56): es en 3 días.']);
  assert.deepStrictEqual(F.lines(r('12-12'), '2026-12-11'), ['• Mamá (cumple 56): es mañana.']);
  assert.deepStrictEqual(F.lines(r('12-11'), '2026-12-11'), ['• Mamá (cumple 56): es hoy.']);
  assert.deepStrictEqual(F.lines(r('12-13'), '2026-12-11'), []);
  assert.deepStrictEqual(F.lines(r('12-30'), '2026-12-11'), []);
});
check('validación: título, fecha, límites y pasado', () => {
  assert.ok(F.parse({ title: '', date: '2026-12-20' }, '2026-12-11').error);
  assert.ok(F.parse({ title: 'a', date: '2026-02-31' }, '2026-12-11').error);
  assert.ok(F.parse({ title: 'a', date: '2026-01-01' }, '2026-12-11').error);
  assert.ok(F.parse({ title: 'a', date: '2026-01-01', yearly: '1' }, '2026-12-11').value);
  assert.strictEqual(F.parse({ title: 'a', date: '2027-01-01', remindDays: '99' }, '2026-12-11').value.remindDays, 30);
  assert.strictEqual(F.parse({ title: 'a', date: '2027-01-01', kind: 'hack' }, '2026-12-11').value.kind, 'Otro');
});
if (failed) { console.log('FALLAS: ' + failed); process.exit(1); }
console.log('Fechas importantes: todo en orden');
