'use strict';
// Planes guiados: hora de aviso y lista de compras de la semana.
const X = require('../lib/plans-extra');
const dates = require('../lib/dates');

module.exports = function register(app, ctx) {
  const { requireAuth } = ctx;
  const back = (res, msg, err) => res.redirect('/planes?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));
  app.post('/planes/:id/hora', requireAuth, async (req, res, next) => {
    try {
      const r = await X.setRemindTime(req.session.userId, Number(req.params.id) || 0, (req.body || {}).hora);
      back(res, r.error || (r.off ? 'Listo, ya no te avisaremos a una hora fija.' : 'Listo: te avisaremos cada día a esa hora.'), !!r.error);
    } catch (err) { next(err); }
  });
  app.get('/planes/:id/compras', requireAuth, async (req, res, next) => {
    try {
      const w = await X.weekShopping(req.session.userId, Number(req.params.id) || 0, dates.localToday());
      if (w.error) return back(res, w.error, true);
      res.render('planes-compras', { user: res.locals.user, id: Number(req.params.id), w, flash: null, error: null });
    } catch (err) { next(err); }
  });
  app.post('/planes/:id/compras', requireAuth, async (req, res, next) => {
    try {
      const r = await X.saveShopping(req.session.userId, Number(req.params.id) || 0, dates.localToday());
      if (r.error) return back(res, r.error, true);
      res.redirect('/nutricion?flash=' + encodeURIComponent('Guardamos tu lista de compras (' + r.count + ' productos) en Alimentación → Lista de compras.'));
    } catch (err) { next(err); }
  });
};
