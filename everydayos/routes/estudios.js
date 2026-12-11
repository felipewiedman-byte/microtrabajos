'use strict';
// Aprendizaje: cursos, lecciones, sesiones de estudio, notas, materiales y objetivos.
// Se registra desde server.js en el mismo orden que antes (las rutas con comodín, como /:mod, siguen al final).
module.exports = function register(app, ctx) {
  const { db, V, dates, requireAuth } = ctx;
// ---------- Aprendizaje ----------
app.get('/estudios', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    const [courses, sessions, notes, materials, goals, weekRows] = await Promise.all([
      db.query('SELECT * FROM courses WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [uid]),
      // 8 sesiones recientes + total de minutos (subconsulta); la semana sale agrupada por día: no se traen todas las sesiones
      db.query('SELECT s.*, (SELECT COALESCE(SUM(minutes), 0) FROM study_sessions WHERE user_id = ?) AS total_minutes FROM study_sessions s WHERE s.user_id = ? ORDER BY s.session_date DESC, s.id DESC LIMIT 8', [uid, uid]),
      db.query('SELECT * FROM learning_notes WHERE user_id = ? ORDER BY created_at DESC LIMIT 10', [uid]),
      db.query('SELECT * FROM learning_materials WHERE user_id = ? ORDER BY created_at DESC LIMIT 10', [uid]),
      db.query('SELECT * FROM learning_goals WHERE user_id = ? ORDER BY (due_date IS NULL), due_date ASC, id DESC LIMIT 100', [uid]),
      db.query('SELECT session_date AS d, SUM(minutes) AS m FROM study_sessions WHERE user_id = ? AND session_date >= ? GROUP BY session_date', [uid, dates.mondayOf(dates.localToday())]),
    ]);
    // Cursos comprados en la tienda (con lecciones): avance por curso
    const bought = await db.query(`SELECT p.id, p.title, p.cert_on, (SELECT COUNT(*) FROM course_lessons l WHERE l.product_id = p.id) AS total,
        (SELECT COUNT(*) FROM course_progress cp JOIN course_lessons l2 ON l2.id = cp.lesson_id WHERE cp.user_id = ? AND l2.product_id = p.id) AS done
      FROM purchases s JOIN products p ON p.id = s.product_id AND p.is_course = 1 WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 50`, [uid, uid]);
    const courseIds = courses.map((c) => c.id);
    let lessonsByCourse = {};
    if (courseIds.length) {
      const lessons = await db.query(
        `SELECT * FROM lessons WHERE course_id IN (${courseIds.map(() => '?').join(',')}) ORDER BY order_index ASC, id ASC`,
        courseIds
      );
      lessons.forEach((l) => { (lessonsByCourse[l.course_id] = lessonsByCourse[l.course_id] || []).push(l); });
    }
    const totalMinutes = sessions.length ? Number(sessions[0].total_minutes) : 0;
    const minutesByWeekday = [0, 0, 0, 0, 0, 0, 0];
    weekRows.forEach((r) => { minutesByWeekday[dates.weekdayIdx(String(r.d).slice(0, 10))] += Number(r.m); });
    const minutesThisWeek = minutesByWeekday.reduce((a, b) => a + b, 0);
    const weekdayNames7 = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

    res.render('estudios', {
      user: res.locals.user,
      bought,
      courses,
      lessonsByCourse,
      sessions,
      notes,
      materials,
      goals,
      totalMinutes,
      minutesThisWeek,
      weekdayNames7,
      minutesByWeekday,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

// Un curso solo se puede vincular si es del usuario (evita errores de llave foránea y vincular cursos ajenos).
async function ownedCourse(userId, id) {
  const n = V.int(id, { min: 1, label: 'El curso' });
  if (!n) return null;
  const [c] = await db.query('SELECT id FROM courses WHERE id = ? AND user_id = ?', [n, userId]);
  return c ? c.id : null;
}
app.post('/estudios/cursos', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/estudios');
  await db.query('INSERT INTO courses (user_id, title, category) VALUES (?, ?, ?)', [req.session.userId, title, V.text(req.body.category, { max: 80, label: 'La categoría' })]);
  res.redirect('/estudios?flash=' + encodeURIComponent('¡Curso creado! Agrega lecciones para ir marcando tu avance.'));
});

app.post('/estudios/cursos/:id/progreso', requireAuth, async (req, res) => {
  const pct = Math.min(100, Math.max(0, parseInt(req.body.progressPct, 10) || 0));
  await db.query('UPDATE courses SET progress_pct = ? WHERE id = ? AND user_id = ?', [pct, req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/cursos/:id/estado', requireAuth, async (req, res) => {
  const { status } = req.body;
  if (!['activo', 'pausado', 'completado'].includes(status)) return res.redirect('/estudios');
  await db.query('UPDATE courses SET status = ? WHERE id = ? AND user_id = ?', [status, req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/cursos/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM courses WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/cursos/:id/lecciones', requireAuth, async (req, res, next) => {
  try {
    const [course] = await db.query('SELECT id FROM courses WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (!course) return next();
    const { title } = req.body;
    if (!title || !title.trim()) return res.redirect('/estudios');
    await db.query('INSERT INTO lessons (course_id, title) VALUES (?, ?)', [course.id, title.trim()]);
    res.redirect('/estudios');
  } catch (err) { next(err); }
});

app.post('/estudios/lecciones/:id/toggle', requireAuth, async (req, res) => {
  const [row] = await db.query(
    'SELECT l.id FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = ? AND c.user_id = ?',
    [req.params.id, req.session.userId]
  );
  if (row) {
    await db.query('UPDATE lessons SET is_done = NOT is_done WHERE id = ?', [row.id]);
    // El avance del curso sigue a sus lecciones (se puede ajustar a mano después).
    await db.query(
      'UPDATE courses c SET c.progress_pct = (SELECT ROUND(100 * SUM(l.is_done) / COUNT(*)) FROM lessons l WHERE l.course_id = c.id) WHERE c.id = (SELECT course_id FROM lessons WHERE id = ?) AND c.user_id = ?',
      [row.id, req.session.userId]
    );
  }
  res.redirect('/estudios');
});

app.post('/estudios/sesiones', requireAuth, async (req, res) => {
  const { courseId, sessionDate, minutes, notes } = req.body;
  const mins = V.int(minutes, { min: 0, max: 1440, label: 'Los minutos' });
  if (!mins) return res.redirect('/estudios');
  await db.query(
    'INSERT INTO study_sessions (user_id, course_id, session_date, minutes, notes) VALUES (?, ?, ?, ?, ?)',
    [req.session.userId, await ownedCourse(req.session.userId, courseId), V.date(sessionDate, { def: dates.localToday(), label: 'La fecha' }), mins, V.text(notes, { max: 500, label: 'Las notas' })]
  );
  res.redirect('/estudios?flash=' + encodeURIComponent('¡Sesión registrada! Sigue así.'));
});

app.post('/estudios/sesiones/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM study_sessions WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/notas', requireAuth, async (req, res) => {
  const { body, courseId } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/estudios');
  await db.query('INSERT INTO learning_notes (user_id, course_id, title, body) VALUES (?, ?, ?, ?)', [req.session.userId, await ownedCourse(req.session.userId, courseId), title, V.text(body, { max: 20000, label: 'El contenido' })]);
  res.redirect('/estudios');
});

app.post('/estudios/notas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM learning_notes WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/materiales', requireAuth, async (req, res) => {
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/estudios');
  const url = V.text(req.body.url, { max: 500, label: 'El enlace' });
  // el enlace se muestra como <a href>: solo http(s) (un "javascript:" sería un XSS al hacer clic)
  if (url && !/^https?:\/\//i.test(url)) throw new V.InputError('El enlace debe empezar por http:// o https://');
  await db.query('INSERT INTO learning_materials (user_id, course_id, title, url, type) VALUES (?, ?, ?, ?, ?)', [req.session.userId, await ownedCourse(req.session.userId, req.body.courseId), title, url, V.text(req.body.type, { max: 40, label: 'El tipo' })]);
  res.redirect('/estudios');
});

app.post('/estudios/materiales/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM learning_materials WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/objetivos', requireAuth, async (req, res) => {
  const { description, courseId, startDate, dueDate } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'El título' });
  if (!title) return res.redirect('/estudios');
  await db.query(
    'INSERT INTO learning_goals (user_id, course_id, title, description, start_date, due_date) VALUES (?, ?, ?, ?, ?, ?)',
    [req.session.userId, await ownedCourse(req.session.userId, courseId), title, V.text(description, { max: 1000, label: 'La descripción' }), V.date(startDate, { label: 'La fecha de inicio' }), V.date(dueDate, { label: 'La fecha límite' })]
  );
  res.redirect('/estudios?flash=' + encodeURIComponent('¡Objetivo creado! Actualiza su progreso cuando avances.'));
});

app.post('/estudios/objetivos/:id/progreso', requireAuth, async (req, res) => {
  const pct = Math.min(100, Math.max(0, parseInt(req.body.progressPct, 10) || 0));
  await db.query('UPDATE learning_goals SET progress_pct = ? WHERE id = ? AND user_id = ?', [pct, req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/objetivos/:id/estado', requireAuth, async (req, res) => {
  const { status } = req.body;
  if (!['activo', 'pausado', 'completado'].includes(status)) return res.redirect('/estudios');
  await db.query('UPDATE learning_goals SET status = ? WHERE id = ? AND user_id = ?', [status, req.params.id, req.session.userId]);
  res.redirect('/estudios');
});

app.post('/estudios/objetivos/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM learning_goals WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/estudios');
});
};
