'use strict';
// Rutas de la sección «ahorro». Se registran en server.js en el mismo orden de antes (el orden de las rutas importa).
const db = require('../lib/db');
const { requireAuth } = require('../lib/auth');
const duesLib = require('../lib/dues');

module.exports = function (app) {
  // ---------- Metas de ahorro ----------
  const savingsLib = require('../lib/savings');
  const ahorroBack = (res, msg, err) => res.redirect('/ahorro?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));
  app.get('/ahorro', requireAuth, async (req, res, next) => {
    try {
      const userId = req.session.userId;
      const today = duesLib.localToday();
      const [goals, hist, recent] = await Promise.all([
        db.query('SELECT g.id, g.title, g.target, g.deadline, DATE(g.created_at) AS created, COALESCE(SUM(d.amount), 0) AS saved FROM savings_goals g LEFT JOIN savings_deposits d ON d.goal_id = g.id WHERE g.user_id = ? GROUP BY g.id ORDER BY g.id DESC LIMIT 60', [userId]),
        db.query("SELECT DATE_FORMAT(dep_date, '%Y-%m') AS m, SUM(amount) AS total FROM savings_deposits WHERE user_id = ? AND dep_date >= DATE_SUB(?, INTERVAL 5 MONTH) GROUP BY m ORDER BY m", [userId, today.slice(0, 7) + '-01']),
        db.query('SELECT d.goal_id, d.amount, d.note, d.dep_date FROM savings_deposits d WHERE d.user_id = ? ORDER BY d.id DESC LIMIT 40', [userId]),
      ]);
      const items = goals.map((g) => Object.assign({}, g, { p: savingsLib.progress({ target: g.target, deadline: g.deadline, created: g.created }, g.saved, today), recent: recent.filter((r) => r.goal_id === g.id).slice(0, 4) }));
      const rank = { overdue: 0, behind: 1, ontrack: 2, nodeadline: 3, done: 4 };
      items.sort((a, b) => rank[a.p.status] - rank[b.p.status] || b.id - a.id);
      const active = items.filter((i) => i.p.status !== 'done');
      res.render('ahorro', {
        user: res.locals.user, items, today, hist, flash: req.query.flash || null, error: req.query.error || null,
        kpis: { saved: items.reduce((s, i) => s + i.p.saved, 0), active: active.length, done: items.length - active.length, behind: items.filter((i) => i.p.status === 'behind' || i.p.status === 'overdue').length },
        canAdd: active.length < savingsLib.MAX_ACTIVE,
      });
    } catch (err) { next(err); }
  });
  app.post('/ahorro', requireAuth, async (req, res, next) => {
    try {
      const userId = req.session.userId;
      const p = savingsLib.parseGoal(req.body, duesLib.localToday());
      if (p.error) return ahorroBack(res, p.error, true);
      const n = await db.query('SELECT COUNT(*) AS n FROM savings_goals WHERE user_id = ?', [userId]);
      if (Number(n[0].n) >= 60) return ahorroBack(res, 'Ya tienes muchas metas. Elimina alguna cumplida para crear otra.', true);
      await db.query('INSERT INTO savings_goals (user_id, title, target, deadline) VALUES (?, ?, ?, ?)', [userId, p.value.title, p.value.target, p.value.deadline]);
      ahorroBack(res, '¡Meta creada! Ahora abona lo que lleves para empezar a ver el avance.');
    } catch (err) { next(err); }
  });
  app.post('/ahorro/:id/abonar', requireAuth, async (req, res, next) => {
    try {
      const userId = req.session.userId, id = Number(req.params.id) || 0;
      const g = await db.query('SELECT g.id, COALESCE(SUM(d.amount), 0) AS saved FROM savings_goals g LEFT JOIN savings_deposits d ON d.goal_id = g.id WHERE g.id = ? AND g.user_id = ? GROUP BY g.id', [id, userId]);
      if (!g.length) return res.redirect('/ahorro');
      const p = savingsLib.parseDeposit(req.body, duesLib.localToday());
      if (p.error) return ahorroBack(res, p.error, true);
      if (p.value.amount < 0 && -p.value.amount > Number(g[0].saved)) return ahorroBack(res, 'No puedes retirar más de lo que has ahorrado en esta meta (' + savingsLib.money(g[0].saved) + ').', true);
      await db.query('INSERT INTO savings_deposits (goal_id, user_id, amount, note, dep_date) VALUES (?, ?, ?, ?, ?)', [id, userId, p.value.amount, p.value.note, p.value.date]);
      ahorroBack(res, p.value.amount > 0 ? 'Abono guardado.' : 'Retiro registrado.');
    } catch (err) { next(err); }
  });
  app.post('/ahorro/:id/delete', requireAuth, async (req, res, next) => {
    try {
      await db.query('DELETE FROM savings_goals WHERE id = ? AND user_id = ?', [Number(req.params.id) || 0, req.session.userId]);
      ahorroBack(res, 'Meta eliminada.');
    } catch (err) { next(err); }
  });
};
