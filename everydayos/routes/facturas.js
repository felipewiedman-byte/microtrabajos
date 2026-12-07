'use strict';
// Rutas de la sección «facturas». Se registran en server.js en el mismo orden de antes (el orden de las rutas importa).
const db = require('../lib/db');
const { requireAuth } = require('../lib/auth');
const duesLib = require('../lib/dues');

module.exports = function (app) {
  // ---------- Facturas y pagos (servicios, SOAT, impuestos, cuotas…) ----------
  app.get('/vencimientos', requireAuth, (req, res) => res.redirect('/facturas'));
  app.get('/facturas', requireAuth, async (req, res, next) => {
    try {
      const rows = await db.query('SELECT * FROM dues WHERE user_id = ? ORDER BY due_date ASC, id ASC', [req.session.userId]);
      const today = duesLib.localToday();
      const view = duesLib.classify(rows, today);
      res.render('facturas', {
        user: res.locals.user, flash: req.query.flash || null, error: req.query.error || null,
        today, categories: duesLib.CATEGORIES, total: rows.length,
        view, projection: duesLib.projectMonths(rows, today, 6), daysBetween: duesLib.daysBetween,
      });
    } catch (err) { next(err); }
  });

  app.post('/facturas', requireAuth, async (req, res, next) => {
    try {
      const p = duesLib.parseForm(req.body);
      if (!p.ok) return res.redirect('/facturas?error=' + encodeURIComponent(p.error));
      const v = p.value;
      await db.query(
        'INSERT INTO dues (user_id, title, category, amount, due_date, recurrence, pay_url, notes, remind_days, notify_email, auto_expense) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [req.session.userId, v.title, v.category, v.amount, v.dueDate, v.recurrence, v.payUrl, v.notes, v.remindDays, v.notifyEmail, v.autoExpense]
      );
      res.redirect('/facturas?flash=' + encodeURIComponent('¡Factura guardada! Te avisaremos antes de la fecha.'));
    } catch (err) { next(err); }
  });

  // Marcar pagado: si se repite, la fecha avanza al siguiente período; si no, queda como pagado.
  // Si la factura tiene valor y "registrar gasto" activo, se crea el gasto en Finanzas.
  app.post('/facturas/:id/pagar', requireAuth, async (req, res, next) => {
    try {
      const [d] = await db.query('SELECT * FROM dues WHERE id = ? AND user_id = ? AND is_paid = 0', [req.params.id, req.session.userId]);
      if (!d) return res.redirect('/facturas');
      const today = duesLib.localToday();
      let extra = '';
      if (d.auto_expense && Number(d.amount) > 0) {
        await db.query(
          'INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, ?, ?, ?, ?, ?)',
          [req.session.userId, 'gasto', d.amount, d.category, d.title, today]
        );
        extra = ' Se registró también como gasto en Finanzas.';
      }
      if (d.recurrence === 'monthly' || d.recurrence === 'yearly') {
        const unit = d.recurrence === 'monthly' ? 'MONTH' : 'YEAR';
        await db.query(`UPDATE dues SET due_date = DATE_ADD(due_date, INTERVAL 1 ${unit}), paid_at = ?, reminded_for = NULL WHERE id = ? AND user_id = ?`, [today, d.id, req.session.userId]);
        return res.redirect('/facturas?flash=' + encodeURIComponent('¡Pagado! La próxima fecha ya quedó programada.' + extra));
      }
      await db.query('UPDATE dues SET is_paid = 1, paid_at = ? WHERE id = ? AND user_id = ?', [today, d.id, req.session.userId]);
      res.redirect('/facturas?flash=' + encodeURIComponent('¡Marcado como pagado!' + extra));
    } catch (err) { next(err); }
  });

  app.post('/facturas/:id/reabrir', requireAuth, async (req, res, next) => {
    try {
      await db.query('UPDATE dues SET is_paid = 0, paid_at = NULL, reminded_for = NULL WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
      res.redirect('/facturas');
    } catch (err) { next(err); }
  });

  app.post('/facturas/:id/delete', requireAuth, async (req, res, next) => {
    try {
      await db.query('DELETE FROM dues WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
      res.redirect('/facturas?flash=' + encodeURIComponent('Factura eliminada.'));
    } catch (err) { next(err); }
  });
};
