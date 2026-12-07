'use strict';
// Salud y bienestar: registros y citas médicas.
// Se registra desde server.js en el mismo orden que antes (las rutas con comodín, como /:mod, siguen al final).
module.exports = function register(app, ctx) {
  const { db, V, dates, requireAuth } = ctx;
// ---------- Salud y bienestar ----------
app.get('/salud', requireAuth, async (req, res, next) => {
  try {
    const [logs, appointments] = await Promise.all([
      db.query('SELECT * FROM health_logs WHERE user_id = ? ORDER BY log_date DESC, id DESC LIMIT 14', [req.session.userId]),
      // solo se muestran las próximas citas: las pasadas no se traen
      db.query('SELECT * FROM medical_appointments WHERE user_id = ? AND appt_date >= ? ORDER BY appt_date ASC, appt_time ASC LIMIT 50', [req.session.userId, dates.localToday()]),
    ]);
    const today = dates.localToday();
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
      V.date(logDate, { def: dates.localToday(), label: 'La fecha' }),
      V.num(weightKg, { min: 1, digits: 5, label: 'El peso' }),
      V.num(sleepHours, { min: 0, max: 24, digits: 4, label: 'Las horas de sueño' }),
      V.oneOf(mood, ['mal', 'regular', 'bien', 'excelente'], { label: 'El ánimo' }),
      V.text(notes, { max: 500, label: 'Las notas' }),
    ]
  );
  res.redirect('/salud?flash=' + encodeURIComponent('¡Registro guardado! Verás tu evolución en las gráficas.'));
});

app.post('/salud/registro/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM health_logs WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/salud');
});

app.post('/salud/citas', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title || !req.body.apptDate) return res.redirect('/salud');
  await db.query(
    'INSERT INTO medical_appointments (user_id, title, specialty, appt_date, appt_time, notes) VALUES (?, ?, ?, ?, ?, ?)',
    [req.session.userId, title, V.text(req.body.specialty, { max: 120, label: 'La especialidad' }), V.date(req.body.apptDate, { required: true, label: 'La fecha de la cita' }), V.time(req.body.apptTime), V.text(req.body.notes, { max: 500, label: 'Las notas' })]
  );
  res.redirect('/salud?flash=' + encodeURIComponent('¡Cita agendada! La verás en “Próximas”.'));
});

app.post('/salud/citas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM medical_appointments WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/salud');
});
};
