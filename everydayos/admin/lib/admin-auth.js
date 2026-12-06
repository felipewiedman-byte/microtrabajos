const bcrypt = require('bcryptjs');
const db = require('../../lib/db');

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

async function createAdmin({ name, email, password }) {
  email = String(email || '').trim().toLowerCase();
  name = String(name || '').trim();
  if (!name || !email || !password) throw new Error('Completa todos los campos');
  if (password.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');
  const existing = await db.query('SELECT id FROM admins WHERE email = ?', [email]);
  if (existing.length) throw new Error('Ya existe un administrador con ese correo');
  const passwordHash = bcrypt.hashSync(password, 10);
  const result = await db.query('INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)', [name, email, passwordHash]);
  return { id: result.insertId, name, email };
}

async function verifyAdminLogin(email, password) {
  const rows = await db.query('SELECT * FROM admins WHERE email = ?', [String(email || '').trim().toLowerCase()]);
  const admin = rows[0];
  if (!admin) return null;
  const ok = bcrypt.compareSync(password || '', admin.password_hash);
  return ok ? admin : null;
}

async function getAdminById(id) {
  const rows = await db.query('SELECT id, name, email, created_at FROM admins WHERE id = ?', [id]);
  return rows[0] || null;
}

module.exports = { requireAdminAuth, redirectIfAdminAuthed, anyAdminExists, createAdmin, verifyAdminLogin, getAdminById };
