'use strict';
// Certificado de curso: el alumno lo abre (y lo guarda como PDF desde el navegador) y cualquiera puede verificarlo por código.
const Cert = require('../lib/certificados');
const settings = require('../lib/settings');

module.exports = function register(app, ctx) {
  const { db, requireAuth } = ctx;

  async function show(res, row) {
    const all = await settings.getAllSettings();
    const site = String(all.site_url || '').replace(/\/+$/, '');
    const url = (site || '') + '/certificado/' + row.code;
    res.set('Cache-Control', 'private, no-store');
    res.render('certificado', {
      c: row, nombre: String(row.name || '').trim() || String(row.email || '').split('@')[0],
      fecha: Cert.fechaLarga(row.issued_at), qr: await Cert.qrSvg(url), host: site.replace(/^https?:\/\//, '') || 'life.cloubly.com',
      marca: all.site_name || 'Cloubly', logo: all.logo_wide_url || '', firmante: all.cert_signer || '', cargo: all.cert_signer_role || 'Director',
    });
  }

  // Del alumno: se emite en el momento si terminó el curso.
  app.get('/cursos/:id/certificado', requireAuth, async (req, res, next) => {
    try {
      const pid = Number(req.params.id) || 0, uid = req.session.userId;
      const [own] = await db.query('SELECT 1 AS ok FROM purchases WHERE user_id = ? AND product_id = ?', [uid, pid]);
      const code = own ? await Cert.issue(uid, pid) : null;
      if (!code) return res.redirect('/cursos/' + pid);
      await show(res, await Cert.byCode(code));
    } catch (err) { next(err); }
  });

  // Pública: confirma que el certificado existe (nombre, curso y fecha; nada más).
  app.get('/certificado/:code', async (req, res, next) => {
    try {
      const row = await Cert.byCode(String(req.params.code || '').toUpperCase());
      if (!row) return next();
      await show(res, row);
    } catch (err) { next(err); }
  });
};
