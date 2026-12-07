'use strict';
// Rutas de la sección «planes». Se registran en server.js en el mismo orden de antes (el orden de las rutas importa).
const { requireAuth } = require('../lib/auth');
const duesLib = require('../lib/dues');

module.exports = function (app) {
  // ---------- Planes guiados (se activan al comprar) ----------
  const plansLib = require('../lib/plans');
  const packsLib = require('../lib/packs');
  const planesBack = (res, msg, err) => res.redirect('/planes?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));
  app.get('/planes', requireAuth, async (req, res, next) => {
    try {
      const plans = await plansLib.view(req.session.userId, duesLib.localToday());
      res.render('planes', { user: res.locals.user, plans, money: packsLib.money, flash: req.query.flash || null, error: req.query.error || null });
    } catch (err) { next(err); }
  });
  app.post('/planes/:id/dia', requireAuth, async (req, res, next) => {
    try {
      const b = req.body || {};
      const r = b.undo ? await plansLib.uncheck(req.session.userId, Number(req.params.id) || 0, b.day) : await plansLib.check(req.session.userId, Number(req.params.id) || 0, b.day, duesLib.localToday());
      if (r.error) return planesBack(res, r.error, true);
      planesBack(res, b.undo ? 'Listo, desmarcamos ese día.' : r.finished ? '¡Terminaste el plan completo! Felicitaciones.' : r.amount ? '¡Hecho! Registramos ' + packsLib.money(r.amount) + ' en tu meta de Ahorro.' : '¡Hecho! Un día más.');
    } catch (err) { next(err); }
  });
  app.post('/planes/:id/ajustar', requireAuth, async (req, res, next) => {
    try {
      const r = await plansLib.setParams(req.session.userId, Number(req.params.id) || 0, req.body || {});
      planesBack(res, r.error || 'Plan ajustado. Ya puedes empezar.', !!r.error);
    } catch (err) { next(err); }
  });
  app.post('/planes/:id/abandonar', requireAuth, async (req, res, next) => {
    try { await plansLib.abandon(req.session.userId, Number(req.params.id) || 0); planesBack(res, 'Plan cerrado. Lo registrado hasta hoy se queda en tus secciones.'); } catch (err) { next(err); }
  });
};
