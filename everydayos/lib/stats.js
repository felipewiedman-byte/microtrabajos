const db = require('./db');
const D = require('./dates');

function pctChange(current, previous) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

const MONTH_SHORT = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const sum = (rows, type, key) => rows.filter((r) => r.type === type && r.m === key).reduce((s, r) => s + Number(r.s), 0);

// Todo el cálculo de dinero se hace en SQL con índices (antes se traían hasta 13 meses de movimientos completos en cada visita).
// Las listas están acotadas; los totales (pendientes, vencidas, hechas) salen de un COUNT/SUM, no de contar filas traídas.
async function computeDashboard(userId) {
  const today = D.localToday();
  // ventana de fechas: lo que Mi espacio muestra (calendario, semana, agenda) vive en los últimos/próximos meses.
  // Los meses fuera de [winFrom, calTo) se piden a /api/calendario cuando el usuario llega a ellos.
  const winFrom = D.addDays(today, -30);
  const calTo = D.monthStart(D.monthKey(4, today));
  const month = D.monthKey(0, today);
  const prevMonth = D.monthKey(-1, today);
  const trendFrom = D.monthStart(D.monthKey(-5, today));
  const [tasks, taskCounts, events, txAgg, recentTx, habitEntries, projectItems, objectiveItems, feed] = await Promise.all([
    // pendientes + hechas dentro de la ventana (acotado)
    db.query('SELECT id, title, due_date, is_done, priority, area FROM tasks WHERE user_id = ? AND (is_done = 0 OR due_date >= ?) ORDER BY due_date IS NULL, due_date ASC, id DESC LIMIT 800', [userId, winFrom]),
    db.query('SELECT COUNT(*) total, COALESCE(SUM(is_done = 1), 0) done, COALESCE(SUM(is_done = 0), 0) pending, COALESCE(SUM(is_done = 0 AND due_date IS NOT NULL AND due_date < ?), 0) overdue FROM tasks WHERE user_id = ?', [today, userId]),
    // eventos de la ventana + los próximos 8 que queden más allá (una sola consulta)
    db.query('(SELECT id, title, event_date, event_time, category FROM events WHERE user_id = ? AND event_date >= ? AND event_date < ? ORDER BY event_date ASC, event_time ASC LIMIT 600) UNION ALL (SELECT id, title, event_date, event_time, category FROM events WHERE user_id = ? AND event_date >= ? ORDER BY event_date ASC, event_time ASC LIMIT 8)', [userId, winFrom, calTo, userId, calTo]),
    // 6 meses de gráfica + mes actual/anterior + gasto de hoy: agregados en SQL
    // Una sola consulta agrupada por mes, tipo y categoría (filas acotadas: meses x categorías); de aquí salen mes, mes anterior,
    // gráfica de 6 meses, gasto de hoy y las 5 categorías principales.
    db.query("SELECT DATE_FORMAT(tx_date, '%Y-%m') AS m, type, category, SUM(amount) AS s, SUM(CASE WHEN tx_date = ? THEN amount ELSE 0 END) AS td FROM transactions WHERE user_id = ? AND tx_date >= ? GROUP BY m, type, category", [today, userId, trendFrom]),
    db.query('SELECT id, type, amount, category, description, tx_date, created_at FROM transactions WHERE user_id = ? ORDER BY tx_date DESC, id DESC LIMIT 20', [userId]),
    // Solo se usa la fecha, y la racha mira a lo sumo 365 días: ventana de 370 días en vez de todo el historial.
    db.query("SELECT item_date FROM module_items WHERE user_id = ? AND module = 'habitos' AND item_date >= ?", [userId, D.addDays(today, -370)]),
    db.query("SELECT * FROM module_items WHERE user_id = ? AND module = 'trabajo' ORDER BY item_date IS NULL, item_date DESC, id DESC LIMIT 4", [userId]),
    db.query("SELECT * FROM module_items WHERE user_id = ? AND module = 'objetivos' ORDER BY id DESC LIMIT 1", [userId]),
    // Actividad reciente: solo las 5 más nuevas de tareas hechas y eventos (el resto se descartaba igual)
    db.query("(SELECT 'task' kind, CONCAT('Tarea completada: ', title) label, created_at at FROM tasks WHERE user_id = ? AND is_done = 1 ORDER BY created_at DESC, id DESC LIMIT 5) UNION ALL (SELECT 'event' kind, CONCAT('Evento: ', title) label, created_at at FROM events WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 5)", [userId, userId]),
  ]);

  const weekStart = D.mondayOf(today);

  const todaysTasks = tasks.filter((t) => t.due_date === today);
  const overdueTasks = tasks.filter((t) => !t.is_done && t.due_date && t.due_date < today);
  const pendingTasks = tasks.filter((t) => !t.is_done);
  const doneThisWeek = tasks.filter((t) => t.is_done && t.due_date && t.due_date >= weekStart);

  const upcomingEvents = events.filter((e) => e.event_date >= today).slice(0, 8);

  const income = sum(txAgg, 'ingreso', month);
  const expense = sum(txAgg, 'gasto', month);
  const balance = income - expense;
  const prevIncome = sum(txAgg, 'ingreso', prevMonth);
  const prevExpense = sum(txAgg, 'gasto', prevMonth);
  const prevBalance = prevIncome - prevExpense;

  const balanceChangePct = pctChange(balance, prevBalance);
  const incomeChangePct = pctChange(income, prevIncome);
  const expenseChangePct = pctChange(expense, prevExpense);

  const catTotals = {};
  txAgg.filter((r) => r.type === 'gasto' && r.m === month).forEach((r) => { catTotals[r.category] = (catTotals[r.category] || 0) + Number(r.s); });
  const topCategories = Object.entries(catTotals).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([category, total]) => ({ category, total }));
  const transactions = recentTx;
  const todayExpense = txAgg.filter((r) => r.type === 'gasto').reduce((s, r) => s + Number(r.td), 0);

  const weekdayNames7 = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
  const habitsByWeekday = [0, 0, 0, 0, 0, 0, 0];
  const habitsThisWeek = habitEntries.filter((h) => h.item_date && h.item_date >= weekStart);
  habitsThisWeek.forEach((h) => { habitsByWeekday[D.weekdayIdx(h.item_date)]++; });

  // Racha de hábitos: días consecutivos (hasta hoy) con al menos un registro de hábito
  const habitDates = new Set(habitEntries.map((h) => h.item_date).filter(Boolean));
  let habitStreak = 0;
  for (let i = 0; i < 365; i++) {
    if (habitDates.has(D.addDays(today, -i))) habitStreak++;
    else break;
  }

  // Actividad semanal: tareas completadas + hábitos registrados, esta semana vs. la anterior
  const prevWeekStart = D.addDays(weekStart, -7);
  const thisWeekActivity = doneThisWeek.length + habitsThisWeek.length;
  const prevWeekDone = tasks.filter((t) => t.is_done && t.due_date && t.due_date >= prevWeekStart && t.due_date < weekStart).length;
  const prevWeekHabits = habitEntries.filter((h) => h.item_date && h.item_date >= prevWeekStart && h.item_date < weekStart).length;
  const activityChangePct = pctChange(thisWeekActivity, prevWeekDone + prevWeekHabits);

  const objectiveItem = objectiveItems[0] || null;

  const recentActivity = [
    ...feed.map((f) => ({ kind: f.kind, label: f.label, at: f.at })),
    ...recentTx.map((t) => ({ kind: 'tx', label: (t.type === 'ingreso' ? 'Ingreso: ' : 'Gasto: ') + t.category, at: t.created_at })),
  ]
    .filter((a) => a.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 5);

  const todayEventsCount = events.filter((e) => e.event_date === today).length;
  const todayHabitsCount = habitEntries.filter((h) => h.item_date === today).length;

  const monthlyTrend = [];
  for (let i = 5; i >= 0; i--) {
    const key = D.monthKey(-i, today);
    const inc = sum(txAgg, 'ingreso', key), exp = sum(txAgg, 'gasto', key);
    monthlyTrend.push({ label: MONTH_SHORT[Number(key.slice(5)) - 1], balance: inc - exp, income: inc, expense: exp });
  }

  const todayAgenda = [
    ...todaysTasks.map((t) => ({ kind: 'task', time: null, id: t.id, label: t.title, done: !!t.is_done, href: '/tareas' })),
    ...events.filter((e) => e.event_date === today).map((e) => ({ kind: 'event', time: e.event_time ? e.event_time.slice(0, 5) : null, label: e.title, done: false, href: '/calendario' })),
  ].sort((a, b) => {
    if (!a.time && !b.time) return 0;
    if (!a.time) return 1;
    if (!b.time) return -1;
    return a.time.localeCompare(b.time);
  });

  // Tareas de los últimos 7 días (por fecha límite): hechas vs pendientes
  const dayShort = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
  const weekTasks = D.lastDays(7, today).map((k) => {
    const day = tasks.filter((t) => t.due_date === k);
    return { label: dayShort[(D.weekdayIdx(k) + 1) % 7], done: day.filter((t) => t.is_done).length, pending: day.filter((t) => !t.is_done).length };
  });
  const taskTotal = Number(taskCounts[0].total) || 0;
  const taskDoneCount = Number(taskCounts[0].done) || 0;
  const completionPct = taskTotal ? Math.round(taskDoneCount / taskTotal * 100) : 0;
  const savingsPct = income > 0 ? Math.round((income - expense) / income * 100) : null;
  const in7k = D.addDays(today, 7);
  const events7 = events.filter((e) => e.event_date >= today && e.event_date <= in7k).length;

  return {
    calFrom: winFrom,
    calTo,
    weekTasks, completionPct, taskDoneCount, taskTotal, savingsPct, events7,
    pendingCount: Number(taskCounts[0].pending) || 0,
    todaysTasks,
    overdueTasks,
    pendingTasks,
    doneThisWeekCount: doneThisWeek.length,
    upcomingEvents,
    transactions: recentTx.slice(0, 8),
    income,
    expense,
    balance,
    balanceChangePct,
    incomeChangePct,
    expenseChangePct,
    topCategories,
    habitsThisWeekCount: habitsThisWeek.length,
    weekdayNames7,
    habitsByWeekday,
    projectItems,
    habitStreak,
    activityChangePct,
    objectiveItem,
    recentActivity,
    todayEventsCount,
    todayExpense,
    todayHabitsCount,
    monthlyTrend,
    todayAgenda,
    // Para el calendario interactivo de Mi espacio (solo lo necesario, sin duplicar datos)
    calendarItems: [
      ...tasks.filter((t) => t.due_date).slice(0, 600).map((t) => ({ k: 'task', id: t.id, d: String(t.due_date).slice(0, 10), t: null, l: t.title, x: !!t.is_done })),
      ...events.slice(0, 600).map((e) => ({ k: 'event', id: e.id, d: String(e.event_date).slice(0, 10), t: e.event_time ? String(e.event_time).slice(0, 5) : null, l: e.title, x: false })),
    ],
  };
}

module.exports = { computeDashboard };
