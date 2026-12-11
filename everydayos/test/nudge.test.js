// Asistente que insiste: frases editables, rotación diaria y mensaje con lo de hoy y lo atrasado.
const assert = require('assert'), N = require('../lib/nudge');
let failed = 0;
const check = (n, f) => { try { f(); console.log('ok - ' + n); } catch (e) { failed++; console.log('FAIL - ' + n + '\n  ' + e.message); } };
check('frases: usa las del admin y, si no hay, las de ejemplo', () => {
  assert.deepStrictEqual(N.messages('Uno\n\n  Dos \r\nTres'), ['Uno', 'Dos', 'Tres']);
  assert.strictEqual(N.messages('').length, N.DEFAULT_MSGS.length); assert.ok(N.DEFAULT_MSGS.length >= 20);
});
check('la frase cambia cada día y por persona', () => {
  const l = N.messages(''); const a = N.pick(l, 1, '2026-12-11'), b = N.pick(l, 1, '2026-12-12');
  assert.notStrictEqual(a, b); assert.ok(l.includes(a));
  assert.strictEqual(N.pick(l, 1, '2026-12-11'), a);
});
check('mensaje: hoy + atrasado + frase, push corto', () => {
  const r = N.build({ name: 'Ana Pérez', brandName: 'Cloubly Life', msg: 'Hoy cuenta.', today: ['• Ahorro 30 (día 3 de 30): Guarda $3.000'], late: [{ title: 'Ahorro 30', n: 2 }] });
  assert.ok(r.push.length <= 180 && r.push.includes('Hola Ana') && r.push.includes('Hoy cuenta.'));
  assert.ok(r.text.includes('Guarda $3.000') && r.text.includes('llevas 2 días sin marcar') && r.text.includes('Cloubly Life'));
  assert.ok(r.subject.startsWith('Hoy te toca'));
});
check('solo atrasado: el asunto invita a retomar', () => {
  const r = N.build({ name: '', msg: 'x', today: [], late: [{ title: 'Plan', n: 1 }] });
  assert.strictEqual(r.subject, 'Retoma tu plan hoy'); assert.ok(r.text.includes('llevas 1 día sin marcar'));
});
if (failed) { console.log('FALLAS: ' + failed); process.exit(1); }
console.log('Asistente que insiste: todo en orden');
