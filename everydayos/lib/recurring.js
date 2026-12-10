'use strict';
// Movimientos fijos (sueldo, arriendo, suscripciones): se registran solos el día que tocan.
// dueDates es lógica pura y se prueba sola; processRecurring la aplica a la base de datos.

const D = require('./dates');

const lastDayOf = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1-12
const pad = (n) => String(n).padStart(2, '0');

/**
 * Fechas pendientes de un fijo: todas las ocurrencias posteriores a lastRun y hasta hoy (inclusive).
 * Un día 31 en un mes corto cae el último día de ese mes. Si el servidor estuvo apagado, se ponen al día (máx. 12).
 */
function dueDates(dayOfMonth, lastRun, today) {
  const day = Math.min(31, Math.max(1, Number(dayOfMonth) || 1));
  const from = lastRun || D.addDays(today, -1);
  let [y, m] = from.slice(0, 7).split('-').map(Number);
  const [ty, tm] = today.slice(0, 7).split('-').map(Number);
  const out = [];
  while ((y < ty || (y === ty && m <= tm)) && out.length < 12) {
    const d = `${y}-${pad(m)}-${pad(Math.min(day, lastDayOf(y, m)))}`;
    if (d > from && d <= today) out.push(d);
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

// Crea los movimientos que toquen. Seguro de repetir: el índice único evita duplicar el mismo fijo el mismo día.
async function processRecurring(db, today) {
  const rows = await db.query('SELECT id, user_id, type, amount, category, description, day_of_month, last_run FROM recurring_tx WHERE active = 1 AND (last_run IS NULL OR last_run < ?) LIMIT 500', [today]);
  let created = 0;
  for (const r of rows) {
    const lr = r.last_run ? String(r.last_run).slice(0, 10) : null; // la conexión devuelve las fechas como texto
    const dates = dueDates(r.day_of_month, lr, today);
    for (const d of dates) {
      const res = await db.query(
        `INSERT INTO transactions (user_id, type, amount, category, description, tx_date, recurring_id)
         SELECT ?, ?, ?, ?, ?, ?, ? FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM transactions WHERE recurring_id = ? AND tx_date = ?)`,
        [r.user_id, r.type, r.amount, r.category, r.description, d, r.id, r.id, d]);
      created += res.affectedRows || 0;
    }
    await db.query('UPDATE recurring_tx SET last_run = ? WHERE id = ?', [today, r.id]);
  }
  return created;
}

module.exports = { dueDates, processRecurring };
