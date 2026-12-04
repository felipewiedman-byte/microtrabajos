const bcrypt = require('bcryptjs');
const { withDb } = require('./db');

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

  return withDb((db) => {
    if (db.users.some((u) => u.email === email)) {
      throw new Error('Ya existe una cuenta con ese correo');
    }
    const passwordHash = bcrypt.hashSync(password, 10);
    const user = {
      id: String((db.nextId = (db.nextId || 1) + 1) - 1),
      name,
      email,
      passwordHash,
      plan: 'free',
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    return user;
  });
}

async function verifyLogin(email, password) {
  const { readDb } = require('./db');
  const db = readDb();
  const user = db.users.find((u) => u.email === String(email || '').trim().toLowerCase());
  if (!user) return null;
  const ok = bcrypt.compareSync(password || '', user.passwordHash);
  return ok ? user : null;
}

module.exports = { requireAuth, redirectIfAuthed, registerUser, verifyLogin };
