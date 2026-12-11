// Vencimientos: facturas, servicios, cuotas, SOAT, impuestos y documentos con fecha límite.
// Lógica pura (sin base de datos) para poder probarla: validación del formulario,
// clasificación por urgencia y proyección de lo que hay que pagar en los próximos meses.

const CATEGORIES = [
  'Servicios públicos', 'Internet y celular', 'Arriendo o hipoteca', 'Cuota o crédito',
  'Seguro o SOAT', 'Vehículo (tecnomecánica, mantenimiento)', 'Impuestos', 'Documentos', 'Garantía', 'Suscripciones', 'Colegio o estudio', 'Otro',
];
const RECURRENCES = ['none', 'monthly', 'yearly'];

const DAY = 86400000;
const toUTC = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const isoOf = (ms) => new Date(ms).toISOString().slice(0, 10);
// Fecha de hoy en la zona horaria del servidor (no en UTC, para que "hoy" sea el día real).
const { localToday } = require('./dates');
const daysBetween = (fromIso, toIso) => Math.round((toUTC(toIso) - toUTC(fromIso)) / DAY);

function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return null;
  const d = new Date(toUTC(s));
  return isoOf(d.getTime()) === s ? s : null;
}

// Solo enlaces http(s): evita javascript: y similares en el botón "Pagar".
function safeUrl(u) {
  const s = String(u || '').trim();
  if (!s || s.length > 500) return null;
  try { const x = new URL(s); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch (e) { return null; }
}

// Acepta "450000", "450.000", "450.000,50", "$ 1,250,000" o "12.5".
function parseMoney(v) {
  let s = String(v).replace(/[^\d.,]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  return parseFloat(s);
}

// Devuelve { ok, value } o { ok:false, error } a partir de req.body.
function parseForm(b) {
  const title = String(b.title || '').trim().slice(0, 160);
  if (!title) return { ok: false, error: 'Escribe qué hay que pagar o renovar.' };
  const dueDate = validDate(b.dueDate);
  if (!dueDate) return { ok: false, error: 'Elige una fecha de vencimiento válida.' };
  let amount = null;
  if (b.amount !== undefined && String(b.amount).trim() !== '') {
    amount = parseMoney(b.amount);
    if (!Number.isFinite(amount) || amount < 0 || amount > 9999999999) return { ok: false, error: 'El valor no es válido.' };
  }
  const category = CATEGORIES.includes(b.category) ? b.category : 'Otro';
  const recurrence = RECURRENCES.includes(b.recurrence) ? b.recurrence : 'none';
  let remindDays = parseInt(b.remindDays, 10);
  if (!Number.isFinite(remindDays)) remindDays = 3;
  remindDays = Math.min(30, Math.max(0, remindDays));
  return {
    ok: true,
    value: {
      title, category, amount, dueDate, recurrence, remindDays,
      payUrl: safeUrl(b.payUrl),
      notes: String(b.notes || '').trim().slice(0, 255) || null,
      notifyEmail: b.notifyEmail ? 1 : 0,
      autoExpense: b.autoExpense ? 1 : 0,
    },
  };
}

// Texto humano para el estado de un vencimiento.
function dueLabel(dueIso, today) {
  const n = daysBetween(today, dueIso);
  if (n < 0) return n === -1 ? 'Venció ayer' : `Venció hace ${-n} días`;
  if (n === 0) return 'Vence hoy';
  if (n === 1) return 'Vence mañana';
  return `Vence en ${n} días`;
}

// Agrupa los pendientes por urgencia y calcula los indicadores.
function classify(rows, today) {
  const month = today.slice(0, 7);
  const pending = rows.filter((r) => !r.is_paid).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)) || a.id - b.id);
  const groups = { overdue: [], week: [], month: [], later: [] };
  pending.forEach((r) => {
    const d = daysBetween(today, String(r.due_date).slice(0, 10));
    const item = Object.assign({}, r, { days: d, label: dueLabel(String(r.due_date).slice(0, 10), today) });
    if (d < 0) groups.overdue.push(item);
    else if (d <= 7) groups.week.push(item);
    else if (String(r.due_date).slice(0, 7) === month) groups.month.push(item);
    else groups.later.push(item);
  });
  const sum = (a) => a.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const paidRows = rows.filter((r) => r.is_paid || r.paid_at);
  const paidThisMonth = rows.filter((r) => r.paid_at && String(r.paid_at).slice(0, 7) === month);
  return {
    groups,
    paid: rows.filter((r) => r.is_paid).sort((a, b) => String(b.paid_at || '').localeCompare(String(a.paid_at || ''))),
    kpis: {
      overdue: groups.overdue.length,
      week: groups.week.length,
      toPayMonth: sum(pending.filter((r) => String(r.due_date).slice(0, 7) <= month)),
      paidMonth: paidThisMonth.length,
      paidMonthTotal: sum(paidThisMonth),
      hasPaid: paidRows.length > 0,
    },
  };
}

// Proyección de lo pendiente en los próximos `n` meses (cuenta las repeticiones mensuales/anuales).
function projectMonths(rows, today, n = 6) {
  const [y0, m0] = today.split('-').map(Number);
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(y0, m0 - 1 + i, 1));
    out.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleDateString('es-CO', { month: 'short', timeZone: 'UTC' }), total: 0 });
  }
  const idx = Object.fromEntries(out.map((o, i) => [o.key, i]));
  rows.filter((r) => !r.is_paid && Number(r.amount) > 0).forEach((r) => {
    const startKey = String(r.due_date).slice(0, 7);
    const from = startKey < out[0].key ? out[0].key : startKey; // lo vencido cuenta en el mes actual
    if (r.recurrence === 'monthly') {
      out.forEach((o) => { if (o.key >= from) o.total += Number(r.amount); });
    } else if (r.recurrence === 'yearly') {
      out.forEach((o) => { if (o.key >= startKey && o.key.slice(5) === startKey.slice(5)) o.total += Number(r.amount); });
    } else if (from in idx) {
      out[idx[from]].total += Number(r.amount);
    }
  });
  return out;
}

// Suscripciones activas (categoría "Suscripciones" con repetición): cuánto suman al mes y al año.
function subscriptions(rows) {
  const items = rows.filter((r) => !r.is_paid && r.category === 'Suscripciones' && (r.recurrence === 'monthly' || r.recurrence === 'yearly') && Number(r.amount) > 0)
    .map((r) => ({ id: r.id, title: r.title, amount: Number(r.amount), recurrence: r.recurrence, monthly: r.recurrence === 'yearly' ? Number(r.amount) / 12 : Number(r.amount) }))
    .sort((a, b) => b.monthly - a.monthly);
  const monthly = items.reduce((s, i) => s + i.monthly, 0);
  return { count: items.length, monthly, yearly: monthly * 12, items: items.slice(0, 8) };
}

module.exports = { subscriptions, parseMoney, CATEGORIES, RECURRENCES, localToday, daysBetween, validDate, safeUrl, parseForm, dueLabel, classify, projectMonths };
