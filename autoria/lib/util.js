const db = require('./db');
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const need = (req, res, next) => (req.session.user ? next() : res.redirect('/entrar'));
const adminOnly = (req, res, next) =>
  (req.session.user?.is_admin ? next() : res.status(403).render('msg', { title: 'Sin acceso', text: 'Esta zona es solo para administradores.' }));
const audit = (req, action, detail) =>
  db.query('INSERT INTO audit_log (user_id, action, detail, ip) VALUES (?,?,?,?)',
    [req.session?.user?.id || null, action, detail ? String(detail).slice(0, 255) : null, req.ip]).catch(() => {});
// Límite por IP en memoria (rutas costosas o públicas): max peticiones por minuto
const buckets = new Map(); setInterval(() => buckets.clear(), 60e3).unref();
const rate = (name, max) => (req, res, next) => {
  const k = name + '|' + req.ip; const n = (buckets.get(k) || 0) + 1; buckets.set(k, n);
  if (n > max) return res.status(429).render('msg', { title: 'Espera un momento', text: 'Hiciste muchas solicitudes seguidas. Prueba de nuevo en un minuto.' });
  next();
};
rate.reset = () => buckets.clear();   // solo para pruebas
// Inicia sesión de un usuario: la cookie pasa de 1 día (visitante) a 30 días
// Se renueva el identificador de sesión al entrar (evita la fijación de sesión) y se emite un token CSRF nuevo
const setUser = (req, u) => new Promise((ok, fail) => req.session.regenerate((e) => {
  if (e) return fail(e);
  req.session.csrf = require('crypto').randomBytes(16).toString('hex');
  req.session.user = u; req.session.cookie.maxAge = 30 * 864e5; dropUserState(u.id); ok();
}));
// Estado vivo de la cuenta (bloqueo y rol de admin) con caché corta: un usuario bloqueado o sin permisos
// de admin pierde el acceso sin esperar a que caduque su sesión, sin consultar la base en cada petición
const states = new Map();
const userState = async (id) => {
  const c = states.get(id); if (c && Date.now() - c.t < 30e3) return c.v;
  const [[v]] = await db.query('SELECT disabled, is_admin, avatar_v FROM users WHERE id=?', [id]);
  if (states.size > 5000) states.clear(); states.set(id, { t: Date.now(), v: v || null }); return v || null;
};
// Cierra todas las sesiones abiertas de una cuenta (p. ej. al cambiar su contraseña)
const killSessions = (id) => db.query('DELETE FROM sessions WHERE data LIKE ?', [`%"user":{"id":${Number(id)},%`]);
const dropUserState = (id) => states.delete(Number(id));
const sameToken = (a, b) => { a = Buffer.from(String(a || '')); b = Buffer.from(String(b || '')); return a.length > 0 && a.length === b.length && require('crypto').timingSafeEqual(a, b); };
const DECL_VER = '2026-12';
const evCtx = (req, declared) => ({ ip: req.ip, ua: req.get('user-agent'), declVer: declared ? DECL_VER : null });
const fmtBytes = (n) => { n = Number(n) || 0; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + ' ' + u[i]; };
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const fmtDateTime = (d) => (d ? new Date(d).toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : '');
const money = (n, cur = 'COP') => (Number(n) === 0 ? '$0' : '$' + Number(n).toLocaleString('es-CO') + (cur === 'COP' ? '' : ' ' + cur));
module.exports = { killSessions, setUser, userState, dropUserState, sameToken, rate, DECL_VER, evCtx, wrap, need, adminOnly, audit, fmtBytes, fmtDate, fmtDateTime, money };
