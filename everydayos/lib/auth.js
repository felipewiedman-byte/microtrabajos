const bcrypt = require('bcryptjs');
const db = require('./db');

function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  return res.redirect('/login');
}

function redirectIfAuthed(req, res, next) {
  if (req.session && req.session.userId) return res.redirect('/dashboard');
  return next();
}

async function registerUser({ name, email, password }) {
  email = String(email || '').trim().toLowerCase();
  name = String(name || '').trim();
  if (!name || !email || !password) throw new Error('Completa todos los campos');
  if (password.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');

  const existing = await db.query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing.length) throw new Error('Ya existe una cuenta con ese correo');

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = await db.query(
    'INSERT INTO users (name, email, password_hash, plan) VALUES (?, ?, ?, ?)',
    [name, email, passwordHash, 'free']
  );
  return { id: result.insertId, name, email, plan: 'free' };
}

async function verifyLogin(email, password) {
  const rows = await db.query('SELECT * FROM users WHERE email = ?', [
    String(email || '').trim().toLowerCase(),
  ]);
  const user = rows[0];
  if (!user) return null;
  const ok = bcrypt.compareSync(password || '', user.password_hash);
  return ok ? user : null;
}

async function getUserById(id) {
  const rows = await db.query('SELECT id, name, email, plan, is_suspended, created_at, avatar_path, banner_path, phone FROM users WHERE id = ?', [id]);
  return rows[0] || null;
}

module.exports = { requireAuth, redirectIfAuthed, registerUser, verifyLogin, getUserById };
