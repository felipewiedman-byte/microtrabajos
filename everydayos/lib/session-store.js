const session = require('express-session');
const db = require('./db');

// Store de sesiones en MySQL (reutiliza el pool existente, sin dependencias
// nuevas). Las sesiones sobreviven a reinicios de pm2 y no crecen en RAM.
// Las apps usuario y admin comparten la tabla; sus cookies/sids son distintos.
class MysqlSessionStore extends session.Store {
  constructor({ ttlMs = 1000 * 60 * 60 * 24 * 30, cleanupMs = 1000 * 60 * 15 } = {}) {
    super();
    this.ttlMs = ttlMs;
    const timer = setInterval(() => {
      db.query('DELETE FROM sessions WHERE expires_at < NOW()').catch(() => {});
    }, cleanupMs);
    timer.unref();
  }

  expiry(sess) {
    const exp = sess && sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + this.ttlMs;
    return new Date(exp).toISOString().slice(0, 19).replace('T', ' ');
  }

  get(sid, cb) {
    db.query('SELECT data FROM sessions WHERE sid = ? AND expires_at > NOW()', [sid])
      .then((rows) => cb(null, rows.length ? JSON.parse(rows[0].data) : null))
      .catch((err) => cb(err));
  }

  set(sid, sess, cb) {
    db.query(
      'INSERT INTO sessions (sid, data, expires_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data), expires_at = VALUES(expires_at)',
      [sid, JSON.stringify(sess), this.expiry(sess)]
    ).then(() => cb && cb(null)).catch((err) => cb && cb(err));
  }

  touch(sid, sess, cb) {
    db.query('UPDATE sessions SET expires_at = ? WHERE sid = ?', [this.expiry(sess), sid])
      .then(() => cb && cb(null)).catch((err) => cb && cb(err));
  }

  destroy(sid, cb) {
    db.query('DELETE FROM sessions WHERE sid = ?', [sid])
      .then(() => cb && cb(null)).catch((err) => cb && cb(err));
  }
}

// Opciones de cookie comunes. `secure` solo con COOKIE_SECURE=1 (cuando se
// sirva por HTTPS); activarlo sobre HTTP plano impediría iniciar sesión.
function cookieOptions(maxAge) {
  return {
    maxAge,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === '1',
  };
}

function warnIfDefaultSecret(name, value) {
  if (!value) console.warn(`[seguridad] ${name} no está definido en .env: se usa un secreto público por defecto. Defínelo.`);
}

module.exports = { MysqlSessionStore, cookieOptions, warnIfDefaultSecret };
