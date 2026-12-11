'use strict';
// Admin → Cursos: crear un curso (producto de la tienda), sus módulos y lecciones (YouTube, PDF, Word o texto).
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const C = require('../lib/cursos');

module.exports = function register(app, { db, V, requireAdminAuth, audit, resolveUploadedUrl, imageUpload }) {
  const lessonUpload = multer({
    storage: multer.diskStorage({
      destination(req, file, cb) { const d = C.dirOf(req.params.id); fs.mkdir(d, { recursive: true }, (e) => cb(e, d)); },
      filename(req, file, cb) { cb(null, crypto.randomBytes(12).toString('hex') + path.extname(file.originalname).toLowerCase()); },
    }),
    limits: { fileSize: C.MAX_FILE },
  });
  const back = (res, id, msg, err) => res.redirect('/cursos/' + id + '?' + (err ? 'error=' : 'flash=') + encodeURIComponent(msg));
  const course = async (id) => (await db.query('SELECT * FROM products WHERE id = ? AND is_course = 1', [Number(id) || 0]))[0];

  app.get('/cursos', requireAdminAuth, async (req, res, next) => {
    try {
      const rows = await db.query(`SELECT p.id, p.title, p.status, p.price_cents, p.currency, p.is_free,
        (SELECT COUNT(*) FROM course_modules m WHERE m.product_id = p.id) AS modules,
        (SELECT COUNT(*) FROM course_lessons l WHERE l.product_id = p.id) AS lessons,
        (SELECT COUNT(*) FROM purchases s WHERE s.product_id = p.id) AS sales
        FROM products p WHERE p.is_course = 1 ORDER BY p.id DESC LIMIT 200`);
      res.render('cursos', { courses: rows, flash: req.query.flash || null });
    } catch (err) { next(err); }
  });

  app.get('/cursos/nuevo', requireAdminAuth, (req, res) => res.render('curso-form', { c: null, error: null }));

  const parse = (b) => {
    const price = V.num(b.price, { min: 0, max: 20000000, label: 'El precio' }) || 0;
    return { title: V.text(b.title, { max: 255, required: true, label: 'El título' }), description: V.text(b.description, { max: 5000, label: 'La descripción' }), priceCents: Math.round(price * 100), currency: V.oneOf(b.currency, ['COP', 'USD'], { def: 'COP', label: 'La moneda' }), status: b.status === 'borrador' ? 'borrador' : 'activo', certOn: b.cert_on ? 1 : 0 };
  };

  app.post('/cursos', requireAdminAuth, imageUpload.single('image_file'), async (req, res, next) => {
    try {
      let p; try { p = parse(req.body); } catch (e) { return res.render('curso-form', { c: req.body, error: e.message }); }
      const img = await resolveUploadedUrl(req.file, req.body.image_url).catch((e) => { throw new Error(e.message); });
      const r = await db.query("INSERT INTO products (type, title, description, image_url, price_cents, currency, is_free, status, is_course, cert_on) VALUES ('estudios', ?, ?, ?, ?, ?, ?, ?, 1, ?)", [p.title, p.description, img, p.priceCents, p.currency, p.priceCents === 0 ? 1 : 0, p.status, p.certOn]);
      audit(req, 'curso_creado', 'producto ' + r.insertId);
      back(res, r.insertId, 'Curso creado. Ahora agrega módulos y lecciones.');
    } catch (err) { res.render('curso-form', { c: req.body, error: err.message }); }
  });

  app.get('/cursos/:id', requireAdminAuth, async (req, res, next) => {
    try {
      const c = await course(req.params.id); if (!c) return next();
      const t = await C.tree(c.id, null, true);
      res.render('curso-editor', { c, t, kinds: C.KINDS, flash: req.query.flash || null, error: req.query.error || null });
    } catch (err) { next(err); }
  });

  app.post('/cursos/:id', requireAdminAuth, imageUpload.single('image_file'), async (req, res, next) => {
    try {
      const c = await course(req.params.id); if (!c) return next();
      let p; try { p = parse(req.body); } catch (e) { return back(res, c.id, e.message, true); }
      const img = await resolveUploadedUrl(req.file, req.body.image_url ?? c.image_url).catch((e) => { throw new Error(e.message); });
      await db.query('UPDATE products SET title = ?, description = ?, image_url = ?, price_cents = ?, currency = ?, is_free = ?, status = ?, cert_on = ? WHERE id = ?', [p.title, p.description, img, p.priceCents, p.currency, p.priceCents === 0 ? 1 : 0, p.status, p.certOn, c.id]);
      audit(req, 'curso_editado', 'producto ' + c.id);
      back(res, c.id, 'Curso guardado.');
    } catch (err) { back(res, req.params.id, err.message, true); }
  });

  app.post('/cursos/:id/modulos', requireAdminAuth, async (req, res, next) => {
    try {
      const c = await course(req.params.id); if (!c) return next();
      const title = String((req.body || {}).title || '').trim().slice(0, 160);
      if (!title) return back(res, c.id, 'Escribe el nombre del módulo.', true);
      const [n] = await db.query('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM course_modules WHERE product_id = ?', [c.id]);
      await db.query('INSERT INTO course_modules (product_id, title, position) VALUES (?, ?, ?)', [c.id, title, n.p]);
      back(res, c.id, 'Módulo agregado.');
    } catch (err) { next(err); }
  });

  app.post('/cursos/:id/modulos/:mid/renombrar', requireAdminAuth, async (req, res, next) => {
    try {
      const title = String((req.body || {}).title || '').trim().slice(0, 160);
      if (!title) return back(res, req.params.id, 'El nombre no puede estar vacío.', true);
      await db.query('UPDATE course_modules SET title = ? WHERE id = ? AND product_id = ?', [title, Number(req.params.mid) || 0, Number(req.params.id) || 0]);
      back(res, req.params.id, 'Nombre guardado.');
    } catch (err) { next(err); }
  });

  app.post('/cursos/:id/modulos/:mid/eliminar', requireAdminAuth, async (req, res, next) => {
    try {
      const pid = Number(req.params.id) || 0, mid = Number(req.params.mid) || 0;
      const files = await db.query('SELECT file_key FROM course_lessons WHERE module_id = ? AND product_id = ?', [mid, pid]);
      await db.query('DELETE FROM course_modules WHERE id = ? AND product_id = ?', [mid, pid]);
      for (const f of files) await C.removeFile(pid, f.file_key);
      audit(req, 'curso_modulo_eliminado', 'producto ' + pid);
      back(res, pid, 'Módulo eliminado con sus lecciones.');
    } catch (err) { next(err); }
  });

  // Subir/bajar: intercambia la posición con el vecino.
  async function move(table, where, id, dir) {
    const rows = await db.query(`SELECT id, position FROM ${table} WHERE ${where.sql} ORDER BY position, id`, where.args);
    const i = rows.findIndex((r) => r.id === id), j = i + (dir === 'subir' ? -1 : 1);
    if (i < 0 || j < 0 || j >= rows.length) return;
    // reasigna posiciones consecutivas para evitar empates
    const order = rows.map((r) => r.id); [order[i], order[j]] = [order[j], order[i]];
    for (let k = 0; k < order.length; k++) await db.query(`UPDATE ${table} SET position = ? WHERE id = ?`, [k + 1, order[k]]);
  }
  app.post('/cursos/:id/modulos/:mid/:dir(subir|bajar)', requireAdminAuth, async (req, res, next) => {
    try { const pid = Number(req.params.id) || 0; await move('course_modules', { sql: 'product_id = ?', args: [pid] }, Number(req.params.mid) || 0, req.params.dir); back(res, pid, 'Orden actualizado.'); } catch (err) { next(err); }
  });
  app.post('/cursos/:id/lecciones/:lid/:dir(subir|bajar)', requireAdminAuth, async (req, res, next) => {
    try {
      const pid = Number(req.params.id) || 0, lid = Number(req.params.lid) || 0;
      const [l] = await db.query('SELECT module_id FROM course_lessons WHERE id = ? AND product_id = ?', [lid, pid]);
      if (l) await move('course_lessons', { sql: 'module_id = ?', args: [l.module_id] }, lid, req.params.dir);
      back(res, pid, 'Orden actualizado.');
    } catch (err) { next(err); }
  });

  app.post('/cursos/:id/modulos/:mid/lecciones', requireAdminAuth, lessonUpload.single('file'), async (req, res, next) => {
    const drop = () => req.file && fs.promises.unlink(req.file.path).catch(() => {});
    try {
      const c = await course(req.params.id); if (!c) { await drop(); return next(); }
      const mid = Number(req.params.mid) || 0;
      const [mod] = await db.query('SELECT id FROM course_modules WHERE id = ? AND product_id = ?', [mid, c.id]);
      if (!mod) { await drop(); return back(res, c.id, 'Módulo no encontrado.', true); }
      const b = req.body || {}, kind = Object.keys(C.KINDS).includes(b.kind) ? b.kind : null;
      const title = String(b.title || '').trim().slice(0, 160);
      if (!title || !kind) { await drop(); return back(res, c.id, 'Escribe el título y elige el tipo de lección.', true); }
      let video = null, key = null, fname = null, body = null, kindFinal = kind;
      const big = req.file && req.file.size > C.MAX_DOC && kind !== 'mp4';
      if (big) { await drop(); return back(res, c.id, 'Ese archivo supera 25 MB. Solo los videos MP4 pueden pesar más (hasta 300 MB).', true); }
      if (kind === 'video') { video = C.videoId(b.video_url); if (!video) { await drop(); return back(res, c.id, 'El enlace de YouTube no es válido. Pega el enlace completo del video.', true); } await drop(); }
      else if (kind === 'texto') {
        if (req.file) {
          if (!C.extOk('texto', req.file.originalname)) { await drop(); return back(res, c.id, 'Para texto sube un archivo .txt.', true); }
          body = (await fs.promises.readFile(req.file.path, 'utf8')).replace(/^\uFEFF/, '').trim().slice(0, 20000);
          await drop(); // el contenido queda en la base de datos; no se guarda el archivo
        } else body = String(b.body || '').trim().slice(0, 20000);
        if (!body) return back(res, c.id, 'Escribe el texto de la lección o sube un archivo .txt.', true);
      } else {
        if (!req.file) return back(res, c.id, 'Elige el archivo (' + C.KINDS[kind] + ') para subir.', true);
        if (!C.extOk(kind, req.file.originalname)) { await drop(); return back(res, c.id, 'El archivo debe ser ' + C.FILE_EXT_TXT[kind] + '.', true); }
        key = req.file.filename; fname = req.file.originalname.slice(0, 200);
      }
      const [n] = await db.query('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM course_lessons WHERE module_id = ?', [mid]);
      await db.query('INSERT INTO course_lessons (product_id, module_id, title, kind, video_id, file_key, file_name, body, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [c.id, mid, title, kindFinal, video, key, fname, body, n.p]);
      audit(req, 'curso_leccion_creada', 'producto ' + c.id, title);
      back(res, c.id, 'Lección agregada.');
    } catch (err) { await drop(); back(res, req.params.id, err.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera 300 MB.' : err.message, true); }
  });

  // Eliminar el curso: sin ventas se borra todo (y sus archivos); con ventas se archiva para que los clientes conserven el acceso.
  app.post('/cursos/:id/eliminar', requireAdminAuth, async (req, res, next) => {
    try {
      const c = await course(req.params.id); if (!c) return next();
      const [s] = await db.query('SELECT COUNT(*) AS n FROM purchases WHERE product_id = ?', [c.id]);
      if (Number(s.n) > 0) {
        await db.query("UPDATE products SET status = 'archivado' WHERE id = ?", [c.id]);
        audit(req, 'curso_archivado', 'producto ' + c.id);
        return res.redirect('/cursos?flash=' + encodeURIComponent('El curso tiene ventas: se archivó (ya no se vende) y los clientes conservan su acceso.'));
      }
      await db.query('DELETE FROM products WHERE id = ? AND is_course = 1', [c.id]);
      await fs.promises.rm(C.dirOf(c.id), { recursive: true, force: true }).catch(() => {});
      audit(req, 'curso_eliminado', 'producto ' + c.id);
      res.redirect('/cursos?flash=' + encodeURIComponent('Curso eliminado con sus lecciones y archivos.'));
    } catch (err) { next(err); }
  });

  // Editar una lección: título y, según el tipo, el enlace de YouTube o el texto (para cambiar un archivo se elimina y se sube otro).
  app.post('/cursos/:id/lecciones/:lid/editar', requireAdminAuth, async (req, res, next) => {
    try {
      const pid = Number(req.params.id) || 0, lid = Number(req.params.lid) || 0, b = req.body || {};
      const [l] = await db.query('SELECT kind FROM course_lessons WHERE id = ? AND product_id = ?', [lid, pid]);
      if (!l) return back(res, pid, 'Lección no encontrada.', true);
      const title = String(b.title || '').trim().slice(0, 160);
      if (!title) return back(res, pid, 'El título no puede estar vacío.', true);
      if (l.kind === 'video') {
        const v = C.videoId(b.video_url); if (!v) return back(res, pid, 'El enlace de YouTube no es válido.', true);
        await db.query('UPDATE course_lessons SET title = ?, video_id = ? WHERE id = ?', [title, v, lid]);
      } else if (l.kind === 'texto') {
        const body = String(b.body || '').trim().slice(0, 20000); if (!body) return back(res, pid, 'El texto no puede estar vacío.', true);
        await db.query('UPDATE course_lessons SET title = ?, body = ? WHERE id = ?', [title, body, lid]);
      } else await db.query('UPDATE course_lessons SET title = ? WHERE id = ?', [title, lid]);
      back(res, pid, 'Lección guardada.');
    } catch (err) { next(err); }
  });

  app.post('/cursos/:id/lecciones/:lid/eliminar', requireAdminAuth, async (req, res, next) => {
    try {
      const pid = Number(req.params.id) || 0, lid = Number(req.params.lid) || 0;
      const [l] = await db.query('SELECT file_key FROM course_lessons WHERE id = ? AND product_id = ?', [lid, pid]);
      if (l) { await db.query('DELETE FROM course_lessons WHERE id = ?', [lid]); await C.removeFile(pid, l.file_key); audit(req, 'curso_leccion_eliminada', 'producto ' + pid); }
      back(res, pid, 'Lección eliminada.');
    } catch (err) { next(err); }
  });
};
