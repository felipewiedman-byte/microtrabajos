// Sesiones guardadas en MariaDB: sobreviven a los reinicios del servidor
const session = require('express-session');
const db = require('./db');
class DbStore extends session.Store {
  constructor() { super(); this.t = new Map(); setInterval(() => db.query('DELETE FROM sessions WHERE expires_at < ?', [Date.now()]).catch(() => {}), 3600e3).unref(); }
  exp(s) { return s && s.cookie && s.cookie.expires ? new Date(s.cookie.expires).getTime() : Date.now() + 30 * 864e5; }
  get(sid, cb) { db.query('SELECT data FROM sessions WHERE sid=? AND expires_at > ?', [sid, Date.now()]).then(([[r]]) => cb(null, r ? JSON.parse(r.data) : null)).catch(cb); }
  set(sid, s, cb) { db.query('INSERT INTO sessions (sid,data,expires_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE data=VALUES(data), expires_at=VALUES(expires_at)', [sid, JSON.stringify(s), this.exp(s)]).then(() => cb && cb(null)).catch((e) => cb && cb(e)); }
  touch(sid, s, cb) {
    const now = Date.now(); const last = this.t.get(sid); if (last && now - last < 600e3) return cb && cb(null);   // refrescar la caducidad como mucho cada 10 min
    this.t.set(sid, now); if (this.t.size > 5000) this.t.clear();
    db.query('UPDATE sessions SET expires_at=? WHERE sid=?', [this.exp(s), sid]).then(() => cb && cb(null)).catch((e) => cb && cb(e)); }
  destroy(sid, cb) { db.query('DELETE FROM sessions WHERE sid=?', [sid]).then(() => cb && cb(null)).catch((e) => cb && cb(e)); }
}
module.exports = DbStore;
