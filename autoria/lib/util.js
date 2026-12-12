const db = require('./db');
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const need = (req, res, next) => (req.session.user ? next() : res.redirect('/entrar'));
const adminOnly = (req, res, next) =>
  (req.session.user?.is_admin ? next() : res.status(403).render('msg', { title: 'Sin acceso', text: 'Esta zona es solo para administradores.' }));
const audit = (req, action, detail) =>
  db.query('INSERT INTO audit_log (user_id, action, detail, ip) VALUES (?,?,?,?)',
    [req.session?.user?.id || null, action, detail ? String(detail).slice(0, 255) : null, req.ip]).catch(() => {});
const DECL_VER = '2026-12';
const evCtx = (req, declared) => ({ ip: req.ip, ua: req.get('user-agent'), declVer: declared ? DECL_VER : null });
const fmtBytes = (n) => { n = Number(n) || 0; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + ' ' + u[i]; };
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const fmtDateTime = (d) => (d ? new Date(d).toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : '');
const money = (n, cur = 'COP') => (Number(n) === 0 ? '$0' : '$' + Number(n).toLocaleString('es-CO') + (cur === 'COP' ? '' : ' ' + cur));
module.exports = { DECL_VER, evCtx, wrap, need, adminOnly, audit, fmtBytes, fmtDate, fmtDateTime, money };
