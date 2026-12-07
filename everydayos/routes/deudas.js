'use strict';
// Rutas de la sección «deudas». Se registran en server.js en el mismo orden de antes (el orden de las rutas importa).
const db = require('../lib/db');
const { requireAuth } = require('../lib/auth');
const duesLib = require('../lib/dues');
const settings = require('../lib/settings');

module.exports = function (app) {
  // ---------- Deudas y cuotas ----------
  const debtsLib = require('../lib/debts');
  const deudasBack = (res, msg, err) => res.redirect('/deudas?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));
  app.get('/deudas', requireAuth, async (req, res, next) => {
    try {
      const userId = req.session.userId, today = duesLib.localToday();
      const [rows, recent] = await Promise.all([
        db.query('SELECT id, title, creditor, kind, principal, balance, installment, rate, pay_day FROM debts WHERE user_id = ? ORDER BY balance = 0, rate DESC, balance DESC LIMIT 60', [userId]),
        db.query('SELECT debt_id, amount, note, pay_date FROM debt_payments WHERE user_id = ? ORDER BY id DESC LIMIT 60', [userId]),
      ]);
      const items = rows.map((d) => Object.assign({}, d, { proj: debtsLib.project(d, today), recent: recent.filter((r) => r.debt_id === d.id).slice(0, 4) }));
      const sum = debtsLib.summarize(rows, today);
      res.render('deudas', { user: res.locals.user, items, sum, timeline: debtsLib.timeline(rows.filter((d) => Number(d.balance) > 0), today), kinds: debtsLib.KINDS, today, canAdd: items.filter((i) => Number(i.balance) > 0).length < 30, flash: req.query.flash || null, error: req.query.error || null });
    } catch (err) { next(err); }
  });
  app.post('/deudas', requireAuth, async (req, res, next) => {
    try {
      const p = debtsLib.parseDebt(req.body, duesLib.localToday());
      if (p.error) return deudasBack(res, p.error, true);
      const v = p.value;
      const n = await db.query('SELECT COUNT(*) AS n FROM debts WHERE user_id = ?', [req.session.userId]);
      if (Number(n[0].n) >= 60) return deudasBack(res, 'Ya tienes muchas deudas registradas. Elimina alguna pagada para añadir otra.', true);
      await db.query('INSERT INTO debts (user_id, title, creditor, kind, principal, balance, installment, rate, pay_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [req.session.userId, v.title, v.creditor, v.kind, v.balance, v.balance, v.installment, v.rate, v.payDay]);
      deudasBack(res, 'Deuda registrada. Aquí verás cuándo terminas de pagarla.');
    } catch (err) { next(err); }
  });
  app.post('/deudas/:id/pagar', requireAuth, async (req, res, next) => {
    try {
      const userId = req.session.userId, id = Number(req.params.id) || 0;
      const d = await db.query('SELECT id, title, balance FROM debts WHERE id = ? AND user_id = ?', [id, userId]);
      if (!d.length) return res.redirect('/deudas');
      const p = debtsLib.parsePayment(req.body, duesLib.localToday());
      if (p.error) return deudasBack(res, p.error, true);
      const bal = Number(d[0].balance);
      if (bal <= 0) return deudasBack(res, 'Esa deuda ya está pagada.', true);
      const amt = Math.min(p.value.amount, bal); // nunca baja de cero
      await db.query('INSERT INTO debt_payments (debt_id, user_id, amount, note, pay_date) VALUES (?, ?, ?, ?, ?)', [id, userId, amt, p.value.note, p.value.date]);
      await db.query('UPDATE debts SET balance = GREATEST(0, balance - ?), reminded_month = NULL WHERE id = ? AND user_id = ?', [amt, id, userId]);
      if (p.value.asExpense) await db.query("INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, 'gasto', ?, 'Deudas', ?, ?)", [userId, amt, 'Pago: ' + d[0].title, p.value.date]);
      deudasBack(res, amt >= bal ? '¡Deuda pagada por completo! 🎉' : 'Pago registrado: tu saldo bajó.');
    } catch (err) { next(err); }
  });
  app.post('/deudas/:id/saldo', requireAuth, async (req, res, next) => {
    try {
      const bal = require('../lib/dues').parseMoney(String(req.body.balance || ''));
      if (!Number.isFinite(bal) || bal < 0 || /-/.test(String(req.body.balance))) return deudasBack(res, 'Escribe el saldo actual (puede ser cero).', true);
      await db.query('UPDATE debts SET balance = ? WHERE id = ? AND user_id = ?', [Math.round(bal), Number(req.params.id) || 0, req.session.userId]);
      deudasBack(res, 'Saldo actualizado.');
    } catch (err) { next(err); }
  });
  app.post('/deudas/:id/delete', requireAuth, async (req, res, next) => {
    try {
      await db.query('DELETE FROM debts WHERE id = ? AND user_id = ?', [Number(req.params.id) || 0, req.session.userId]);
      deudasBack(res, 'Deuda eliminada.');
    } catch (err) { next(err); }
  });

  app.get('/resumen', requireAuth, async (req, res, next) => {
    try {
      const summary = await require('../lib/weekly').load(db, req.session.userId);
      const [pref] = await db.query('SELECT weekly_email FROM user_prefs WHERE user_id = ?', [req.session.userId]);
      const smtpOk = !!(await require('../lib/settings').getSetting('smtp_host'));
      res.render('resumen', { user: res.locals.user, flash: req.query.flash || null, summary, weeklyEmail: !!(pref && pref.weekly_email), smtpOk });
    } catch (err) { next(err); }
  });

  app.post('/resumen/correo', requireAuth, async (req, res, next) => {
    try {
      const on = req.body.weeklyEmail ? 1 : 0;
      await db.query('INSERT INTO user_prefs (user_id, weekly_email) VALUES (?, ?) ON DUPLICATE KEY UPDATE weekly_email = VALUES(weekly_email)', [req.session.userId, on]);
      res.redirect('/resumen?flash=' + encodeURIComponent(on ? 'Listo: te enviaremos tu resumen los domingos por la tarde.' : 'Listo: ya no recibirás el resumen por correo.'));
    } catch (err) { next(err); }
  });
};
