// Página pública /calculadoras: herramientas de referencia sin base de datos ni sesión (útiles y buenas para aparecer en Google).
module.exports.mount = (app) => {
  app.get('/calculadoras', (req, res) => res.render('calculadoras', { logged: !!(req.session && req.session.userId) }));
};
