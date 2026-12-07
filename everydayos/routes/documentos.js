'use strict';
// Rutas de la sección «documentos». Se registran en server.js en el mismo orden de antes (el orden de las rutas importa).
const db = require('../lib/db');
const { requireAuth } = require('../lib/auth');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

module.exports = function (app) {
  // ---------- Documentos ----------
  const DOCS_UPLOAD_ROOT = path.join(path.join(__dirname, '..'), 'uploads', 'documents');
  const DOCS_ALLOWED_MIME = new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'text/csv',
    'image/png',
    'image/jpeg',
    'image/webp',
  ]);
  const DOCS_MAX_SIZE = 15 * 1024 * 1024; // 15 MB

  const docsUpload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => {
        const dir = path.join(DOCS_UPLOAD_ROOT, String(req.session.userId));
        fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
      },
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).slice(0, 10);
        cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
      },
    }),
    limits: { fileSize: DOCS_MAX_SIZE },
    fileFilter: (req, file, cb) => {
      cb(null, DOCS_ALLOWED_MIME.has(file.mimetype));
    },
  });

  app.get('/documentos', requireAuth, async (req, res, next) => {
    try {
      const uid = req.session.userId;
      const folderId = req.query.folder ? Number(req.query.folder) : null;
      const q = (req.query.q || '').trim();
      const folders = await db.query('SELECT * FROM doc_folders WHERE user_id = ? ORDER BY name', [uid]);
      let documents;
      if (q) {
        documents = await db.query('SELECT * FROM documents WHERE user_id = ? AND title LIKE ? ORDER BY created_at DESC LIMIT 100', [uid, `%${q}%`]);
      } else if (folderId) {
        documents = await db.query('SELECT * FROM documents WHERE user_id = ? AND folder_id = ? ORDER BY created_at DESC LIMIT 100', [uid, folderId]);
      } else {
        documents = await db.query('SELECT * FROM documents WHERE user_id = ? AND folder_id IS NULL ORDER BY created_at DESC LIMIT 100', [uid]);
      }
      const favorites = await db.query('SELECT * FROM documents WHERE user_id = ? AND is_favorite = 1 ORDER BY created_at DESC LIMIT 6', [uid]);
      const recent = await db.query('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC LIMIT 6', [uid]);
      const currentFolder = folderId ? folders.find((f) => f.id === folderId) : null;

      const [totalRow] = await db.query('SELECT COUNT(*) AS c, COALESCE(SUM(file_size), 0) AS bytes FROM documents WHERE user_id = ?', [uid]);
      const categoryRows = await db.query(
        "SELECT COALESCE(category, 'General') AS category, COUNT(*) AS c FROM documents WHERE user_id = ? GROUP BY COALESCE(category, 'General') ORDER BY c DESC LIMIT 6",
        [uid]
      );
      const expiringSoon = await db.query(
        'SELECT COUNT(*) AS c FROM documents WHERE user_id = ? AND expires_at IS NOT NULL AND expires_at >= CURDATE() AND expires_at <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)',
        [uid]
      );

      res.render('documentos', {
        user: res.locals.user,
        folders,
        documents,
        favorites,
        recent,
        currentFolder,
        view: req.query.view === 'list' ? 'list' : 'grid',
        q,
        totalDocs: totalRow.c,
        totalBytes: totalRow.bytes,
        categoryRows,
        expiringSoonCount: expiringSoon[0].c,
        flash: req.query.flash || null,
      });
    } catch (err) { next(err); }
  });

  app.post('/documentos/carpetas', requireAuth, async (req, res) => {
    const { name } = req.body;
    if (!name || !name.trim()) return res.redirect('/documentos');
    await db.query('INSERT INTO doc_folders (user_id, name) VALUES (?, ?)', [req.session.userId, name.trim()]);
    res.redirect('/documentos');
  });

  app.post('/documentos/carpetas/:id/delete', requireAuth, async (req, res) => {
    await db.query('DELETE FROM doc_folders WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    res.redirect('/documentos');
  });

  app.post('/documentos', requireAuth, (req, res) => {
    docsUpload.single('file')(req, res, async (err) => {
      if (err instanceof multer.MulterError) {
        const msg = err.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera el límite de 15 MB' : 'No se pudo subir el archivo';
        return res.redirect('/documentos?flash=' + encodeURIComponent(msg));
      }
      try {
        const { title, category, fileUrl, expiresAt, notes, folderId } = req.body;
        if (!title || !title.trim()) {
          if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
          return res.redirect('/documentos');
        }
        const filePath = req.file ? path.relative(DOCS_UPLOAD_ROOT, req.file.path) : null;
        await db.query(
          `INSERT INTO documents
            (user_id, folder_id, title, category, file_url, expires_at, notes, file_path, file_original_name, file_mime, file_size)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.session.userId, folderId || null, title.trim(), (category || '').trim() || null,
            (fileUrl || '').trim() || null, expiresAt || null, (notes || '').trim() || null,
            filePath, req.file ? req.file.originalname : null, req.file ? req.file.mimetype : null, req.file ? req.file.size : null,
          ]
        );
        res.redirect('/documentos?flash=' + encodeURIComponent('¡Documento guardado! Lo encuentras abajo, en tu lista.'));
      } catch (error) {
        if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
        res.redirect('/documentos?flash=' + encodeURIComponent('No pudimos guardar el documento. Revisa que el archivo sea válido e inténtalo de nuevo.'));
      }
    });
  });

  app.post('/documentos/:id/favorito', requireAuth, async (req, res) => {
    await db.query('UPDATE documents SET is_favorite = NOT is_favorite WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    res.redirect('/documentos');
  });

  app.get('/documentos/:id/descargar', requireAuth, async (req, res, next) => {
    try {
      const [doc] = await db.query('SELECT * FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
      if (!doc || !doc.file_path) return next();
      const absPath = path.join(DOCS_UPLOAD_ROOT, String(req.session.userId), path.basename(doc.file_path));
      if (!fs.existsSync(absPath)) return next();
      res.download(absPath, doc.file_original_name || doc.title);
    } catch (err) { next(err); }
  });

  app.post('/documentos/:id/delete', requireAuth, async (req, res) => {
    const [doc] = await db.query('SELECT * FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (doc) {
      await db.query('DELETE FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
      if (doc.file_path) {
        const absPath = path.join(DOCS_UPLOAD_ROOT, String(req.session.userId), path.basename(doc.file_path));
        await fs.promises.unlink(absPath).catch(() => {});
      }
    }
    res.redirect('/documentos');
  });
};
