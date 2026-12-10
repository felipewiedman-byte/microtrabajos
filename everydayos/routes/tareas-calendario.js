'use strict';
// Tareas y Calendario.
// Se registra desde server.js en el mismo orden que antes (las rutas con comodín, como /:mod, siguen al final).
module.exports = function register(app, ctx) {
  const { db, V, requireAuth } = ctx;
// ---------- Tareas ----------
app.get('/tareas', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    // Pendientes: todas (siempre son pocas). Completadas: las 100 más recientes; "?todas=1" carga el historial.
    // Los totales salen de un COUNT en SQL, no de contar filas traídas.
    const showAllDone = req.query.todas === '1';
    const ORDER = 'ORDER BY due_date IS NULL, due_date ASC, id DESC';
    const [pending, done, [counts], areaRows] = await Promise.all([
      db.query(`SELECT * FROM tasks WHERE user_id = ? AND is_done = 0 ${ORDER}`, [uid]),
      showAllDone
        ? db.query(`SELECT * FROM tasks WHERE user_id = ? AND is_done = 1 ${ORDER}`, [uid])
        : db.query(`SELECT * FROM (SELECT * FROM tasks WHERE user_id = ? AND is_done = 1 ORDER BY due_date IS NULL ASC, due_date DESC, id DESC LIMIT 100) r ${ORDER}`, [uid]),
      db.query('SELECT COUNT(*) AS total, COALESCE(SUM(is_done), 0) AS done FROM tasks WHERE user_id = ?', [uid]),
      db.query("SELECT DISTINCT COALESCE(NULLIF(area, ''), 'Sin área') AS a FROM tasks WHERE user_id = ?", [uid]),
    ]);
    const tasks = pending.concat(done);
    const known = new Set(tasks.map((t) => t.area || 'Sin área'));
    const extraAreas = areaRows.map((r) => r.a).filter((a) => !known.has(a));
    const taskTotal = Number(counts.total) || 0;
    const doneTotal = Number(counts.done) || 0;
    res.render('tareas', { user: res.locals.user, tasks, taskTotal, doneTotal, hiddenDone: Math.max(doneTotal - done.length, 0), extraAreas, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/tareas', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/tareas');
  const lim = await require('../lib/pro').overLimit(res.locals.user, 'tasks');
  if (lim) return res.redirect('/pro?limit=' + encodeURIComponent(lim));
  await db.query(
    'INSERT INTO tasks (user_id, title, due_date, priority, area) VALUES (?, ?, ?, ?, ?)',
    [req.session.userId, title, V.date(req.body.dueDate, { label: 'La fecha límite' }), V.oneOf(req.body.priority, ['baja', 'media', 'alta'], { def: 'media', label: 'La prioridad' }), V.text(req.body.area, { max: 80, label: 'El área' })]
  );
  res.redirect('/tareas?flash=' + encodeURIComponent('¡Tarea añadida! Ya aparece en tu lista.'));
});

app.post('/tareas/:id/toggle', requireAuth, async (req, res) => {
  await db.query(
    'UPDATE tasks SET is_done = NOT is_done WHERE id = ? AND user_id = ?',
    [req.params.id, req.session.userId]
  );
  res.redirect('/tareas');
});

app.post('/tareas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM tasks WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/tareas');
});

// ---------- Calendario ----------
app.get('/calendario', requireAuth, async (req, res, next) => {
  try {
    // Por defecto solo lo reciente y lo que viene; los eventos viejos se piden con ?todos=1 o al navegar a ese mes.
    const all = req.query.todos === '1';
    const winFrom = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const [events, cnt] = await Promise.all([
      db.query('SELECT id, title, event_date, event_time, category FROM events WHERE user_id = ?' + (all ? '' : ' AND event_date >= ?') + ' ORDER BY event_date ASC, event_time ASC LIMIT 3000', all ? [req.session.userId] : [req.session.userId, winFrom]),
      db.query('SELECT COUNT(*) AS n FROM events WHERE user_id = ?', [req.session.userId]),
    ]);
    const totalEvents = Number(cnt[0].n);
    res.render('calendario', { user: res.locals.user, events, totalEvents, windowed: !all && totalEvents > events.length, calFrom: all ? '0000-00' : winFrom.slice(0, 7), flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/calendario', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title || !req.body.eventDate) return res.redirect('/calendario');
  await db.query(
    'INSERT INTO events (user_id, title, event_date, event_time, category) VALUES (?, ?, ?, ?, ?)',
    [req.session.userId, title, V.date(req.body.eventDate, { required: true, label: 'La fecha del evento' }), V.time(req.body.eventTime), V.text(req.body.category, { max: 80, label: 'La categoría' })]
  );
  res.redirect('/calendario?flash=' + encodeURIComponent('¡Evento agendado! Ya está en tu calendario.'));
});

app.post('/calendario/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM events WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/calendario');
});

};
