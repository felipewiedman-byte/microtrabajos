'use strict';
// Rutas de la sección «tareas». Se registran en server.js en el mismo orden de antes (el orden de las rutas importa).
const db = require('../lib/db');
const { requireAuth } = require('../lib/auth');

module.exports = function (app) {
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
    const { title, dueDate, priority, area } = req.body;
    if (!title || !title.trim()) return res.redirect('/tareas');
    await db.query(
      'INSERT INTO tasks (user_id, title, due_date, priority, area) VALUES (?, ?, ?, ?, ?)',
      [req.session.userId, title.trim(), dueDate || null, priority || 'media', (area || '').trim() || null]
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
};
