// Deudas y cuotas: validación y proyección de pago (pura, sin base de datos).
const { parseMoney, validDate, localToday } = require('./dues');

const KINDS = ['Tarjeta de crédito', 'Préstamo personal', 'Vehículo', 'Vivienda', 'Estudios', 'Familiar o amigo', 'Otro'];
const MAX_MONTHS = 600;
const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

function parseDebt(b, today = localToday()) {
  b = b || {};
  const title = String(b.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!title) return { error: 'Ponle un nombre a la deuda, por ejemplo “Tarjeta Bancolombia”.' };
  const num = (v) => (String(v || '').trim() === '' ? null : parseMoney(String(v)));
  const balance = num(b.balance);
  if (balance === null || !Number.isFinite(balance) || balance <= 0 || balance > 1e12 || /-/.test(String(b.balance))) return { error: 'Escribe cuánto debes hoy (un valor mayor a cero).' };
  const installment = num(b.installment);
  if (installment !== null && (!Number.isFinite(installment) || installment <= 0 || installment > 1e12 || /-/.test(String(b.installment)))) return { error: 'La cuota mensual no es válida.' };
  let rate = null;
  if (String(b.rate || '').trim() !== '') {
    rate = Number(String(b.rate).replace(',', '.').replace('%', '').trim());
    if (!Number.isFinite(rate) || rate < 0 || rate > 200) return { error: 'La tasa debe ser un porcentaje anual entre 0 y 200.' };
  }
  let payDay = null;
  if (String(b.payDay || '').trim() !== '') {
    payDay = parseInt(b.payDay, 10);
    if (!Number.isInteger(payDay) || payDay < 1 || payDay > 31) return { error: 'El día de pago debe estar entre 1 y 31.' };
  }
  const kind = KINDS.includes(b.kind) ? b.kind : 'Otro';
  const creditor = String(b.creditor || '').replace(/\s+/g, ' ').trim().slice(0, 120) || null;
  return { value: { title, creditor, kind, balance: Math.round(balance), installment: installment === null ? null : Math.round(installment), rate, payDay } };
}

function parsePayment(b, today = localToday()) {
  b = b || {};
  const amount = parseMoney(String(b.amount || ''));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12 || /-/.test(String(b.amount))) return { error: 'Escribe un valor mayor a cero.' };
  return { value: { amount: Math.round(amount), note: String(b.note || '').trim().slice(0, 120) || null, date: validDate(String(b.date || '')) || today, asExpense: !!b.asExpense } };
}

// Simula pagar la cuota cada mes: interés mensual = tasa anual / 12. Devuelve meses, intereses totales y fecha de fin.
function project(debt, today = localToday()) {
  const bal = Number(debt.balance) || 0, cuota = Number(debt.installment) || 0, r = (Number(debt.rate) || 0) / 100 / 12;
  if (bal <= 0) return { status: 'paid', months: 0, interest: 0, payoff: null, series: [0] };
  if (!cuota) return { status: 'nopayment', months: null, interest: null, payoff: null, series: [bal] };
  if (cuota <= bal * r + 0.5) return { status: 'never', months: null, interest: null, payoff: null, series: [bal], minimum: Math.ceil(bal * r + 1) };
  let b = bal, interest = 0, n = 0; const series = [Math.round(b)];
  while (b > 0.5 && n < MAX_MONTHS) { const i = b * r; interest += i; b = b + i - cuota; n++; series.push(Math.max(0, Math.round(b))); }
  if (b > 0.5) return { status: 'never', months: null, interest: null, payoff: null, series, minimum: Math.ceil(bal * r + 1) };
  const [y, m] = today.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return { status: 'ok', months: n, interest: Math.round(interest), payoff: d.toISOString().slice(0, 7), series };
}

// Total de todas las deudas mes a mes, para la gráfica "cuándo terminas".
function timeline(debts, today = localToday()) {
  const ps = debts.map((d) => project(d, today)).filter((p) => p.status === 'ok' || p.status === 'never' || p.status === 'nopayment');
  const len = Math.min(MAX_MONTHS, Math.max(1, ...ps.map((p) => (p.status === 'ok' ? p.series.length : 1))));
  const pts = Array.from({ length: len }, (_, i) => ps.reduce((s, p) => s + (p.series[Math.min(i, p.series.length - 1)] || 0), 0));
  const [y, m] = today.split('-').map(Number);
  return pts.map((v, i) => ({ m: new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7), v }));
}

function summarize(debts, today = localToday()) {
  const active = debts.filter((d) => Number(d.balance) > 0);
  const projs = active.map((d) => project(d, today));
  const finite = projs.filter((p) => p.status === 'ok');
  const open = projs.some((p) => p.status !== 'ok');
  return {
    total: active.reduce((s, d) => s + Number(d.balance), 0),
    monthly: active.reduce((s, d) => s + (Number(d.installment) || 0), 0),
    interest: finite.reduce((s, p) => s + p.interest, 0),
    free: !active.length ? null : open ? null : finite.reduce((mx, p) => (p.payoff > mx ? p.payoff : mx), ''),
    unknown: open,
  };
}

const monthName = (ym) => new Date(ym + '-01T00:00:00Z').toLocaleDateString('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' });

module.exports = { KINDS, MAX_MONTHS, parseDebt, parsePayment, project, timeline, summarize, monthName, money, clamp };
