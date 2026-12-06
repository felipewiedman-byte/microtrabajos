// Metas de ahorro: validación y avance (puro, sin base de datos).
const { parseMoney, validDate, localToday, daysBetween } = require('./dues');

const MAX_ACTIVE = 20;
const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');

function parseGoal(b, today = localToday()) {
  b = b || {};
  const title = String(b.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!title) return { error: 'Ponle un nombre a tu meta, por ejemplo “Vacaciones”.' };
  const target = parseMoney(String(b.target || ''));
  if (!Number.isFinite(target) || target <= 0 || target > 1e12 || /-/.test(String(b.target))) return { error: 'Escribe cuánto quieres ahorrar (un valor mayor a cero).' };
  let deadline = null;
  if (String(b.deadline || '').trim()) {
    deadline = validDate(String(b.deadline).trim());
    if (!deadline) return { error: 'La fecha límite no es válida.' };
    if (deadline <= today) return { error: 'La fecha límite debe ser posterior a hoy.' };
  }
  return { value: { title, target: Math.round(target), deadline } };
}

function parseDeposit(b, today = localToday()) {
  b = b || {};
  const amount = parseMoney(String(b.amount || ''));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12 || /-/.test(String(b.amount))) return { error: 'Escribe un valor mayor a cero.' };
  const take = b.kind === 'take';
  return { value: { amount: Math.round(amount) * (take ? -1 : 1), note: String(b.note || '').trim().slice(0, 120) || null, date: validDate(String(b.date || '')) || today } };
}

// Avance de una meta. created/deadline en 'YYYY-MM-DD'. Estado: done | nodeadline | ontrack | behind | overdue.
function progress(goal, saved, today = localToday()) {
  const target = Number(goal.target) || 0, s = Math.max(0, Number(saved) || 0);
  const pct = target > 0 ? Math.min(100, Math.floor((s / target) * 100)) : 0;
  const remaining = Math.max(0, target - s);
  const out = { pct, saved: s, remaining, status: 'nodeadline', daysLeft: null, perMonth: null, text: '' };
  if (s >= target) { out.status = 'done'; out.text = '¡Meta cumplida!'; return out; }
  if (!goal.deadline) { out.text = `Te faltan ${money(remaining)}.`; return out; }
  const created = String(goal.created || today).slice(0, 10), deadline = String(goal.deadline).slice(0, 10);
  const left = daysBetween(today, deadline);
  out.daysLeft = left;
  if (left < 0) { out.status = 'overdue'; out.text = `Venció hace ${-left} día${left === -1 ? '' : 's'} y te faltan ${money(remaining)}.`; return out; }
  const months = Math.max(1, left / 30);
  out.perMonth = Math.ceil(remaining / months);
  const total = Math.max(1, daysBetween(created, deadline)), elapsed = Math.min(total, Math.max(0, daysBetween(created, today)));
  const expectedPct = (elapsed / total) * 100;
  out.status = pct + 10 < expectedPct ? 'behind' : 'ontrack';
  out.text = out.status === 'behind'
    ? `Vas atrasado: para llegar necesitas ahorrar ${money(out.perMonth)} al mes (faltan ${left} día${left === 1 ? '' : 's'}).`
    : `Vas bien: ahorrando ${money(out.perMonth)} al mes llegas a tiempo (faltan ${left} día${left === 1 ? '' : 's'}).`;
  return out;
}

module.exports = { MAX_ACTIVE, parseGoal, parseDeposit, progress, money };
