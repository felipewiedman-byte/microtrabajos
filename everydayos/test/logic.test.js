// Pruebas de la lógica de compras (lib/store.js) y horarios (lib/schedule.js)
// con la base de datos simulada: registra las consultas en vez de ejecutarlas.
const assert = require('assert');
const path = require('path');

const calls = [];
let nextId = 100;
let grantAffected = 1;
const fakeDb = {
  query: async (sql, params = []) => {
    calls.push({ sql, params });
    if (sql.startsWith('SELECT setting_value')) return []; // usa el valor por defecto
    if (sql.startsWith('INSERT IGNORE INTO purchases')) return { affectedRows: grantAffected, insertId: 1 };
    if (sql.startsWith('INSERT')) return { affectedRows: 1, insertId: nextId++ };
    return [];
  },
};
fakeDb.transaction = (fn) => fn(fakeDb.query); // la transacción real usa una sola conexión; aquí basta el mismo simulacro
const dbPath = require.resolve(path.join(__dirname, '..', 'lib', 'db'));
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };

const schedule = require('../lib/schedule');
const store = require('../lib/store');

const into = (table) => calls.filter((c) => c.sql.startsWith(`INSERT INTO ${table}`) || c.sql.startsWith(`INSERT IGNORE INTO ${table}`));
let passed = 0;
async function t(name, fn) {
  calls.length = 0; grantAffected = 1;
  try { await fn(); passed++; console.log('ok - ' + name); }
  catch (e) { console.error('FAIL - ' + name + '\n  ' + e.message); process.exit(1); }
}

const SCHEDULE = JSON.stringify([
  { weekday: 1, time: '07:00', exercises: 'Pecho y tríceps' },
  { weekday: 4, time: '18:30', exercises: 'Piernas' },
]);

(async () => {
  // ---------- schedule.parseSchedule ----------
  await t('parseSchedule: acepta una lista válida', () => {
    assert.strictEqual(schedule.parseSchedule(SCHEDULE).length, 2);
  });
  await t('parseSchedule: vacío, JSON inválido o no-array => []', () => {
    assert.deepStrictEqual(schedule.parseSchedule(null), []);
    assert.deepStrictEqual(schedule.parseSchedule('no es json'), []);
    assert.deepStrictEqual(schedule.parseSchedule('{"a":1}'), []);
  });
  await t('parseSchedule: descarta ítems sin hora o con día inválido', () => {
    const r = schedule.parseSchedule(JSON.stringify([{ weekday: 1 }, { time: '08:00', weekday: 'x' }, { weekday: 0, time: '09:00' }]));
    assert.strictEqual(r.length, 1);
    assert.strictEqual(r[0].time, '09:00');
  });

  // ---------- schedule.createRoutineEvents ----------
  await t('createRoutineEvents: sin horario no crea nada', async () => {
    assert.strictEqual(await schedule.createRoutineEvents(7, { title: 'X', schedule_json: null }), 0);
    assert.strictEqual(into('events').length, 0);
  });
  await t('createRoutineEvents: 16 eventos; un INSERT de recordatorios (push+email) por evento, sin recordatorios ya pasados', async () => {
    const n = await schedule.createRoutineEvents(7, { title: 'Rutina', schedule_json: SCHEDULE });
    assert.strictEqual(n, 16);
    assert.strictEqual(into('events').length, 16);
    const rem = into('reminders');
    assert.ok(rem.length >= 14 && rem.length <= 16, 'recordatorios: ' + rem.length);
    rem.forEach((c) => { assert.ok(c.sql.includes("'push'") && c.sql.includes("'email'")); });
  });
  await t('createRoutineEvents: cada evento cae en el día de la semana pedido, hoy o después', async () => {
    await schedule.createRoutineEvents(7, { title: 'Rutina', schedule_json: SCHEDULE }, 3);
    const today = require('../lib/dates').localToday();
    for (const c of into('events')) {
      const [uid, title, date, time] = c.params;
      assert.strictEqual(uid, 7);
      assert.strictEqual(title, 'Rutina');
      assert.ok(date >= today, 'fecha no puede ser pasada: ' + date);
      const wd = new Date(date + 'T12:00:00').getDay();
      assert.ok(wd === 1 || wd === 4, 'día inesperado ' + wd);
      assert.ok(/^\d{2}:\d{2}/.test(time));
    }
  });
  await t('createRoutineEvents: la hora HH:MM se conserva y el recordatorio usa fecha+hora', async () => {
    await schedule.createRoutineEvents(1, { title: 'R', schedule_json: SCHEDULE }, 1);
    const times = into('events').map((c) => c.params[3]).sort();
    assert.deepStrictEqual(times, ['07:00', '18:30']);
    assert.ok(into('reminders').every((c) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(c.params[3])));
  });

  // ---------- store.unlockProductContent ----------
  const P = (over) => ({ title: 'Producto', content_body: 'Contenido', schedule_json: null, finance_amount_cents: null, ...over });

  await t('fitness CON horario: crea eventos Y el ítem en Fitness (regresión)', async () => {
    await store.unlockProductContent(7, P({ type: 'fitness', title: 'Rutina pecho', schedule_json: SCHEDULE }));
    assert.strictEqual(into('events').length, 16);
    const items = into('module_items');
    assert.strictEqual(items.length, 1);
    assert.deepStrictEqual(items[0].params.slice(0, 3), [7, 'fitness', 'Rutina pecho']);
  });
  await t('fitness SIN horario: solo el ítem en Fitness', async () => {
    await store.unlockProductContent(7, P({ type: 'fitness' }));
    assert.strictEqual(into('events').length, 0);
    assert.strictEqual(into('module_items').length, 1);
  });
  await t('hogar/viajes/etc. también guardan el ítem del módulo', async () => {
    for (const type of ['hogar', 'viajes', 'objetivos', 'trabajo']) {
      calls.length = 0;
      await store.unlockProductContent(7, P({ type }));
      assert.strictEqual(into('module_items')[0].params[1], type);
    }
  });
  await t('ítem de módulo: las notas se truncan a 500 caracteres', async () => {
    await store.unlockProductContent(7, P({ type: 'fitness', content_body: 'a'.repeat(900) }));
    assert.strictEqual(into('module_items')[0].params[3].length, 500);
  });
  await t('nutricion: crea una receta', async () => {
    await store.unlockProductContent(7, P({ type: 'nutricion', title: 'Ensalada' }));
    assert.strictEqual(into('recipes').length, 1);
    assert.strictEqual(into('recipes')[0].params[1], 'Ensalada');
  });
  await t('estudios: crea curso y nota con el contenido (nota omitida si no hay contenido)', async () => {
    await store.unlockProductContent(7, P({ type: 'estudios' }));
    assert.strictEqual(into('courses').length, 1);
    assert.strictEqual(into('learning_notes').length, 1);
    calls.length = 0;
    await store.unlockProductContent(7, P({ type: 'estudios', content_body: '' }));
    assert.strictEqual(into('courses').length, 1);
    assert.strictEqual(into('learning_notes').length, 0);
  });
  await t('salud CON horario: eventos y no registro de salud', async () => {
    await store.unlockProductContent(7, P({ type: 'salud', schedule_json: SCHEDULE }));
    assert.strictEqual(into('events').length, 16);
    assert.strictEqual(into('health_logs').length, 0);
  });
  await t('salud SIN horario: registro de salud', async () => {
    await store.unlockProductContent(7, P({ type: 'salud' }));
    assert.strictEqual(into('health_logs').length, 1);
  });
  await t('finanzas con monto: crea la meta (presupuesto) con el monto en unidades', async () => {
    await store.unlockProductContent(7, P({ type: 'finanzas', title: 'Ahorro', finance_amount_cents: 150000 }));
    const b = into('budgets');
    assert.strictEqual(b.length, 1);
    assert.deepStrictEqual(b[0].params, [7, 'Ahorro', '1500.00']);
  });
  await t('finanzas sin monto y "otro": no crean nada', async () => {
    await store.unlockProductContent(7, P({ type: 'finanzas' }));
    await store.unlockProductContent(7, P({ type: 'otro' }));
    assert.strictEqual(calls.length, 0);
  });

  // ---------- store.grantPurchase ----------
  await t('grantPurchase: primera vez registra la compra y crea el contenido', async () => {
    const granted = await store.grantPurchase(7, { id: 5, ...P({ type: 'fitness' }) }, 9);
    assert.strictEqual(granted, true);
    assert.strictEqual(into('purchases').length, 1);
    assert.strictEqual(into('module_items').length, 1);
  });
  await t('grantPurchase: compra repetida (retorno + webhook) NO duplica el contenido', async () => {
    grantAffected = 0;
    const granted = await store.grantPurchase(7, { id: 5, ...P({ type: 'fitness' }) }, 9);
    assert.strictEqual(granted, false);
    assert.strictEqual(into('module_items').length, 0);
    assert.strictEqual(into('events').length, 0);
  });

  await t('backups R2: solo queda el último de los NUESTROS; lo demás no se toca', () => {
    const { staleKeys } = require('../scripts/upload-backup');
    const objs = [
      { Key: 'backups/nexora/everydayos_20261204_030000_0123456789abcdef.sql.gz.enc', LastModified: '2026-12-04T03:00:00Z' },
      { Key: 'backups/nexora/everydayos_20261206_030000_fedcba9876543210.sql.gz.enc', LastModified: '2026-12-06T03:00:00Z' },
      { Key: 'backups/nexora/everydayos_20261205_030000_aaaaaaaaaaaaaaaa.sql.gz.enc', LastModified: '2026-12-05T03:00:00Z' },
      { Key: 'backups/vitrina-2026-11-22.db', LastModified: '2026-11-22T04:30:00Z' },
      { Key: 'backups/nexora/notas-mias.txt', LastModified: '2026-01-01T00:00:00Z' },
      { Key: 'nexora/logo.png', LastModified: '2026-01-01T00:00:00Z' },
    ];
    assert.deepStrictEqual(staleKeys(objs, 1).sort(), [
      'backups/nexora/everydayos_20261204_030000_0123456789abcdef.sql.gz.enc',
      'backups/nexora/everydayos_20261205_030000_aaaaaaaaaaaaaaaa.sql.gz.enc',
    ]);
    assert.deepStrictEqual(staleKeys(objs.slice(1, 2), 1), []); // con uno solo, nunca lo borra
    assert.strictEqual(staleKeys(objs, 2).length, 1);
  });

  console.log(`Pruebas de lógica: ${passed} ok.`);
  process.exit(0);
})();
