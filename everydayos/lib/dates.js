'use strict';
// Fechas del usuario, SIEMPRE en el día local del servidor (no en UTC) y sin desbordes de mes.
// Antes había ~30 sitios con `new Date().toISOString().slice(0, 10)`: a las 19:00 en Colombia "hoy" ya era mañana,
// y `setMonth(-1)` el día 31 devolvía el mismo mes. Toda la aritmética sobre 'YYYY-MM-DD' se hace en UTC puro,
// que no tiene horario de verano ni desfases.
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const toMs = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);

// Hoy en la zona horaria del servidor.
function localToday(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
const addDays = (iso, n) => fromMs(toMs(iso) + n * DAY);
const daysBetween = (fromIso, toIso) => Math.round((toMs(toIso) - toMs(fromIso)) / DAY);

// 'YYYY-MM' del mes actual (offset 0) o de otro mes (±n), sin desbordes: el 31 de mayo, offset -1 => abril.
function monthKey(offset = 0, today = localToday()) {
  const [y, m] = today.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}
const monthStart = (key) => key + '-01';
// Primer día del mes siguiente: filtrar `fecha >= inicio AND fecha < siguiente` usa el índice y evita días inexistentes (feb-31).
function nextMonthStart(key) {
  const [y, m] = key.split('-').map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`;
}
// Lunes de la semana de una fecha.
function mondayOf(iso = localToday()) {
  const wd = weekdayIdx(iso); // 0 = lunes
  return addDays(iso, -wd);
}
// Día de la semana empezando en lunes (0..6) de una fecha 'YYYY-MM-DD' (no depende de la zona horaria del servidor).
function weekdayIdx(iso) {
  const js = new Date(toMs(iso)).getUTCDay(); // 0 = domingo
  return js === 0 ? 6 : js - 1;
}
// Las últimas n fechas terminando en `today` (la más antigua primero).
function lastDays(n, today = localToday()) {
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));
}

module.exports = { DAY, localToday, addDays, daysBetween, monthKey, monthStart, nextMonthStart, mondayOf, weekdayIdx, lastDays, toMs, fromMs };
