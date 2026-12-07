const bcrypt = require('bcryptjs');
const db = require('../../lib/db');
const { UserError, checkPassword } = require('../../lib/auth');

function requireAdminAuth(req, res, next) {
  if (req.session && req.session.adminId) return next();
  return res.redirect('/login');
}

function redirectIfAdminAuthed(req, res, next) {
  if (req.session && req.session.adminId) return res.redirect('/dashboard');
  return next();
}

async function anyAdminExists() {
  const rows = await db.query('SELECT id FROM admins LIMIT 1');
  return rows.length > 0;
}

// Crea un administrador. Con { onlyIfNone: true } (instalación inicial) lo hace en UNA sola sentencia que
// falla si ya existe alguno: dos peticiones simultáneas a /setup no pueden crear dos administradores.
async function createAdmin({ name, email, password }, { onlyIfNone = false } = {}) {
  email = String(email || '').trim().toLowerCase();
  name = String(name || '').trim();
  if (!name || !email || !password) throw new UserError('Completa todos los campos');
  if (name.length > 120 || email.length > 190 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError('Revisa el nombre y el correo');
  const weak = checkPassword(password);
  if (weak) throw new UserError(weak);
  const existing = await db.query('SELECT id FROM admins WHERE email = ?', [email]);
  if (existing.length) throw new UserError('Ya existe un administrador con ese correo');
  const passwordHash = await bcrypt.hash(password, 10);
  const result = onlyIfNone
    ? await db.query('INSERT INTO admins (name, email, password_hash) SELECT ?, ?, ? FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM admins)', [name, email, passwordHash])
    : await db.query('INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)', [name, email, passwordHash]);
  if (onlyIfNone && !result.affectedRows) throw new UserError('Este panel ya tiene un administrador. Inicia sesión.');
  return { id: result.insertId, name, email };
}

const DUMMY_HASH = bcrypt.hashSync('nx-dummy-' + Math.random(), 10);

async function verifyAdminLogin(email, password) {
  const rows = await db.query('SELECT * FROM admins WHERE email = ?', [String(email || '').trim().toLowerCase()]);
  const admin = rows[0];
  // Asíncrono (no bloquea el servidor) y con tiempo parejo si el correo no existe.
  const ok = await bcrypt.compare(String(password || ''), admin ? admin.password_hash : DUMMY_HASH);
  return admin && ok ? admin : null;
}

async function getAdminById(id) {
  const rows = await db.query('SELECT id, name, email, created_at FROM admins WHERE id = ?', [id]);
  return rows[0] || null;
}

// Cambia la clave del administrador (exige la actual). Devuelve true/false (false: la actual no coincide).
async function changeAdminPassword(adminId, current, next) {
  const rows = await db.query('SELECT password_hash FROM admins WHERE id = ?', [adminId]);
  if (!rows.length || !(await bcrypt.compare(String(current || ''), rows[0].password_hash))) return false;
  const weak = checkPassword(next);
  if (weak) throw new UserError(weak);
  await db.query('UPDATE admins SET password_hash = ? WHERE id = ?', [await bcrypt.hash(String(next), 10), adminId]);
  return true;
}

module.exports = { changeAdminPassword, requireAdminAuth, redirectIfAdminAuthed, anyAdminExists, createAdmin, verifyAdminLogin, getAdminById };
