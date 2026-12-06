const db = require('./db');

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function startOfWeekKey() {
  const d = new Date();
  const day = d.getDay() === 0 ? 7 : d.getDay(); // Monday-first week
  d.setDate(d.getDate() - (day - 1));
  return d.toISOString().slice(0, 10);
}

function monthKey(offset = 0) {
  const d = new Date();
  d.setMonth(d.getMonth() + offset);
  return d.toISOString().slice(0, 7);
}

function pctChange(current, previous) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

// El Dashboard solo usa los últimos 6 meses (gráfica), el mes actual y el anterior, y los
// movimientos más recientes: no hace falta traer TODO el historial en cada visita.
// Ventana de 13 meses; si hay pocos movimientos recientes se completa con los últimos 20.
async function recentTransactions(userId) {
  const from = new Date();
  from.setDate(1);
  from.setMonth(from.getMonth() - 13);
  const rows = await db.query(
    'SELECT * FROM transactions WHERE user_id = ? AND tx_date >= ? ORDER BY tx_date DESC, id DESC',
    [userId, from.toISOString().slice(0, 10)]
  );
  if (rows.length >= 20) return rows;
  return db.query('SELECT * FROM transactions WHERE user_id = ? ORDER BY tx_date DESC, id DESC LIMIT 20', [userId]);
}

async function computeDashboard(userId) {
  // ventana de fechas (400 días): lo que Mi espacio muestra (calendario, semana, agenda) vive en los últimos/próximos meses.
  // El total histórico sale de un conteo en SQL, no de cargar todas las filas.
  const winFrom = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [tasks, taskCounts, events, transactions, habitEntries, projectItems, objectiveItems, feed] = await Promise.all([
    // pendientes (todas) + hechas dentro de la ventana
    db.query('SELECT * FROM tasks WHERE user_id = ? AND (is_done = 0 OR due_date >= ?) ORDER BY due_date IS NULL, due_date ASC, id DESC LIMIT 2000', [userId, winFrom]),
    db.query('SELECT COUNT(*) total, COALESCE(SUM(is_done = 1), 0) done FROM tasks WHERE user_id = ?', [userId]),
    db.query('SELECT * FROM events WHERE user_id = ? AND event_date >= ? ORDER BY event_date ASC, event_time ASC LIMIT 1000', [userId, winFrom]),
    recentTransactions(userId),
    // Solo se usa la fecha, y la racha mira a lo sumo 365 días: ventana de 370 días en vez de todo el historial.
    db.query("SELECT item_date FROM module_items WHERE user_id = ? AND module = 'habitos' AND item_date >= ?", [userId, new Date(Date.now() - 370 * 86400000).toISOString().slice(0, 10)]),
    db.query("SELECT * FROM module_items WHERE user_id = ? AND module = 'trabajo' ORDER BY item_date IS NULL, item_date DESC, id DESC LIMIT 4", [userId]),
    db.query("SELECT * FROM module_items WHERE user_id = ? AND module = 'objetivos' ORDER BY id DESC LIMIT 1", [userId]),
    // Actividad reciente: solo las 5 más nuevas de tareas hechas y eventos (el resto se descartaba igual)
    db.query("(SELECT 'task' kind, CONCAT('Tarea completada: ', title) label, created_at at FROM tasks WHERE user_id = ? AND is_done = 1 ORDER BY created_at DESC, id DESC LIMIT 5) UNION ALL (SELECT 'event' kind, CONCAT('Evento: ', title) label, created_at at FROM events WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 5)", [userId, userId]),
  ]);

  const today = todayKey();
  const weekStart = startOfWeekKey();
  const month = monthKey();

  const todaysTasks = tasks.filter((t) => t.due_date === today);
  const overdueTasks = tasks.filter((t) => !t.is_done && t.due_date && t.due_date < today);
  const pendingTasks = tasks.filter((t) => !t.is_done);
  const doneThisWeek = tasks.filter((t) => t.is_done && t.due_date && t.due_date >= weekStart);

  const upcomingEvents = events.filter((e) => e.event_date >= today).slice(0, 8);

  const monthTx = transactions.filter((t) => t.tx_date.slice(0, 7) === month);
  const income = monthTx.filter((t) => t.type === 'ingreso').reduce((s, t) => s + Number(t.amount), 0);
  const expense = monthTx.filter((t) => t.type === 'gasto').reduce((s, t) => s + Number(t.amount), 0);
  const balance = income - expense;

  const prevMonth = monthKey(-1);
  const prevMonthTx = transactions.filter((t) => t.tx_date.slice(0, 7) === prevMonth);
  const prevIncome = prevMonthTx.filter((t) => t.type === 'ingreso').reduce((s, t) => s + Number(t.amount), 0);
  const prevExpense = prevMonthTx.filter((t) => t.type === 'gasto').reduce((s, t) => s + Number(t.amount), 0);
  const prevBalance = prevIncome - prevExpense;

  const balanceChangePct = pctChange(balance, prevBalance);
  const incomeChangePct = pctChange(income, prevIncome);
  const expenseChangePct = pctChange(expense, prevExpense);

  const expenseByCategory = {};
  for (const t of monthTx) {
    if (t.type !== 'gasto') continue;
    expenseByCategory[t.category] = (expenseByCategory[t.category] || 0) + Number(t.amount);
  }
  const topCategories = Object.entries(expenseByCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, total]) => ({ category, total }));

  const weekdayNames7 = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
  const habitsByWeekday = [0, 0, 0, 0, 0, 0, 0];
  const habitsThisWeek = habitEntries.filter((h) => h.item_date && h.item_date >= weekStart);
  habitsThisWeek.forEach((h) => {
    const jsDay = new Date(h.item_date).getDay(); // 0=Sun..6=Sat
    const idx = jsDay === 0 ? 6 : jsDay - 1; // Mon-first
    habitsByWeekday[idx]++;
  });

  // Racha de hábitos: días consecutivos (hasta hoy) con al menos un registro de hábito
  const habitDates = new Set(habitEntries.map((h) => h.item_date).filter(Boolean));
  let habitStreak = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    if (habitDates.has(key)) habitStreak++;
    else break;
  }

  // Actividad semanal: tareas completadas + hábitos registrados, esta semana vs. la anterior
  const prevWeekStart = (() => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  })();
  const thisWeekActivity = doneThisWeek.length + habitsThisWeek.length;
  const prevWeekDone = tasks.filter((t) => t.is_done && t.due_date && t.due_date >= prevWeekStart && t.due_date < weekStart).length;
  const prevWeekHabits = habitEntries.filter((h) => h.item_date && h.item_date >= prevWeekStart && h.item_date < weekStart).length;
  const prevWeekActivity = prevWeekDone + prevWeekHabits;
  const activityChangePct = pctChange(thisWeekActivity, prevWeekActivity);

  const objectiveItem = objectiveItems[0] || null;

  const recentActivity = [
    ...feed.map((f) => ({ kind: f.kind, label: f.label, at: f.at })),
    ...transactions.slice(0, 20).map((t) => ({ kind: 'tx', label: (t.type === 'ingreso' ? 'Ingreso: ' : 'Gasto: ') + t.category, at: t.created_at })),
  ]
    .filter((a) => a.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 5);

  const todayEventsCount = events.filter((e) => e.event_date === today).length;
  const todayExpense = monthTx.filter((t) => t.type === 'gasto' && t.tx_date === today).reduce((s, t) => s + Number(t.amount), 0);
  const todayHabitsCount = habitEntries.filter((h) => h.item_date === today).length;

  const monthShortNames = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  const monthlyTrend = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    const key = d.toISOString().slice(0, 7);
    const tx = transactions.filter((t) => t.tx_date.slice(0, 7) === key);
    const inc = tx.filter((t) => t.type === 'ingreso').reduce((s, t) => s + Number(t.amount), 0);
    const exp = tx.filter((t) => t.type === 'gasto').reduce((s, t) => s + Number(t.amount), 0);
    monthlyTrend.push({ label: monthShortNames[d.getMonth()], balance: inc - exp, income: inc, expense: exp });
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
  const weekTasks = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const day = tasks.filter((t) => t.due_date === k);
    weekTasks.push({ label: dayShort[d.getDay()], done: day.filter((t) => t.is_done).length, pending: day.filter((t) => !t.is_done).length });
  }
  const taskTotal = Number(taskCounts[0].total) || 0;
  const taskDoneCount = Number(taskCounts[0].done) || 0;
  const completionPct = taskTotal ? Math.round(taskDoneCount / taskTotal * 100) : 0;
  const savingsPct = income > 0 ? Math.round((income - expense) / income * 100) : null;
  const in7 = new Date(); in7.setDate(in7.getDate() + 7);
  const in7k = in7.getFullYear() + '-' + String(in7.getMonth() + 1).padStart(2, '0') + '-' + String(in7.getDate()).padStart(2, '0');
  const events7 = events.filter((e) => e.event_date >= today && e.event_date <= in7k).length;

  return {
    calFrom: winFrom,
    weekTasks, completionPct, taskDoneCount, taskTotal, savingsPct, events7,
    pendingCount: pendingTasks.length,
    todaysTasks,
    overdueTasks,
    pendingTasks,
    doneThisWeekCount: doneThisWeek.length,
    upcomingEvents,
    transactions: transactions.slice(0, 8),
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
