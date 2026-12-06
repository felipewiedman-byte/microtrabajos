const assert = require('assert');
const d = require('../lib/debts');
const ok = (m) => console.log('ok - ' + m);
const T = '2026-12-06';
const v = d.parseDebt({ title: ' Tarjeta ', balance: '$ 5.000.000', installment: '400.000', rate: '24,5', payDay: '15', kind: 'Tarjeta de crédito' }, T).value;
assert.strictEqual(v.balance, 5000000); assert.strictEqual(v.installment, 400000); assert.strictEqual(v.rate, 24.5); assert.strictEqual(v.payDay, 15);
assert.ok(d.parseDebt({ title: '', balance: '1' }, T).error);
assert.ok(d.parseDebt({ title: 'x', balance: '-5' }, T).error);
assert.ok(d.parseDebt({ title: 'x', balance: '100', rate: '500' }, T).error);
assert.ok(d.parseDebt({ title: 'x', balance: '100', payDay: '32' }, T).error);
assert.ok(d.parsePayment({ amount: '0' }, T).error);
ok('debts: validación de deudas y abonos');
// sin interés: 1.200.000 en cuotas de 100.000 = 12 meses exactos
let p = d.project({ balance: 1200000, installment: 100000, rate: 0 }, T);
assert.strictEqual(p.status, 'ok'); assert.strictEqual(p.months, 12); assert.strictEqual(p.interest, 0); assert.strictEqual(p.payoff, '2027-12');
// con interés: tarda más y paga intereses
p = d.project({ balance: 1200000, installment: 100000, rate: 24 }, T);
assert.ok(p.months > 12 && p.months < 16 && p.interest > 0, 'con 24 % anual: ' + p.months + ' meses');
// cuota que no cubre el interés: nunca termina
p = d.project({ balance: 10000000, installment: 100000, rate: 36 }, T);
assert.strictEqual(p.status, 'never'); assert.ok(p.minimum > 100000);
assert.strictEqual(d.project({ balance: 500000, installment: null, rate: 0 }, T).status, 'nopayment');
assert.strictEqual(d.project({ balance: 0, installment: 100, rate: 0 }, T).status, 'paid');
ok('debts: proyección con y sin interés, cuota insuficiente y sin cuota');
const s = d.summarize([{ balance: 1200000, installment: 100000, rate: 0 }, { balance: 600000, installment: 100000, rate: 0 }, { balance: 0, installment: 50000 }], T);
assert.strictEqual(s.total, 1800000); assert.strictEqual(s.monthly, 200000); assert.strictEqual(s.free, '2027-12'); assert.strictEqual(s.unknown, false);
assert.strictEqual(d.summarize([{ balance: 100, installment: null }], T).free, null, 'sin cuota no se puede saber cuándo terminas');
const tl = d.timeline([{ balance: 1200000, installment: 100000, rate: 0 }, { balance: 600000, installment: 100000, rate: 0 }], T);
assert.strictEqual(tl[0].v, 1800000); assert.strictEqual(tl[6].v, 600000, 'a los 6 meses una ya se pagó'); assert.strictEqual(tl[tl.length - 1].v, 0);
ok('debts: resumen total, fecha libre de deudas y línea de tiempo');
