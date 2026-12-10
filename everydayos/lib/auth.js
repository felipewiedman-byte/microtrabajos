const bcrypt = require('bcryptjs');
const db = require('./db');

// Error con un mensaje pensado para mostrarse al usuario tal cual. Cualquier otro error (BD, red…) NO se muestra.
class UserError extends Error {}

// Política única de contraseñas (usuarios y administradores): 8 a 72 bytes (bcrypt ignora lo que pase de 72).
function checkPassword(pw) {
  pw = String(pw || '');
  if (pw.length < 8) return 'La contraseña debe tener al menos 8 caracteres';
  if (Buffer.byteLength(pw) > 72) return 'La contraseña es demasiado larga (máximo 72 caracteres)';
  return null;
}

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
  if (!name || !email || !password) throw new UserError('Completa todos los campos');
  if (name.length > 120 || email.length > 190 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError('Revisa el nombre y el correo');
  const weak = checkPassword(password);
  if (weak) throw new UserError(weak);

  const existing = await db.query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing.length) throw new UserError('Ya existe una cuenta con ese correo');

  const passwordHash = await bcrypt.hash(password, 10);
  let result;
  try {
    result = await db.query('INSERT INTO users (name, email, password_hash, plan) VALUES (?, ?, ?, ?)', [name, email, passwordHash, 'free']);
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') throw new UserError('Ya existe una cuenta con ese correo'); // registro simultáneo con el mismo correo
    throw err;
  }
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

// Caché corta por proceso: esta consulta corre en CADA petición autenticada. Se invalida al editar el perfil/contraseña;
// un cambio hecho desde el panel admin (plan, suspensión) se ve en <= 30 s (la suspensión además destruye las sesiones).
const USER_TTL_MS = 30000, USER_MAX = 2000;
const userCache = new Map();
function invalidateUser(id) { userCache.delete(Number(id)); }
async function getUserById(id) {
  const key = Number(id), hit = userCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.u;
  const rows = await db.query('SELECT id, name, email, plan, is_suspended, created_at, avatar_path, banner_path, phone, weight_kg, pro_until FROM users WHERE id = ?', [id]);
  const u = rows[0] || null;
  if (u) {
    if (userCache.size >= USER_MAX) userCache.delete(userCache.keys().next().value);
    userCache.set(key, { u, exp: Date.now() + USER_TTL_MS });
  }
  return u;
}

module.exports = { UserError, checkPassword, requireAuth, redirectIfAuthed, registerUser, verifyLogin, getUserById, invalidateUser };
