'use strict';
// Rutas de la sección «salud». Se registran en server.js en el mismo orden de antes (el orden de las rutas importa).
const db = require('../lib/db');
const { requireAuth } = require('../lib/auth');

module.exports = function (app) {
  // ---------- Salud y bienestar ----------
  app.get('/salud', requireAuth, async (req, res, next) => {
    try {
      const [logs, appointments] = await Promise.all([
        db.query('SELECT * FROM health_logs WHERE user_id = ? ORDER BY log_date DESC, id DESC LIMIT 14', [req.session.userId]),
        db.query('SELECT * FROM medical_appointments WHERE user_id = ? AND appt_date >= CURDATE() ORDER BY appt_date ASC, appt_time ASC LIMIT 100', [req.session.userId]),
      ]);
      const today = new Date().toISOString().slice(0, 10);
      const upcomingAppointments = appointments.filter((a) => a.appt_date >= today);
      const latest = logs[0] || null;
      const withSleep = logs.filter((l) => l.sleep_hours !== null);
      const avgSleep = withSleep.length
        ? withSleep.reduce((s, l) => s + Number(l.sleep_hours), 0) / withSleep.length
        : null;
      res.render('salud', {
        user: res.locals.user,
        logs,
        upcomingAppointments,
        latest,
        avgSleep,
        flash: req.query.flash || null,
      });
    } catch (err) { next(err); }
  });

  app.post('/salud/registro', requireAuth, async (req, res) => {
    const { logDate, weightKg, sleepHours, mood, notes } = req.body;
    await db.query(
      'INSERT INTO health_logs (user_id, log_date, weight_kg, sleep_hours, mood, notes) VALUES (?, ?, ?, ?, ?, ?)',
      [
        req.session.userId,
        logDate || new Date().toISOString().slice(0, 10),
        weightKg ? parseFloat(weightKg) : null,
        sleepHours ? parseFloat(sleepHours) : null,
        mood || null,
        (notes || '').trim() || null,
      ]
    );
    res.redirect('/salud?flash=' + encodeURIComponent('¡Registro guardado! Verás tu evolución en las gráficas.'));
  });

  app.post('/salud/registro/:id/delete', requireAuth, async (req, res) => {
    await db.query('DELETE FROM health_logs WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    res.redirect('/salud');
  });

  app.post('/salud/citas', requireAuth, async (req, res) => {
    const { title, specialty, apptDate, apptTime, notes } = req.body;
    if (!title || !title.trim() || !apptDate) return res.redirect('/salud');
    await db.query(
      'INSERT INTO medical_appointments (user_id, title, specialty, appt_date, appt_time, notes) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.userId, title.trim(), (specialty || '').trim() || null, apptDate, apptTime || null, (notes || '').trim() || null]
    );
    res.redirect('/salud?flash=' + encodeURIComponent('¡Cita agendada! La verás en “Próximas”.'));
  });

  app.post('/salud/citas/:id/delete', requireAuth, async (req, res) => {
    await db.query('DELETE FROM medical_appointments WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    res.redirect('/salud');
  });
};
