// Movimientos fijos: fechas pendientes (lógica pura) y el trabajo diario contra la base de datos real.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const assert = require('assert');
const { dueDates, processRecurring } = require('../lib/recurring');
let fail = 0;
const t = async (n, f) => { try { await f(); console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + ': ' + e.message); } };

(async () => {
  await t('el día elegido de este mes aún no llega: no hay nada que crear', () => assert.deepStrictEqual(dueDates(20, '2026-12-09', '2026-12-10'), []));
  await t('llega el día: se crea una vez', () => assert.deepStrictEqual(dueDates(10, '2026-12-09', '2026-12-10'), ['2026-12-10']));
  await t('ya se creó hoy: no se repite', () => assert.deepStrictEqual(dueDates(10, '2026-12-10', '2026-12-10'), []));
  await t('día 31 en un mes corto cae el último día', () => assert.deepStrictEqual(dueDates(31, '2027-01-31', '2027-02-28'), ['2027-02-28']));
  await t('año bisiesto: 29 de febrero', () => assert.deepStrictEqual(dueDates(30, '2028-01-30', '2028-02-29'), ['2028-02-29']));
  await t('si el servidor estuvo apagado se ponen al día, mes a mes', () => assert.deepStrictEqual(dueDates(5, '2026-09-05', '2026-12-10'), ['2026-10-05', '2026-11-05', '2026-12-05']));
  await t('cambio de año', () => assert.deepStrictEqual(dueDates(15, '2026-12-15', '2027-01-16'), ['2027-01-15']));
  await t('tope de 12 meses de atraso', () => assert.strictEqual(dueDates(1, '2020-01-01', '2026-12-10').length, 12));

  const db = require('../lib/db');
  await db.migrate();
  const ins = await db.query("INSERT INTO users (name, email, password_hash) VALUES ('Fijos', ?, 'x')", ['fijos' + Date.now() + '@ejemplo.com']);
  const uid = ins.insertId;
  try {
    const mk = (day, last) => db.query("INSERT INTO recurring_tx (user_id, type, amount, category, description, day_of_month, last_run) VALUES (?, 'gasto', 800000, 'Arriendo', 'Arriendo', ?, ?)", [uid, day, last]).then((r) => r.insertId);
    const id = await mk(5, '2026-10-05');
    await t('el trabajo crea los meses pendientes y marca el movimiento como automático', async () => {
      const n = await processRecurring(db, '2026-12-10');
      assert.strictEqual(n, 2);
      const rows = await db.query('SELECT tx_date, recurring_id, type, amount FROM transactions WHERE user_id = ? ORDER BY tx_date', [uid]);
      assert.deepStrictEqual(rows.map((r) => String(r.tx_date).slice(0, 10)), ['2026-11-05', '2026-12-05']);
      assert.ok(rows.every((r) => r.recurring_id === id && r.type === 'gasto' && Number(r.amount) === 800000));
    });
    await t('repetir el trabajo no duplica nada', async () => {
      assert.strictEqual(await processRecurring(db, '2026-12-10'), 0);
      await db.query('UPDATE recurring_tx SET last_run = ? WHERE id = ?', ['2026-10-05', id]); // aunque se perdiera la marca
      assert.strictEqual(await processRecurring(db, '2026-12-10'), 0);
      const [r] = await db.query('SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?', [uid]);
      assert.strictEqual(Number(r.n), 2);
    });
    await t('un fijo en pausa no crea nada', async () => {
      const p = await mk(1, '2026-09-01'); await db.query('UPDATE recurring_tx SET active = 0 WHERE id = ?', [p]);
      assert.strictEqual(await processRecurring(db, '2026-12-10'), 0);
    });
  } finally { await db.query('DELETE FROM users WHERE id = ?', [uid]); }
  console.log(fail ? `\n${fail} FAIL` : '\nFijos: todo en orden');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
