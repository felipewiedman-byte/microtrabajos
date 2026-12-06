const bcrypt = require('bcryptjs');
const db = require('./db');

// Hash válido de una contraseña al azar, para igualar tiempos cuando el usuario no existe.
const DUMMY_HASH = bcrypt.hashSync('nx-dummy-' + Math.random(), 10);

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

  const passwordHash = await bcrypt.hash(password, 10);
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
  // bcrypt asíncrono: la versión Sync bloqueaba TODO el servidor ~100 ms por intento.
  // Con correo inexistente se compara contra un hash falso para que el tiempo de
  // respuesta no revele si la cuenta existe.
  const ok = await bcrypt.compare(String(password || ''), user ? user.password_hash : DUMMY_HASH);
  return user && ok ? user : null;
}

async function getUserById(id) {
  const rows = await db.query('SELECT id, name, email, plan, is_suspended, created_at, avatar_path, banner_path, phone, weight_kg FROM users WHERE id = ?', [id]);
  return rows[0] || null;
}

module.exports = { requireAuth, redirectIfAuthed, registerUser, verifyLogin, getUserById };
