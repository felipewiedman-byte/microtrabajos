'use strict';
// Rutas de la sección «calendario». Se registran en server.js en el mismo orden de antes (el orden de las rutas importa).
const db = require('../lib/db');
const { requireAuth } = require('../lib/auth');

module.exports = function (app) {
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
    const { title, eventDate, eventTime, category } = req.body;
    if (!title || !title.trim() || !eventDate) return res.redirect('/calendario');
    await db.query(
      'INSERT INTO events (user_id, title, event_date, event_time, category) VALUES (?, ?, ?, ?, ?)',
      [req.session.userId, title.trim(), eventDate, eventTime || null, (category || '').trim() || null]
    );
    res.redirect('/calendario?flash=' + encodeURIComponent('¡Evento agendado! Ya está en tu calendario.'));
  });

  app.post('/calendario/:id/delete', requireAuth, async (req, res) => {
    await db.query('DELETE FROM events WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    res.redirect('/calendario');
  });
};
