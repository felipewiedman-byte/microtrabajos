// Página pública /calculadoras: herramientas de referencia sin base de datos ni sesión (útiles y buenas para aparecer en Google).
module.exports.mount = (app) => {
  app.get('/calculadoras', (req, res) => req.session && req.session.userId ? res.render('calculadoras-app', { user: res.locals.user }) : res.render('calculadoras', { logged: false }));
};
