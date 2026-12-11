'use strict';
// Cursos comprados: temario con avance, lección (YouTube, PDF, Word o texto) y descarga protegida de archivos.
const fs = require('fs');
const C = require('../lib/cursos');

module.exports = function register(app, ctx) {
  const { db, requireAuth } = ctx;

  // El curso y la compra del usuario (sin compra no hay acceso a nada del contenido).
  async function owned(userId, productId) {
    const [p] = await db.query("SELECT p.id, p.title, p.description, p.image_url, p.cert_on FROM products p JOIN purchases s ON s.product_id = p.id AND s.user_id = ? WHERE p.id = ? AND p.is_course = 1", [userId, Number(productId) || 0]);
    return p || null;
  }

  app.get('/cursos/:id', requireAuth, async (req, res, next) => {
    try {
      const uid = req.session.userId, course = await owned(uid, req.params.id);
      if (!course) return res.redirect('/tienda/' + (Number(req.params.id) || 0));
      const t = await C.tree(course.id, uid);
      const flat = [].concat(...t.modules.map((m) => m.lessons));
      const want = Number(req.query.l) || 0;
      const cur = flat.find((l) => l.id === want) || flat.find((l) => !l.done) || flat[0] || null;
      let lesson = null;
      if (cur) {
        [lesson] = await db.query('SELECT id, title, kind, video_id, file_name, body FROM course_lessons WHERE id = ? AND product_id = ?', [cur.id, course.id]);
        const i = flat.indexOf(cur);
        lesson.done = cur.done; lesson.next = flat[i + 1] ? flat[i + 1].id : null; lesson.prev = i > 0 ? flat[i - 1].id : null;
      }
      res.render('curso', { user: res.locals.user, course, t, lesson, flash: req.query.flash || null });
    } catch (err) { next(err); }
  });

  // Marcar / desmarcar la lección como vista.
  app.post('/cursos/:id/leccion/:lid/hecho', requireAuth, async (req, res, next) => {
    try {
      const uid = req.session.userId, course = await owned(uid, req.params.id);
      if (!course) return res.redirect('/tienda');
      const lid = Number(req.params.lid) || 0;
      const [l] = await db.query('SELECT id FROM course_lessons WHERE id = ? AND product_id = ?', [lid, course.id]);
      if (!l) return res.redirect('/cursos/' + course.id);
      if ((req.body || {}).undo) await db.query('DELETE FROM course_progress WHERE user_id = ? AND lesson_id = ?', [uid, lid]);
      else await db.query('INSERT IGNORE INTO course_progress (user_id, lesson_id) VALUES (?, ?)', [uid, lid]);
      const t = await C.tree(course.id, uid);
      const flat = [].concat(...t.modules.map((m) => m.lessons)), i = flat.findIndex((x) => x.id === lid);
      const nxt = !(req.body || {}).undo && flat[i + 1] ? flat[i + 1].id : lid;
      res.redirect('/cursos/' + course.id + '?l=' + nxt + (t.total && t.doneCount === t.total ? '&flash=' + encodeURIComponent('¡Terminaste el curso! Felicitaciones.') : ''));
    } catch (err) { next(err); }
  });

  // Archivo de la lección: solo para quien compró. PDF se muestra en la página; Word se descarga.
  app.get('/cursos/:id/leccion/:lid/archivo', requireAuth, async (req, res, next) => {
    try {
      const course = await owned(req.session.userId, req.params.id);
      if (!course) return next();
      const [l] = await db.query('SELECT kind, file_key, file_name FROM course_lessons WHERE id = ? AND product_id = ?', [Number(req.params.lid) || 0, course.id]);
      if (!l || !l.file_key || !C.safeKey(l.file_key)) return next();
      const abs = C.fileOf(course.id, l.file_key);
      if (!(await fs.promises.access(abs).then(() => true, () => false))) return next();
      res.set('Cache-Control', 'private, no-store');
      if (l.kind === 'mp4') return res.sendFile(abs, { headers: { 'Content-Type': /\.webm$/i.test(abs) ? 'video/webm' : 'video/mp4' } }); // sendFile atiende Range: el video se adelanta y retrocede
      if (l.kind === 'pdf' && !req.query.descargar) { res.type('application/pdf'); res.set('Content-Disposition', 'inline'); return fs.createReadStream(abs).pipe(res); }
      res.download(abs, l.file_name || 'archivo');
    } catch (err) { next(err); }
  });
};
