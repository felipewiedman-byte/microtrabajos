const db = require('./db');
const settings = require('./settings');
const D = require('./dates');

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

// weekday: 0=domingo..6=sábado. Fecha local (no UTC) y sin depender de la zona horaria del servidor.
function nextDateForWeekday(from, weekday, weeksAhead) {
  const base = typeof from === 'string' ? from : D.localToday(from);
  const jsDay = (D.weekdayIdx(base) + 1) % 7;
  const diff = (Number(weekday) - jsDay + 7) % 7;
  return D.addDays(base, diff + weeksAhead * 7);
}

// 'YYYY-MM-DD HH:MM:SS' local de (fecha + hora - minutos), calculado en UTC puro para comparar como texto.
function remindStr(dateStr, timeStr, minutesBefore) {
  const [h, m] = timeStr.split(':').map(Number);
  return new Date(D.toMs(dateStr) + (h * 60 + m - minutesBefore) * 60000).toISOString().slice(0, 19).replace('T', ' ');
}

// Crea los eventos recurrentes (por defecto 8 semanas) y sus recordatorios.
// Devuelve cuántos eventos se crearon.
async function createRoutineEvents(userId, product, weeksAhead = 8, q = db.query) {
  const schedule = parseSchedule(product.schedule_json);
  if (!schedule.length) return 0;

  const minutesBefore = Number((await settings.getSetting('reminder_minutes_before')) || 30);
  const now = new Date();
  const nowStr = `${D.localToday(now)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:00`;
  let created = 0;

  for (let w = 0; w < weeksAhead; w++) {
    for (const item of schedule) {
      const dateStr = nextDateForWeekday(now, item.weekday, w);
      const timeStr = /^\d{2}:\d{2}/.test(item.time) ? item.time : `${item.time}:00`;

      const eventResult = await q(
        'INSERT INTO events (user_id, title, event_date, event_time, category, notes) VALUES (?, ?, ?, ?, ?, ?)',
        [userId, product.title, dateStr, timeStr, 'Rutina comprada', item.exercises || null]
      );
      created++;

      const remindAt = `${dateStr} ${timeStr}`;
      // No se crean recordatorios que ya pasaron (se enviarían de golpe al comprar)
      if (remindStr(dateStr, timeStr, minutesBefore) < nowStr) continue;
      const label = `${product.title} — ${timeStr.slice(0, 5)}`;
      await q(
        "INSERT INTO reminders (user_id, event_id, title, remind_at, channel) VALUES (?, ?, ?, DATE_SUB(?, INTERVAL ? MINUTE), 'push'), (?, ?, ?, DATE_SUB(?, INTERVAL ? MINUTE), 'email')",
        [userId, eventResult.insertId, label, remindAt, minutesBefore, userId, eventResult.insertId, label, remindAt, minutesBefore]
      );
    }
  }

  return created;
}

module.exports = { parseSchedule, createRoutineEvents, nextDateForWeekday };
