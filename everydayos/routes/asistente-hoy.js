'use strict';
// "Tu asistente de hoy": el mismo mensaje del aviso diario, para leerlo en pantalla o escucharlo en voz alta.
module.exports = function register(app, ctx) {
  const { db, requireAuth, dates } = ctx;
  app.get('/api/asistente/hoy', requireAuth, async (req, res, next) => {
    try {
      const u = await db.query('SELECT name FROM users WHERE id = ?', [req.session.userId]);
      const n = await require('../lib/nudge-data').compose(req.session.userId, dates.localToday(), (u[0] && u[0].name) || '', await require('../lib/brand').getName());
      res.set('Cache-Control', 'no-store');
      res.json(n ? { ok: true, text: n.text.split('\n').slice(2, -3).filter(Boolean), spoken: n.spoken } : { ok: true, text: [], spoken: '' });
    } catch (err) { next(err); }
  });
};
