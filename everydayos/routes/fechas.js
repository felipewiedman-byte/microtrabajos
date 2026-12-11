'use strict';
// Fechas importantes: lista, alta y baja. Los avisos salen en el asistente diario (lib/nudge-data.js).
const F = require('../lib/fechas');
const dates = require('../lib/dates');

module.exports = function register(app, ctx) {
  const { db, requireAuth } = ctx;
  const back = (res, msg, err) => res.redirect('/fechas?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));

  app.get('/fechas', requireAuth, async (req, res, next) => {
    try {
      const rows = await db.query('SELECT id, title, kind, event_date, yearly, remind_days FROM important_dates WHERE user_id = ? ORDER BY id DESC LIMIT 100', [req.session.userId]);
      const today = dates.localToday();
      res.render('fechas', { user: res.locals.user, items: F.upcoming(rows, today), past: rows.length - F.upcoming(rows, today).length, kinds: F.KINDS, yearlyKinds: [...F.YEARLY], today, canAdd: rows.length < 100, flash: req.query.flash || null, error: req.query.error || null });
    } catch (err) { next(err); }
  });

  app.post('/fechas', requireAuth, async (req, res, next) => {
    try {
      const p = F.parse(req.body, dates.localToday());
      if (p.error) return back(res, p.error, true);
      const n = await db.query('SELECT COUNT(*) AS n FROM important_dates WHERE user_id = ?', [req.session.userId]);
      if (Number(n[0].n) >= 100) return back(res, 'Ya tienes 100 fechas. Elimina alguna para añadir otra.', true);
      const v = p.value;
      await db.query('INSERT INTO important_dates (user_id, title, kind, event_date, yearly, remind_days) VALUES (?, ?, ?, ?, ?, ?)', [req.session.userId, v.title, v.kind, v.date, v.yearly, v.remindDays]);
      back(res, 'Fecha guardada. Te aviso antes para que no se te pase.');
    } catch (err) { next(err); }
  });

  app.post('/fechas/:id/delete', requireAuth, async (req, res, next) => {
    try {
      await db.query('DELETE FROM important_dates WHERE id = ? AND user_id = ?', [Number(req.params.id) || 0, req.session.userId]);
      back(res, 'Fecha eliminada.');
    } catch (err) { next(err); }
  });
};
