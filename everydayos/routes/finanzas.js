'use strict';
// Finanzas: movimientos y presupuestos por categoría.
// Se registra desde server.js en el mismo orden que antes (las rutas con comodín, como /:mod, siguen al final).
module.exports = function register(app, ctx) {
  const { db, V, dates, requireAuth, nextMonthStart } = ctx;
// ---------- Finanzas ----------
app.get('/finanzas', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    const MONTHS_BACK = 5;
    const months = [];
    for (let i = MONTHS_BACK; i >= 0; i--) months.push(dates.monthKey(-i));
    const month = months[MONTHS_BACK];
    const prevMonth = dates.monthKey(-1);

    // Todo el cálculo (mes, mes anterior, 6 meses, categorías) se hace en SQL con índices:
    // antes se traían TODOS los movimientos del usuario y se sumaban en JavaScript.
    // La lista muestra los más recientes; "?todo=1" carga el historial completo.
    const showAll = req.query.todo === '1';
    const LIST_LIMIT = 120;
    const [monthRows, catRows, [{ n: totalTx }], transactions, budgets, monthSpent, fixedRows] = await Promise.all([
      db.query("SELECT DATE_FORMAT(tx_date, '%Y-%m') AS m, type, SUM(amount) AS s FROM transactions WHERE user_id = ? AND tx_date >= ? GROUP BY m, type", [uid, months[0] + '-01']),
      db.query("SELECT category, SUM(amount) AS s FROM transactions WHERE user_id = ? AND type = 'gasto' GROUP BY category", [uid]),
      db.query('SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?', [uid]),
      db.query(`SELECT * FROM transactions WHERE user_id = ? ORDER BY tx_date DESC, id DESC${showAll ? '' : ' LIMIT ' + LIST_LIMIT}`, [uid]),
      db.query('SELECT * FROM budgets WHERE user_id = ? ORDER BY category', [uid]),
      db.query("SELECT category, SUM(amount) AS s FROM transactions WHERE user_id = ? AND type = 'gasto' AND tx_date >= ? AND tx_date < ? GROUP BY category", [uid, month + '-01', nextMonthStart(month)]),
      db.query('SELECT id, type, amount, category, description, day_of_month, active FROM recurring_tx WHERE user_id = ? ORDER BY day_of_month, id LIMIT 50', [uid]),
    ]);
    const sumOf = (m, type) => Number((monthRows.find((r) => r.m === m && r.type === type) || {}).s) || 0;
    const income = sumOf(month, 'ingreso');
    const expense = sumOf(month, 'gasto');
    const prevIncome = sumOf(prevMonth, 'ingreso');
    const prevExpense = sumOf(prevMonth, 'gasto');
    const pctChange = (cur, prev) => (!prev ? null : Math.round(((cur - prev) / prev) * 100));
    const monthlySeries = months.map((m) => {
      const inc = sumOf(m, 'ingreso');
      const exp = sumOf(m, 'gasto');
      const [y, mm] = m.split('-');
      return { label: `${['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'][Number(mm) - 1]} ${y.slice(2)}`, income: inc, expense: exp, balance: inc - exp };
    });

    const catTotals = {};
    catRows.forEach((r) => { catTotals[r.category] = Number(r.s) || 0; });
    const spentByCategory = {};
    monthSpent.forEach((r) => { spentByCategory[r.category] = Number(r.s) || 0; });
    const budgetRows = budgets.map((b) => ({ ...b, spent: spentByCategory[b.category] || 0 }));

    res.render('finanzas', {
      user: res.locals.user,
      transactions,
      catTotals,
      totalTx,
      showAll,
      income,
      expense,
      balance: income - expense,
      incomeChangePct: pctChange(income, prevIncome),
      expenseChangePct: pctChange(expense, prevExpense),
      balanceChangePct: pctChange(income - expense, prevIncome - prevExpense),
      monthlySeries,
      budgetRows,
      fixedRows,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

app.post('/finanzas/presupuesto', requireAuth, async (req, res) => {
  const category = V.text(req.body.category, { max: 80, label: 'La categoría' });
  const limit = V.num(req.body.monthlyLimit, { min: 0, label: 'El límite mensual' });
  if (!category || !limit || limit <= 0) return res.redirect('/finanzas');
  await db.query(
    'INSERT INTO budgets (user_id, category, monthly_limit) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE monthly_limit = VALUES(monthly_limit)',
    [req.session.userId, category, limit]
  );
  res.redirect('/finanzas?flash=' + encodeURIComponent('¡Presupuesto guardado! Te mostraremos cuánto llevas gastado.'));
});

app.post('/finanzas/presupuesto/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM budgets WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/finanzas');
});

app.post('/finanzas', requireAuth, async (req, res) => {
  const type = req.body.type;
  const amt = V.num(req.body.amount, { min: 0, label: 'El monto' });
  const category = V.text(req.body.category, { max: 80, label: 'La categoría' });
  if (!['ingreso', 'gasto'].includes(type) || !amt || amt <= 0 || !category) return res.redirect('/finanzas');
  await db.query(
    'INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, ?, ?, ?, ?, ?)',
    [req.session.userId, type, amt, category, V.text(req.body.description, { max: 255, label: 'La descripción' }), V.date(req.body.txDate, { def: dates.localToday(), label: 'La fecha' })]
  );
  res.redirect('/finanzas?flash=' + encodeURIComponent('¡Movimiento registrado! Ya puedes verlo en tus movimientos y estadísticas.'));
});

// Captura rápida: la vista previa no toca la base de datos; guardar re-interpreta la frase en el servidor (no se confía en el navegador).
const quick = require('../lib/quick');
app.get('/api/rapido', requireAuth, (req, res) => {
  const r = quick.parseQuick(req.query.q, dates.localToday());
  res.json(r.ok ? { ...r, categories: quick.CATEGORIES } : r);
});
app.post('/api/rapido', requireAuth, async (req, res, next) => {
  try {
    const r = quick.parseQuick(req.body && req.body.text, dates.localToday());
    if (!r.ok) return res.status(400).json(r);
    const type = ['ingreso', 'gasto'].includes(req.body.type) ? req.body.type : r.type;
    const category = quick.CATEGORIES[type].includes(req.body.category) ? req.body.category : (type === r.type ? r.category : quick.CATEGORIES[type].slice(-1)[0]);
    await db.query('INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.userId, type, r.amount, category, r.description, r.date]);
    // "todos los meses": además del movimiento de hoy queda un fijo que se repite desde el mes siguiente.
    if (r.monthly) await db.query('INSERT INTO recurring_tx (user_id, type, amount, category, description, day_of_month, last_run) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.session.userId, type, r.amount, category, r.description, Number(r.date.slice(8, 10)), r.date]);
    res.json({ ok: true, type, amount: r.amount, category, date: r.date, monthly: !!r.monthly });
  } catch (err) { next(err); }
});

// Fijos del mes: sueldo, arriendo, suscripciones. Se registran solos cada mes (ver lib/recurring.js).
const recurring = require('../lib/recurring');
app.post('/finanzas/fijos', requireAuth, async (req, res) => {
  const type = req.body.type;
  const amt = V.num(req.body.amount, { min: 0, label: 'El monto' });
  const category = V.text(req.body.category, { max: 80, label: 'La categoría' });
  const day = parseInt(req.body.day, 10);
  if (!['ingreso', 'gasto'].includes(type) || !amt || amt <= 0 || !category || !(day >= 1 && day <= 31)) return res.redirect('/finanzas?flash=' + encodeURIComponent('Completa el tipo, el monto, la categoría y el día del mes (1 a 31).'));
  // last_run = ayer: el primer registro es el día elegido de este mes si aún no pasó, o el del mes siguiente.
  await db.query('INSERT INTO recurring_tx (user_id, type, amount, category, description, day_of_month, last_run) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.session.userId, type, amt, category, V.text(req.body.description, { max: 255, label: 'La descripción' }), day, dates.addDays(dates.localToday(), -1)]);
  res.redirect('/finanzas?flash=' + encodeURIComponent('Listo: se registrará solo cada mes el día ' + day + '.'));
});
app.post('/finanzas/fijos/:id/toggle', requireAuth, async (req, res) => {
  await db.query('UPDATE recurring_tx SET active = 1 - active WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/finanzas');
});
app.post('/finanzas/fijos/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM recurring_tx WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/finanzas');
});

app.post('/finanzas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM transactions WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/finanzas');
});

};
