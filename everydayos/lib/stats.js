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

async function computeDashboard(userId) {
  const [tasks, events, transactions, habitEntries, projectItems] = await Promise.all([
    db.query('SELECT * FROM tasks WHERE user_id = ? ORDER BY due_date IS NULL, due_date ASC, id DESC', [userId]),
    db.query('SELECT * FROM events WHERE user_id = ? ORDER BY event_date ASC, event_time ASC', [userId]),
    db.query('SELECT * FROM transactions WHERE user_id = ? ORDER BY tx_date DESC, id DESC', [userId]),
    db.query("SELECT * FROM module_items WHERE user_id = ? AND module = 'habitos' ORDER BY item_date DESC", [userId]),
    db.query("SELECT * FROM module_items WHERE user_id = ? AND module = 'trabajo' ORDER BY item_date IS NULL, item_date DESC, id DESC LIMIT 4", [userId]),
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

  return {
    tasks,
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
  };
}

module.exports = { computeDashboard };
