const db = require('./db');
const settings = require('./settings');

// Un producto tipo "rutina" puede traer schedule_json: una lista de
// { weekday: 0-6 (0=domingo), time: 'HH:MM', exercises: 'texto' }.
// Al comprarlo, en vez de una sola nota de texto, se crean eventos reales
// en el Calendario del usuario, uno por cada día/hora programado, repetidos
// varias semanas hacia adelante, más un recordatorio para cada uno.

function parseSchedule(json) {
  if (!json) return [];
  try {
    const s = JSON.parse(json);
    return Array.isArray(s) ? s.filter((it) => it && it.time && Number.isInteger(Number(it.weekday))) : [];
  } catch {
    return [];
  }
}

function nextDateForWeekday(from, weekday, weeksAhead) {
  const d = new Date(from);
  const diff = (Number(weekday) - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff + weeksAhead * 7);
  return d.toISOString().slice(0, 10);
}

// Crea los eventos recurrentes (por defecto 8 semanas) y sus recordatorios.
// Devuelve cuántos eventos se crearon.
async function createRoutineEvents(userId, product, weeksAhead = 8) {
  const schedule = parseSchedule(product.schedule_json);
  if (!schedule.length) return 0;

  const minutesBefore = Number((await settings.getSetting('reminder_minutes_before')) || 30);
  const now = new Date();
  let created = 0;

  for (let w = 0; w < weeksAhead; w++) {
    for (const item of schedule) {
      const dateStr = nextDateForWeekday(now, item.weekday, w);
      const timeStr = /^\d{2}:\d{2}/.test(item.time) ? item.time : `${item.time}:00`;

      const eventResult = await db.query(
        'INSERT INTO events (user_id, title, event_date, event_time, category, notes) VALUES (?, ?, ?, ?, ?, ?)',
        [userId, product.title, dateStr, timeStr, 'Rutina comprada', item.exercises || null]
      );
      created++;

      const remindAt = `${dateStr} ${timeStr}`;
      const label = `${product.title} — ${timeStr.slice(0, 5)}`;
      await db.query(
        "INSERT INTO reminders (user_id, event_id, title, remind_at, channel) VALUES (?, ?, ?, DATE_SUB(?, INTERVAL ? MINUTE), 'push')",
        [userId, eventResult.insertId, label, remindAt, minutesBefore]
      );
      await db.query(
        "INSERT INTO reminders (user_id, event_id, title, remind_at, channel) VALUES (?, ?, ?, DATE_SUB(?, INTERVAL ? MINUTE), 'email')",
        [userId, eventResult.insertId, label, remindAt, minutesBefore]
      );
    }
  }

  return created;
}

module.exports = { parseSchedule, createRoutineEvents };
