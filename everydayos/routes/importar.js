'use strict';
// Importar el extracto del banco (CSV): vista previa sin guardar + guardado validado y sin duplicar.
const B = require('../lib/bankcsv');
const dates = require('../lib/dates');
const quick = require('../lib/quick');

module.exports = function register(app, ctx) {
  const { db, requireAuth } = ctx;
  const json = require('express').json({ limit: '700kb' });
  const tooBig = (err, req, res, next) => (err && err.type === 'entity.too.large' ? res.status(413).json({ ok: false, error: 'El archivo es muy grande (máximo 400 KB).' }) : next(err));

  app.get('/finanzas/importar', requireAuth, (req, res) => res.render('importar', { user: res.locals.user, categories: quick.CATEGORIES }));

  // Lee el archivo y propone los movimientos. No escribe nada en la base de datos.
  app.post('/finanzas/importar/vista', requireAuth, json, tooBig, async (req, res, next) => {
    try {
      const r = B.parse(req.body && req.body.text, dates.localToday());
      if (!r.ok) return res.status(400).json(r);
      const from = r.rows.reduce((m, x) => (x.date < m ? x.date : m), r.rows[0].date), to = r.rows.reduce((m, x) => (x.date > m ? x.date : m), r.rows[0].date);
      const have = await db.query('SELECT tx_date, type, amount, description FROM transactions WHERE user_id = ? AND tx_date BETWEEN ? AND ? LIMIT 5000', [req.session.userId, from, to]);
      const rows = B.markDuplicates(r.rows, have);
      res.json({ ok: true, rows, skipped: r.skipped, notes: r.notes, categories: quick.CATEGORIES, duplicates: rows.filter((x) => x.dup).length });
    } catch (err) { next(err); }
  });

  // Guarda lo que la persona confirmó. Todo se vuelve a validar aquí: el navegador no es de fiar.
  app.post('/finanzas/importar/guardar', requireAuth, json, tooBig, async (req, res, next) => {
    try {
      const rows = B.cleanForSave(req.body && req.body.rows, dates.localToday());
      if (!rows.length) return res.status(400).json({ ok: false, error: 'No hay movimientos válidos para guardar.' });
      for (let i = 0; i < rows.length; i += 250) {
        const part = rows.slice(i, i + 250);
        await db.query('INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES ' + part.map(() => '(?, ?, ?, ?, ?, ?)').join(','),
          part.flatMap((x) => [req.session.userId, x.type, x.amount, x.category, x.description, x.date]));
      }
      res.json({ ok: true, saved: rows.length });
    } catch (err) { next(err); }
  });
};
