// Fase 3: fechas locales (sin UTC ni desbordes de mes), agregados SQL del dashboard, listas acotadas, PayPal por moneda.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const D = require('../lib/dates');

(async () => {
  await check('monthKey: el 31 de marzo, mes anterior = febrero (sin desborde)', () => {
    assert.strictEqual(D.monthKey(-1, '2026-03-31'), '2026-02');
    assert.strictEqual(D.monthKey(-1, '2026-05-31'), '2026-04');
    assert.strictEqual(D.monthKey(-1, '2026-01-15'), '2025-12');
    assert.strictEqual(D.monthKey(1, '2026-12-31'), '2027-01');
    assert.strictEqual(D.monthKey(-5, '2026-03-31'), '2025-10');
  });
  await check('nextMonthStart / monthStart: límites de mes para filtros por índice', () => {
    assert.strictEqual(D.nextMonthStart('2026-02'), '2026-03-01');
    assert.strictEqual(D.nextMonthStart('2026-12'), '2027-01-01');
    assert.strictEqual(D.monthStart('2026-02'), '2026-02-01');
  });
  await check('addDays, daysBetween, lastDays, mondayOf, weekdayIdx', () => {
    assert.strictEqual(D.addDays('2026-02-28', 1), '2026-03-01');
    assert.strictEqual(D.addDays('2024-02-28', 1), '2024-02-29');
    assert.strictEqual(D.daysBetween('2026-12-01', '2026-12-07'), 6);
    assert.deepStrictEqual(D.lastDays(3, '2026-03-01'), ['2026-02-27', '2026-02-28', '2026-03-01']);
    assert.strictEqual(D.mondayOf('2026-12-07'), '2026-12-07'); // lunes
    assert.strictEqual(D.mondayOf('2026-12-13'), '2026-12-07'); // domingo
    assert.strictEqual(D.weekdayIdx('2026-12-06'), 6);
  });
  await check('localToday usa el día LOCAL: a las 22:00 en Colombia sigue siendo el mismo día (no el siguiente en UTC)', () => {
    const out = execFileSync(process.execPath, ['-e', "const D=require('./lib/dates');console.log(D.localToday(new Date(2026,11,7,22,30)), D.weekdayIdx('2026-12-07'))"], { cwd: ROOT, env: { ...process.env, TZ: 'America/Bogota' } }).toString().trim();
    assert.strictEqual(out, '2026-12-07 0');
    const west = execFileSync(process.execPath, ['-e', "const D=require('./lib/dates');console.log(D.weekdayIdx('2026-12-07'), D.addDays('2026-03-08',1))"], { cwd: ROOT, env: { ...process.env, TZ: 'America/Los_Angeles' } }).toString().trim();
    assert.strictEqual(west, '0 2026-03-09');
  });
  await check('schedule.nextDateForWeekday: día de la semana correcto (0=domingo) sin depender de la zona', () => {
    const s = require('../lib/schedule');
    assert.strictEqual(s.nextDateForWeekday('2026-12-07', 1, 0), '2026-12-07');
    assert.strictEqual(s.nextDateForWeekday('2026-12-07', 0, 0), '2026-12-13');
    assert.strictEqual(s.nextDateForWeekday('2026-12-07', 1, 2), '2026-12-21');
  });
  await check('PayPal solo para monedas que admite (COP no)', () => {
    const p = require('../lib/payments');
    assert.strictEqual(p.paypalSupports('USD'), true);
    assert.strictEqual(p.paypalSupports('COP'), false);
  });
  await check('el código de usuario ya no calcula "hoy" ni meses con toISOString/setMonth (UTC y desbordes)', () => {
    for (const f of ['server.js', 'lib/stats.js', 'lib/schedule.js', ...fs.readdirSync(path.join(ROOT, 'routes')).map((x) => 'routes/' + x)]) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      assert.ok(!/new Date\(\)\.toISOString\(\)\.slice\(0, 1?0\)/.test(src), f + ' usa fecha UTC para hoy');
      assert.ok(!/setMonth\(/.test(src), f + ' usa setMonth');
    }
  });
  await check('listas pesadas acotadas: módulos, facturas y dashboard no traen todo el historial', () => {
    const src = require('./helpers/server-src')();
    assert.ok(/ORDER BY item_date IS NULL, item_date DESC, id DESC' \+ \(showAll \? '' : ' LIMIT 150'\)/.test(src), 'módulos sin LIMIT');
    assert.ok(/UNION ALL \(SELECT \* FROM dues WHERE user_id = \? AND is_paid = 1[^)]*LIMIT 100\)/.test(src), 'facturas pagadas sin LIMIT');
    const stats = fs.readFileSync(path.join(ROOT, 'lib/stats.js'), 'utf8');
    assert.ok(!/SELECT \* FROM transactions/.test(stats), 'dashboard trae todos los movimientos');
  });
  await check('estudios/salud/documentos/trabajo/nutricion: consultas acotadas', () => {
    const src = require('./helpers/server-src')();
    assert.ok(!/SELECT \* FROM study_sessions WHERE user_id = \? ORDER BY/.test(src), 'estudios trae todas las sesiones');
    assert.ok(/FROM medical_appointments WHERE user_id = \? AND appt_date >= \?[^']*LIMIT 50/.test(src), 'salud sin filtro de citas futuras');
    assert.ok(/folder_id IS NULL ORDER BY created_at DESC LIMIT 200/.test(src), 'documentos sin LIMIT');
    assert.ok(/module = 'trabajo' ORDER BY[^"]*LIMIT 300/.test(src), 'trabajo sin LIMIT');
    assert.ok(/FROM recipes WHERE user_id = \? ORDER BY created_at DESC LIMIT 200/.test(src), 'recetas sin LIMIT');
  });
  await check('getUserById: caché corta con invalidación al editar el perfil', () => {
    const a = fs.readFileSync(path.join(ROOT, 'lib/auth.js'), 'utf8'), pr = fs.readFileSync(path.join(ROOT, 'lib/profile.js'), 'utf8');
    assert.ok(/userCache/.test(a) && typeof require('../lib/auth').invalidateUser === 'function');
    assert.ok((pr.match(/invalidateUser\(/g) || []).length >= 3, 'el perfil debe invalidar la caché');
  });
  await check('planificador: lotes por clave y deudas filtradas en SQL', () => {
    const n = fs.readFileSync(path.join(ROOT, 'lib/notify.js'), 'utf8');
    assert.ok(/inBatches/.test(n) && /LEAST\(t\.pay_day/.test(n));
    assert.ok(!/DATE_FORMAT\(x\.pay_date/.test(n), 'consulta sin índice');
  });
  if (failed) { console.log(failed + ' prueba(s) de la fase 3 fallaron'); process.exit(1); }
  console.log('Fase 3: todo en orden');
})();
