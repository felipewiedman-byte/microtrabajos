'use strict';
// Fechas importantes: cumpleaños, aniversarios, citas, renovaciones. Puro (sin base de datos).
const { validDate, localToday } = require('./dues');

const KINDS = ['Cumpleaños', 'Aniversario', 'Cita médica', 'Renovación (seguro, SOAT, contrato)', 'Trámite', 'Otro'];
const YEARLY = new Set(['Cumpleaños', 'Aniversario', KINDS[3]]);
const ms = (s) => Date.parse(s + 'T00:00:00Z');
const pad = (n) => String(n).padStart(2, '0');
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

function parse(b, today = localToday()) {
  b = b || {};
  const title = String(b.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!title) return { error: 'Escribe de qué fecha se trata (por ejemplo: Cumpleaños de mamá).' };
  const date = validDate(String(b.date || '').trim());
  if (!date) return { error: 'Elige una fecha válida.' };
  const kind = KINDS.includes(b.kind) ? b.kind : 'Otro';
  const yearly = b.yearly === '1' || b.yearly === 'on' || b.yearly === true ? 1 : 0;
  if (!yearly && date < today) return { error: 'Esa fecha ya pasó. Si se repite cada año, marca "Se repite cada año".' };
  const r = Math.round(Number(b.remindDays));
  const remindDays = Number.isFinite(r) ? Math.min(30, Math.max(0, r)) : 3;
  return { value: { title, kind, date, yearly, remindDays } };
}

// Próxima vez que ocurre (YYYY-MM-DD) o null si ya pasó y no se repite.
function next(row, today = localToday()) {
  const d = String(row.event_date).slice(0, 10);
  if (!Number(row.yearly)) return d >= today ? d : null;
  const m = Number(d.slice(5, 7)), day = Number(d.slice(8, 10));
  const at = (y) => `${y}-${pad(m)}-${pad(m === 2 && day === 29 && !leap(y) ? 28 : day)}`;
  const y = Number(today.slice(0, 4));
  return at(y) >= today ? at(y) : at(y + 1);
}

const daysUntil = (iso, today = localToday()) => Math.round((ms(iso) - ms(today)) / 86400000);
const when = (n) => (n === 0 ? 'es hoy' : n === 1 ? 'es mañana' : `es en ${n} días`);

function years(row, iso) { const n = Number(iso.slice(0, 4)) - Number(String(row.event_date).slice(0, 4)); return Number(row.yearly) && n > 0 ? n : 0; }
function suffix(row, iso) {
  const n = years(row, iso);
  if (!n) return '';
  return row.kind === 'Cumpleaños' ? ` (cumple ${n})` : row.kind === 'Aniversario' ? ` (${n} ${n === 1 ? 'año' : 'años'})` : '';
}

// Lista ordenada con su próxima fecha y los días que faltan.
function upcoming(rows, today = localToday()) {
  return rows.map((r) => { const iso = next(r, today); return iso ? Object.assign({}, r, { next: iso, days: daysUntil(iso, today), suffix: suffix(r, iso) }) : null; })
    .filter(Boolean).sort((a, b) => a.days - b.days || String(a.title).localeCompare(String(b.title)));
}

// Líneas del aviso diario: solo el día del aviso configurado, mañana y el propio día (no cada día).
function lines(rows, today = localToday()) {
  return upcoming(rows, today)
    .filter((r) => r.days === 0 || r.days === 1 || r.days === Number(r.remind_days))
    .slice(0, 5).map((r) => `• ${r.title}${r.suffix}: ${when(r.days)}.`);
}

module.exports = { KINDS, YEARLY, parse, next, upcoming, lines, daysUntil, when };
