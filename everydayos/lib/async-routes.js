'use strict';
// Un handler async que falla no debe dejar la página colgada ni tumbar el proceso: su error pasa al
// manejador de errores de Express. Se aplica a app.get/post/put/patch/delete (usado por la app y el admin).
function wrapAsyncRoutes(app) {
  ['get', 'post', 'put', 'patch', 'delete'].forEach((m) => {
    const orig = app[m].bind(app);
    app[m] = (...args) => {
      if (m === 'get' && args.length === 1) return orig(...args); // app.get('ajuste')
      return orig(...args.map((h) => (typeof h === 'function' && h.length < 4
        ? (req, res, next) => Promise.resolve(h(req, res, next)).catch(next)
        : h)));
    };
  });
}
module.exports = { wrapAsyncRoutes };
