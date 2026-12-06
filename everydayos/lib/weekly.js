// Resumen semanal: compara los últimos 7 días con los 7 anteriores y escribe
// conclusiones solo con lo que el usuario realmente registró (sin inventar nada).
// analyze() es pura (se prueba sin base de datos); load() hace las consultas.
const { localToday } = require('./dues');

const DAY = 86400000;
const toMs = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const addDays = (iso, n) => new Date(toMs(iso) + n * DAY).toISOString().slice(0, 10);
const iso10 = (v) => String(v || '').slice(0, 10);
const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
const sum = (a) => a.reduce((s, x) => s + x, 0);

function windows(today) {
  return { start: addDays(today, -6), prevStart: addDays(today, -13), prevEnd: addDays(today, -7), end: today };
}

function analyze(raw, today) {
  const w = windows(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(w.start, i));
  const inCur = (d) => d >= w.start && d <= w.end;
  const inPrev = (d) => d >= w.prevStart && d <= w.prevEnd;

  // Finanzas
  const spend = raw.tx.filter((t) => t.type === 'gasto');
  const curSpend = spend.filter((t) => inCur(iso10(t.tx_date)));
  const prevSpend = spend.filter((t) => inPrev(iso10(t.tx_date)));
  const curSpendTotal = sum(curSpend.map((t) => Number(t.amount)));
  const prevSpendTotal = sum(prevSpend.map((t) => Number(t.amount)));
  const income = sum(raw.tx.filter((t) => t.type === 'ingreso' && inCur(iso10(t.tx_date))).map((t) => Number(t.amount)));
  const byCat = {};
  curSpend.forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + Number(t.amount); });
  const topCat = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0] || null;
  const spendByDay = days.map((d) => sum(curSpend.filter((t) => iso10(t.tx_date) === d).map((t) => Number(t.amount))));
  const prevSpendByDay = days.map((_, i) => { const d = addDays(w.prevStart, i); return sum(prevSpend.filter((t) => iso10(t.tx_date) === d).map((t) => Number(t.amount))); });

  // Hábitos
  const hCur = raw.habits.filter((h) => inCur(iso10(h.item_date)));
  const hPrev = raw.habits.filter((h) => inPrev(iso10(h.item_date)));
  const habitDays = new Set(hCur.map((h) => iso10(h.item_date))).size;
  const habitsByDay = days.map((d) => hCur.filter((h) => iso10(h.item_date) === d).length);

  // Tareas (con fecha dentro de la semana; el sistema no guarda cuándo se completó cada una)
  const tCur = raw.tasks.filter((t) => inCur(iso10(t.due_date)));
  const tasksDone = tCur.filter((t) => t.is_done).length;

  // Facturas
  const pending = raw.dues.filter((d) => !d.is_paid);
  const overdue = pending.filter((d) => iso10(d.due_date) < today);
  const next7 = pending.filter((d) => iso10(d.due_date) >= today && iso10(d.due_date) <= addDays(today, 7));
  const paidWeek = raw.dues.filter((d) => d.paid_at && inCur(iso10(d.paid_at)));

  // Estudio y sueño
  const studyCur = sum(raw.study.filter((s) => inCur(iso10(s.session_date))).map((s) => Number(s.minutes)));
  const studyPrev = sum(raw.study.filter((s) => inPrev(iso10(s.session_date))).map((s) => Number(s.minutes)));
  const sleepCur = raw.health.filter((h) => inCur(iso10(h.log_date)) && Number(h.sleep_hours) > 0).map((h) => Number(h.sleep_hours));
  const sleepAvg = sleepCur.length ? sum(sleepCur) / sleepCur.length : null;

  const hasData = !!(curSpend.length || income || hCur.length || tCur.length || pending.length || paidWeek.length || studyCur || sleepCur.length);

  // Conclusiones: solo cuando hay datos que las sostengan.
  const notes = [];
  if (overdue.length) notes.push({ tone: 'warn', icon: '⚠️', text: `Tienes ${overdue.length} factura${overdue.length === 1 ? '' : 's'} vencida${overdue.length === 1 ? '' : 's'}${sum(overdue.map((d) => Number(d.amount) || 0)) ? ' por ' + money(sum(overdue.map((d) => Number(d.amount) || 0))) : ''}: ${overdue.slice(0, 3).map((d) => d.title).join(', ')}.`, href: '/facturas' });
  if (next7.length) notes.push({ tone: 'info', icon: '🧾', text: `Esta semana vencen ${next7.length} factura${next7.length === 1 ? '' : 's'}${sum(next7.map((d) => Number(d.amount) || 0)) ? ' (' + money(sum(next7.map((d) => Number(d.amount) || 0))) + ')' : ''}: ${next7.slice(0, 3).map((d) => d.title).join(', ')}.`, href: '/facturas' });
  if (curSpendTotal > 0) {
    const ch = pct(curSpendTotal, prevSpendTotal);
    let t = `Gastaste ${money(curSpendTotal)} en los últimos 7 días`;
    if (ch !== null) t += ch === 0 ? ', igual que la semana anterior' : `, ${Math.abs(ch)}% ${ch > 0 ? 'más' : 'menos'} que la semana anterior (${money(prevSpendTotal)})`;
    t += '.';
    notes.push({ tone: ch !== null && ch > 20 ? 'warn' : ch !== null && ch < 0 ? 'good' : 'info', icon: ch !== null && ch < 0 ? '📉' : '💸', text: t, href: '/finanzas' });
    if (topCat) notes.push({ tone: 'info', icon: '🏷️', text: `Lo que más pesó fue “${topCat[0]}”: ${money(topCat[1])} (${Math.round((topCat[1] / curSpendTotal) * 100)}% de tus gastos de la semana).`, href: '/finanzas' });
  } else if (prevSpendTotal > 0) {
    notes.push({ tone: 'info', icon: '💸', text: `No registraste gastos esta semana (la anterior fueron ${money(prevSpendTotal)}). Si gastaste algo, anótalo para que el resumen sea fiel.`, href: '/finanzas' });
  }
  if (income > 0) notes.push({ tone: 'good', icon: '💰', text: `Registraste ingresos por ${money(income)}${curSpendTotal > 0 ? `; te quedaron ${money(income - curSpendTotal)} frente a lo gastado` : ''}.`, href: '/finanzas' });
  if (hCur.length) {
    const prevDays = new Set(hPrev.map((h) => iso10(h.item_date))).size;
    notes.push({ tone: habitDays >= 5 ? 'good' : 'info', icon: '🔥', text: `Registraste hábitos ${habitDays} de 7 días${prevDays ? ` (la semana anterior: ${prevDays})` : ''}.${habitDays >= 5 ? ' ¡Buena constancia!' : ''}`, href: '/habitos' });
  } else if (hPrev.length) {
    notes.push({ tone: 'warn', icon: '🔥', text: 'Esta semana no registraste hábitos. Con un clic en “+ Hoy” retomas la racha.', href: '/habitos' });
  }
  if (tCur.length) notes.push({ tone: tasksDone === tCur.length ? 'good' : 'info', icon: '✅', text: `De ${tCur.length} tarea${tCur.length === 1 ? '' : 's'} con fecha esta semana, ${tasksDone} ya está${tasksDone === 1 ? '' : 'n'} hecha${tasksDone === 1 ? '' : 's'}.`, href: '/tareas' });
  if (raw.overdueTasks > 0) notes.push({ tone: 'warn', icon: '⏰', text: `Tienes ${raw.overdueTasks} tarea${raw.overdueTasks === 1 ? '' : 's'} atrasada${raw.overdueTasks === 1 ? '' : 's'}. Reprográmalas o ciérralas.`, href: '/tareas' });
  if (studyCur > 0) {
    const ch = pct(studyCur, studyPrev);
    notes.push({ tone: 'info', icon: '📚', text: `Estudiaste ${Math.floor(studyCur / 60)} h ${studyCur % 60} min${ch !== null ? ` (${ch >= 0 ? '+' : ''}${ch}% vs. la semana anterior)` : ''}.`, href: '/estudios' });
  }
  if (sleepAvg !== null) notes.push({ tone: sleepAvg < 6.5 ? 'warn' : 'good', icon: '😴', text: `Dormiste en promedio ${sleepAvg.toFixed(1).replace('.', ',')} h por noche${sleepAvg < 6.5 ? ': un poco poco; intenta acostarte más temprano' : ''}.`, href: '/salud' });

  return {
    hasData, period: { start: w.start, end: w.end }, days,
    kpis: {
      spend: curSpendTotal, spendChange: pct(curSpendTotal, prevSpendTotal),
      habitDays, tasksDone, tasksTotal: tCur.length,
      duesNext7: next7.length, duesNext7Total: sum(next7.map((d) => Number(d.amount) || 0)), duesOverdue: overdue.length, paidWeek: paidWeek.length,
      studyMinutes: studyCur,
    },
    series: { spend: spendByDay, prevSpend: prevSpendByDay, habits: habitsByDay },
    notes,
  };
}

async function load(db, userId, today = localToday()) {
  const w = windows(today);
  const [tasks, overdueT, habits, tx, dues, study, health] = await Promise.all([
    db.query('SELECT is_done, due_date FROM tasks WHERE user_id = ? AND due_date BETWEEN ? AND ?', [userId, w.start, w.end]),
    db.query('SELECT COUNT(*) AS n FROM tasks WHERE user_id = ? AND is_done = 0 AND due_date < ?', [userId, today]),
    db.query("SELECT item_date FROM module_items WHERE user_id = ? AND module = 'habitos' AND item_date BETWEEN ? AND ?", [userId, w.prevStart, w.end]),
    db.query('SELECT type, amount, category, tx_date FROM transactions WHERE user_id = ? AND tx_date BETWEEN ? AND ?', [userId, w.prevStart, w.end]),
    db.query('SELECT title, amount, due_date, paid_at, is_paid FROM dues WHERE user_id = ? AND (is_paid = 0 OR paid_at BETWEEN ? AND ?)', [userId, w.start, w.end]),
    db.query('SELECT session_date, minutes FROM study_sessions WHERE user_id = ? AND session_date BETWEEN ? AND ?', [userId, w.prevStart, w.end]),
    db.query('SELECT log_date, sleep_hours FROM health_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?', [userId, w.start, w.end]),
  ]);
  return analyze({ tasks, overdueTasks: Number(overdueT[0].n), habits, tx, dues, study, health }, today);
}

// Texto plano para el correo semanal.
function toText(name, s) {
  const lines = [`Hola ${name || ''},`, '', `Tu semana (${s.period.start} a ${s.period.end}):`, ''];
  if (!s.hasData) lines.push('Aún no registraste nada esta semana. Entra a NEXORA y anota tu primera tarea, gasto o hábito para ver tu resumen.');
  s.notes.forEach((n) => lines.push('• ' + n.text));
  lines.push('', 'Ver el resumen completo en NEXORA, menú «Mi semana».', '', '— NEXORA');
  return lines.join('\n');
}

module.exports = { analyze, load, toText, windows, addDays };
