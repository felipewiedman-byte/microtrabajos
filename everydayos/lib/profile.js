'use strict';
// Perfil del usuario: nombre, teléfono, contraseña, foto de perfil y banner.
// Las imágenes se guardan en uploads/profile/<userId>/ y solo las ve su dueño.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const { checkPassword, invalidateUser } = require('./auth');
const { failLimiter } = require('./security');
const { MysqlSessionStore } = require('./session-store');

const ROOT = path.join(__dirname, '..', 'uploads', 'profile');
const MAX = { avatar: 2 * 1024 * 1024, banner: 5 * 1024 * 1024 };

// Verifica el tipo real por los primeros bytes (no confía en el nombre ni en el mime del navegador).
function sniff(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: '.jpg', mime: 'image/jpeg' };
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: '.png', mime: 'image/png' };
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return { ext: '.webp', mime: 'image/webp' };
  return null;
}

function mount(app, { requireAuth, db }) {
  const upload = (kind) => multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX[kind], files: 1 } }).single('file');
  const back = (res, msg) => res.redirect('/perfil?flash=' + encodeURIComponent(msg));
  const col = { avatar: 'avatar_path', banner: 'banner_path' };

  async function removeFile(uid, kind) {
    const rows = await db.query(`SELECT ${col[kind]} AS f FROM users WHERE id = ?`, [uid]);
    const f = rows[0] && rows[0].f;
    if (f) fs.promises.unlink(path.join(ROOT, String(uid), path.basename(f))).catch(() => {});
    await db.query(`UPDATE users SET ${col[kind]} = NULL WHERE id = ?`, [uid]);
    invalidateUser(uid);
  }

  app.get('/perfil', requireAuth, (req, res) => {
    res.render('perfil', { user: res.locals.user, flash: req.query.flash || null, error: req.query.error || null });
  });

  app.post('/perfil', requireAuth, async (req, res, next) => {
    try {
      const name = String(req.body.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const phone = String(req.body.phone || '').trim().replace(/[^\d+()\-\s]/g, '').slice(0, 30);
      const wRaw = parseFloat(String(req.body.weight || '').replace(',', '.'));
      const weight = wRaw >= 20 && wRaw <= 400 ? Math.round(wRaw * 10) / 10 : null;
      if (name.length < 2) return res.redirect('/perfil?error=' + encodeURIComponent('El nombre debe tener al menos 2 letras.'));
      await db.query('UPDATE users SET name = ?, phone = ?, weight_kg = ? WHERE id = ?', [name, phone || null, weight, req.session.userId]);
      invalidateUser(req.session.userId);
      back(res, 'Datos guardados.');
    } catch (e) { next(e); }
  });

  // La contraseña actual se pide aquí: solo cuentan los fallos (6 cada 15 min por usuario) para que una sesión robada no sirva para adivinarla.
  const claveLimiter = failLimiter({ max: 6, key: (req) => 'u' + req.session.userId });
  app.post('/perfil/clave', requireAuth, claveLimiter.guard, async (req, res, next) => {
    try {
      const rows = await db.query('SELECT password_hash FROM users WHERE id = ?', [req.session.userId]);
      const { actual, nueva } = req.body;
      if (!rows[0] || !(await bcrypt.compare(String(actual || ''), rows[0].password_hash))) { claveLimiter.fail(req); return res.redirect('/perfil?error=' + encodeURIComponent('La contraseña actual no es correcta.')); }
      const weak = checkPassword(nueva);
      if (weak) return res.redirect('/perfil?error=' + encodeURIComponent(weak));
      claveLimiter.clear(req);
      await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(String(nueva), 10), req.session.userId]);
      // Cierra las demás sesiones abiertas (si alguien tenía acceso, deja de tenerlo); esta sigue activa.
      await MysqlSessionStore.destroyForUser(req.session.userId, req.sessionID);
      back(res, 'Contraseña actualizada. Cerramos tus otras sesiones abiertas.');
    } catch (e) { next(e); }
  });

  for (const kind of ['avatar', 'banner']) {
    app.post(`/perfil/${kind}`, requireAuth, (req, res, next) => {
      upload(kind)(req, res, async (err) => {
        try {
          if (err) return res.redirect('/perfil?error=' + encodeURIComponent(err.code === 'LIMIT_FILE_SIZE' ? `La imagen supera ${MAX[kind] / 1048576} MB.` : 'No se pudo subir la imagen.'));
          if (!req.file) return res.redirect('/perfil?error=' + encodeURIComponent('Elige una imagen.'));
          const t = sniff(req.file.buffer);
          if (!t) return res.redirect('/perfil?error=' + encodeURIComponent('Solo se aceptan imágenes JPG, PNG o WebP.'));
          const uid = req.session.userId;
          const dir = path.join(ROOT, String(uid));
          await fs.promises.mkdir(dir, { recursive: true });
          const fname = `${kind}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${t.ext}`;
          await fs.promises.writeFile(path.join(dir, fname), req.file.buffer);
          await removeFile(uid, kind);
          await db.query(`UPDATE users SET ${col[kind]} = ? WHERE id = ?`, [fname, uid]);
          invalidateUser(uid);
          back(res, kind === 'avatar' ? 'Foto de perfil actualizada.' : 'Banner actualizado.');
        } catch (e) { next(e); }
      });
    });
    app.post(`/perfil/${kind}/quitar`, requireAuth, async (req, res, next) => {
      try { await removeFile(req.session.userId, kind); back(res, kind === 'avatar' ? 'Foto quitada.' : 'Banner quitado.'); } catch (e) { next(e); }
    });
  }

  // Sirve la imagen solo a su dueño; el nombre lleva marca de tiempo, así que se puede cachear.
  app.get('/perfil/img/:kind/:file', requireAuth, (req, res) => {
    const kind = req.params.kind;
    const u = res.locals.user;
    if (!col[kind] || !u || u[col[kind]] !== req.params.file) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.set('X-Content-Type-Options', 'nosniff');
    res.sendFile(path.join(ROOT, String(u.id), path.basename(req.params.file)), (e) => { if (e && !res.headersSent) res.status(404).end(); });
  });
}

module.exports = { mount, sniff };
