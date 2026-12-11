const assert = require('assert');
const packs = require('../lib/packs');
const ok = (m) => console.log('ok - ' + m);
assert.ok(packs.PACKS.length >= 14);
const keys = new Set();
for (const pk of packs.PACKS) {
  assert.ok(!keys.has(pk.key), 'clave repetida ' + pk.key); keys.add(pk.key);
  assert.ok(['finanzas', 'fitness', 'habitos', 'estudios', 'nutricion', 'hogar', 'trabajo', 'viajes', 'objetivos'].includes(pk.type), pk.key + ' tipo');
  assert.ok(pk.days >= 14 && pk.title && pk.tagline && pk.description && pk.section, pk.key + ' campos');
  const p = packs.resolveParams(pk, {});
  let total = 0;
  for (let n = 1; n <= pk.days; n++) {
    const d = pk.day(n, p);
    assert.ok(d && d.title && d.detail && !/undefined|NaN|\[object/.test(d.title + d.detail), `${pk.key} día ${n}: ${JSON.stringify(d)}`);
    if (d.amount) { assert.ok(Number.isInteger(d.amount) && d.amount > 0); total += d.amount; }
  }
  if (pk.effect === 'deposit') {
    assert.ok(total > 0, pk.key + ' sin montos');
    assert.strictEqual(pk.goal(p).target, total, `${pk.key}: la meta (${pk.goal(p).target}) debe ser igual a la suma de abonos (${total})`);
  } else assert.strictEqual(total, 0, pk.key + ' no debe tener montos');
  if (pk.type === 'fitness') assert.ok(pk.day(1, p).detail.length > 20 && /salud|dolor|médico/i.test(pk.day(2, p).detail + pk.day(1, p).detail + pk.day(3, p).detail), pk.key + ' sin aviso de seguridad');
}
ok('packs: los ' + packs.PACKS.length + ' planes generan todos sus días sin errores y las metas suman exacto');
assert.strictEqual(packs.get('reto-ahorro-30').goal(packs.resolveParams(packs.get('reto-ahorro-30'), {})).target, 465000);
assert.strictEqual(packs.get('reto-52-semanas').goal({ base: 1000 }).target, 1378000);
assert.strictEqual(packs.resolveParams(packs.get('reto-ahorro-30'), { base: '999999999' }).base, 50000, 'tope máximo');
assert.strictEqual(packs.resolveParams(packs.get('reto-ahorro-30'), { base: '-5' }).base, 500, 'tope mínimo');
assert.strictEqual(packs.resolveParams(packs.get('reto-ahorro-30'), { base: 'abc' }).base, 1000, 'valor inválido usa el por defecto');
assert.strictEqual(packs.dayIndex('2026-12-06', '2026-12-06'), 1);
assert.strictEqual(packs.dayIndex('2026-12-06', '2026-12-10'), 5);
assert.ok(packs.dayIndex('2026-12-06', '2026-12-01') <= 0);
assert.ok(/Día 1/.test(packs.syllabus(packs.get('reto-ahorro-30'))));
ok('packs: topes de parámetros, índice de día y temario');

// Cada plan debe poder seguirse "al pie de la letra": cada día dice qué, cómo, cuándo, cuánto y cuándo está listo; sin pasos repetidos.
{
  let n = 0;
  for (const pk of packs.PACKS) {
    const q = packs.resolveParams(pk, {});
    const seen = new Set();
    for (let d = 1; d <= pk.days; d++) {
      const x = pk.day(d, q);
      if (x.rest) continue;
      if (pk.structured && pk.steps) { assert.ok(!seen.has(x.title), `${pk.key} repite el paso del día ${d}: ${x.title}`); seen.add(x.title); }
      if (pk.structured) assert.ok(/Cómo:/.test(x.detail) && /Cuándo:/.test(x.detail) && /(Cuánto tiempo|minutos|min)/.test(x.detail) && /Listo cuando:/.test(x.detail), `${pk.key} día ${d} no dice cómo/cuándo/cuánto/listo: ${x.detail.slice(0, 160)}`);
      n++;
    }
  }
  ok('packs: ' + n + ' días de plan, cada uno con qué, cómo, cuándo, cuánto y "listo cuando", sin pasos repetidos');
}
