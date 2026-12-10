'use strict';
// Documentos: carpetas, subida de archivos (cuota y firma real), descarga y favoritos.
// Se registra desde server.js en el mismo orden que antes (las rutas con comodín, como /:mod, siguen al final).
module.exports = function register(app, ctx) {
  const { db, V, requireAuth, crypto, fs, multer, path } = ctx;
// ---------- Documentos ----------
const DOCS_UPLOAD_ROOT = path.join(__dirname, '..', 'uploads', 'documents');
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
    const ok = DOCS_ALLOWED_MIME.has(file.mimetype);
    if (!ok) req.fileRejected = true; // antes se descartaba en silencio y el documento quedaba "guardado" sin archivo
    cb(null, ok);
  },
});

// Cuota de almacenamiento por usuario (el límite por archivo solo no evita llenar el disco con muchos archivos).
const DOCS_QUOTA = 300 * 1024 * 1024;

// El tipo declarado por el navegador no es de fiar: se comprueba la firma real del archivo.
const SIGNATURES = {
  'application/pdf': [Buffer.from('%PDF')],
  'image/png': [Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  'image/jpeg': [Buffer.from([0xff, 0xd8, 0xff])],
  'image/webp': [Buffer.from('RIFF')],
  'application/msword': [Buffer.from([0xd0, 0xcf, 0x11, 0xe0])],
  'application/vnd.ms-excel': [Buffer.from([0xd0, 0xcf, 0x11, 0xe0])],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [Buffer.from('PK')],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': [Buffer.from('PK')],
};
async function sniffOk(filePath, mime) {
  const fh = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(1024);
    const { bytesRead } = await fh.read(buf, 0, 1024, 0);
    const head = buf.subarray(0, bytesRead);
    if (mime === 'text/plain' || mime === 'text/csv') return !head.includes(0); // texto: sin bytes nulos
    return (SIGNATURES[mime] || []).some((sig) => head.subarray(0, sig.length).equals(sig));
  } finally { await fh.close(); }
}

app.get('/documentos', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    const folderId = req.query.folder ? Number(req.query.folder) : null;
    const q = (req.query.q || '').trim();
    const folders = await db.query('SELECT * FROM doc_folders WHERE user_id = ? ORDER BY name LIMIT 300', [uid]);
    let documents;
    if (q) {
      documents = await db.query('SELECT * FROM documents WHERE user_id = ? AND title LIKE ? ORDER BY created_at DESC LIMIT 200', [uid, `%${q}%`]);
    } else if (folderId) {
      documents = await db.query('SELECT * FROM documents WHERE user_id = ? AND folder_id = ? ORDER BY created_at DESC LIMIT 200', [uid, folderId]);
    } else {
      documents = await db.query('SELECT * FROM documents WHERE user_id = ? AND folder_id IS NULL ORDER BY created_at DESC LIMIT 200', [uid]);
    }
    const favorites = await db.query('SELECT * FROM documents WHERE user_id = ? AND is_favorite = 1 ORDER BY created_at DESC LIMIT 6', [uid]);
    const recent = await db.query('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC LIMIT 6', [uid]);
    const writings = await db.query('SELECT id, kind, title, bytes, updated_at FROM writings WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100', [uid]);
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
      writings,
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

app.post('/documentos', requireAuth, async (req, res, next) => {
  try {
    const [used] = await db.query('SELECT COALESCE(SUM(file_size), 0) AS bytes FROM documents WHERE user_id = ?', [req.session.userId]);
    if (Number(used.bytes) >= DOCS_QUOTA) return res.redirect('/documentos?flash=' + encodeURIComponent('Llegaste al límite de almacenamiento (300 MB). Elimina documentos que ya no necesites.'));
  } catch (e) { return next(e); }
  docsUpload.single('file')(req, res, async (err) => {
    if (err instanceof multer.MulterError) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera el límite de 15 MB' : 'No se pudo subir el archivo';
      return res.redirect('/documentos?flash=' + encodeURIComponent(msg));
    }
    const drop = () => (req.file ? fs.promises.unlink(req.file.path).catch(() => {}) : null);
    try {
      if (req.fileRejected) return res.redirect('/documentos?flash=' + encodeURIComponent('Ese tipo de archivo no está permitido. Sube PDF, Word, Excel, texto, CSV o imágenes (PNG, JPG, WebP).'));
      const { category, fileUrl, expiresAt, notes, folderId } = req.body;
      const title = V.text(req.body.title, { max: 255, label: 'El título' });
      if (!title) { await drop(); return res.redirect('/documentos'); }
      if (req.file) {
        const [used] = await db.query('SELECT COALESCE(SUM(file_size), 0) AS bytes FROM documents WHERE user_id = ?', [req.session.userId]);
        if (Number(used.bytes) + req.file.size > DOCS_QUOTA) { await drop(); return res.redirect('/documentos?flash=' + encodeURIComponent('Este archivo supera tu espacio disponible (300 MB en total).')); }
        if (!(await sniffOk(req.file.path, req.file.mimetype))) { await drop(); return res.redirect('/documentos?flash=' + encodeURIComponent('El contenido del archivo no corresponde a su tipo. No se guardó.')); }
      }
      const link = V.text(fileUrl, { max: 500, label: 'El enlace' });
      if (link && !/^https?:\/\//i.test(link)) throw new V.InputError('El enlace debe empezar por http:// o https://');
      // la carpeta debe ser del usuario
      let folder = null;
      const fid = V.int(folderId, { min: 1, label: 'La carpeta' });
      if (fid) { const [f] = await db.query('SELECT id FROM doc_folders WHERE id = ? AND user_id = ?', [fid, req.session.userId]); folder = f ? f.id : null; }
      const filePath = req.file ? path.relative(DOCS_UPLOAD_ROOT, req.file.path) : null;
      await db.query(
        `INSERT INTO documents
          (user_id, folder_id, title, category, file_url, expires_at, notes, file_path, file_original_name, file_mime, file_size)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.session.userId, folder, title, V.text(category, { max: 80, label: 'La categoría' }),
          link, V.date(expiresAt, { label: 'La fecha de vencimiento' }), V.text(notes, { max: 500, label: 'Las notas' }),
          filePath, req.file ? req.file.originalname : null, req.file ? req.file.mimetype : null, req.file ? req.file.size : null,
        ]
      );
      res.redirect('/documentos?flash=' + encodeURIComponent('¡Documento guardado! Lo encuentras abajo, en tu lista.'));
    } catch (error) {
      await drop();
      if (error instanceof V.InputError) return res.redirect('/documentos?flash=' + encodeURIComponent(error.message));
      console.error('[documentos]', error);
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
    if (!(await fs.promises.access(absPath).then(() => true, () => false))) return next();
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
