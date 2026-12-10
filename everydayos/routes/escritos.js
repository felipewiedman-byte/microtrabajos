'use strict';
// Escritos: documentos y hojas livianos dentro de Documentos (solo Pro, por la regla de /documentos en server.js).
// Se guardan comprimidos en Cloudflare R2 (privado) o, sin R2, en la base de datos.
const W = require('../lib/writings');
const storage = require('../lib/storage');
const { safeJson } = require('../lib/security');

module.exports = function register(app, ctx) {
  const { db, requireAuth } = ctx;
  const jsonBody = require('express').json({ limit: '320kb' });
  const mine = async (req) => { const id = Number(req.params.id) || 0; const [r] = await db.query('SELECT * FROM writings WHERE id = ? AND user_id = ?', [id, req.session.userId]); return r || null; };

  app.post('/documentos/e/nuevo', requireAuth, async (req, res, next) => {
    try {
      const kind = req.body.kind === 'sheet' ? 'sheet' : 'doc';
      const [c] = await db.query('SELECT COUNT(*) n FROM writings WHERE user_id = ?', [req.session.userId]);
      if (Number(c.n) >= W.LIMITS.perUser) return res.redirect('/documentos?flash=' + encodeURIComponent(`Llegaste al máximo de ${W.LIMITS.perUser} escritos. Elimina alguno para crear otro.`));
      const r = await db.query('INSERT INTO writings (user_id, kind, title) VALUES (?, ?, ?)', [req.session.userId, kind, kind === 'sheet' ? 'Hoja sin título' : 'Documento sin título']);
      res.redirect('/documentos/e/' + r.insertId);
    } catch (err) { next(err); }
  });

  app.get('/documentos/e/:id', requireAuth, async (req, res, next) => {
    try {
      const w = await mine(req); if (!w) return next();
      let data; try { data = await W.load(w); } catch (err) { console.error('[escritos] lectura:', err.message); data = W.emptyOf(w.kind); }
      res.set('Cache-Control', 'no-store');
      res.render('escrito', { user: res.locals.user, w: { id: w.id, kind: w.kind, title: w.title, bytes: w.bytes }, dataJson: safeJson(data), maxKb: Math.round(W.LIMITS.rawBytes / 1024) });
    } catch (err) { next(err); }
  });

  app.post('/documentos/e/:id/guardar', requireAuth, jsonBody, async (req, res) => {
    try {
      const w = await mine(req); if (!w) return res.status(404).json({ error: 'No existe' });
      let data; try { data = W.clean(w.kind, (req.body || {}).data); } catch { return res.status(400).json({ error: 'Contenido inválido' }); }
      const title = W.cleanTitle((req.body || {}).title);
      let saved; try { saved = await W.persist(req.session.userId, w.id, data, w.r2_key); } catch (err) { if (err.tooBig) return res.status(413).json({ error: `Pasa del tamaño máximo (${Math.round(W.LIMITS.rawBytes / 1024)} KB de texto). Divide el contenido.` }); throw err; }
      await db.query('UPDATE writings SET title = ?, bytes = ?, r2_key = ?, body = ? WHERE id = ?', [title, saved.bytes, saved.r2_key, saved.body, w.id]);
      res.json({ ok: true, bytes: saved.bytes, title });
    } catch (err) { console.error('[escritos] guardar:', err.message); res.status(500).json({ error: 'No se pudo guardar. Inténtalo de nuevo.' }); }
  });

  app.use('/documentos/e', (err, req, res, next) => (err && err.type === 'entity.too.large' ? res.status(413).json({ error: 'Es demasiado grande. Divide el contenido en dos escritos.' }) : next(err)));

  app.post('/documentos/e/:id/eliminar', requireAuth, async (req, res, next) => {
    try {
      const w = await mine(req);
      if (w) { await db.query('DELETE FROM writings WHERE id = ? AND user_id = ?', [w.id, req.session.userId]); if (w.r2_key) storage.deletePrivate(w.r2_key).catch(() => {}); }
      res.redirect('/documentos?flash=' + encodeURIComponent('Escrito eliminado.'));
    } catch (err) { next(err); }
  });
};
