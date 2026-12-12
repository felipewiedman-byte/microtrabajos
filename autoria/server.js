require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const db = require('./lib/db');
const chain = require('./lib/chain');
const r2 = require('./lib/r2');

const app = express();
const BASE_URL = process.env.BASE_URL || 'http://localhost:3100';
const MAX_BYTES = Number(process.env.MAX_FILE_MB || 2048) * 1024 * 1024;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
if (process.env.TRUST_PROXY) app.set('trust proxy', 1);
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/hash-wasm.js', (req, res) => res.sendFile(path.join(__dirname, 'node_modules/hash-wasm/dist/index.umd.js')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-only',
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: 30 * 864e5 },
}));
app.use((req, res, next) => { res.locals.user = req.session.user || null; res.locals.BASE_URL = BASE_URL; next(); });

const need = (req, res, next) => (req.session.user ? next() : res.redirect('/entrar'));
const audit = (req, action, detail) =>
  db.query('INSERT INTO audit_log (user_id, action, detail, ip) VALUES (?,?,?,?)',
    [req.session.user?.id || null, action, detail || null, req.ip]).catch(() => {});
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// ---------- Público ----------
app.get('/', (req, res) => res.render('home', { result: null }));

app.post('/verificar', wrap(async (req, res) => {
  const hash = (req.body.hash || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hash)) return res.render('home', { result: { error: 'Elige un archivo o pega un hash SHA-256 válido.' } });
  const [rows] = await db.query(
    `SELECT r.code, r.registered_at, w.title, w.type, u.name AS author
       FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id
      WHERE r.file_hash=? ORDER BY r.id`, [hash]);
  res.render('home', { result: { hash, rows } });
}));

app.get('/v/:code', wrap(async (req, res) => {
  const [[r]] = await db.query(
    `SELECT r.*, w.title, w.type, w.description, u.name AS author, f.filename, f.size_bytes
       FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id
       JOIN work_files f ON f.id=r.file_id WHERE r.code=?`, [req.params.code.toUpperCase()]);
  if (!r) return res.status(404).render('msg', { title: 'No encontrado', text: 'No existe un certificado con ese código.' });
  const [all] = await db.query('SELECT id,file_hash,user_id,prev_hash,entry_hash,registered_at FROM registrations ORDER BY id');
  const qr = await QRCode.toDataURL(`${BASE_URL}/v/${r.code}`, { margin: 1, width: 180 });
  res.render('certificate', { r, qr, integrity: chain.verifyChain(all) });
}));

app.get('/api/verificar/:hash', wrap(async (req, res) => {
  const h = req.params.hash.toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(h)) return res.status(400).json({ error: 'hash inválido' });
  const [rows] = await db.query('SELECT code, registered_at FROM registrations WHERE file_hash=? ORDER BY id', [h]);
  res.json({ hash: h, registrado: rows.length > 0, registros: rows });
}));

// ---------- Cuenta ----------
app.get('/entrar', (req, res) => res.render('login', { error: null, mode: 'login' }));
app.get('/crear-cuenta', (req, res) => res.render('login', { error: null, mode: 'signup' }));

app.post('/entrar', wrap(async (req, res) => {
  const [[u]] = await db.query('SELECT * FROM users WHERE email=?', [(req.body.email || '').toLowerCase().trim()]);
  if (!u || !(await bcrypt.compare(req.body.password || '', u.password_hash)))
    return res.status(401).render('login', { error: 'Correo o contraseña incorrectos.', mode: 'login' });
  req.session.user = { id: u.id, name: u.name, email: u.email };
  await audit(req, 'login'); res.redirect('/panel');
}));

app.post('/crear-cuenta', wrap(async (req, res) => {
  const { name = '', email = '', password = '' } = req.body;
  if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8)
    return res.status(400).render('login', { error: 'Nombre, correo válido y contraseña de 8+ caracteres.', mode: 'signup' });
  try {
    const [r] = await db.query('INSERT INTO users (email,name,password_hash) VALUES (?,?,?)',
      [email.toLowerCase().trim(), name.trim(), await bcrypt.hash(password, 11)]);
    req.session.user = { id: r.insertId, name: name.trim(), email: email.toLowerCase().trim() };
    await audit(req, 'signup'); res.redirect('/panel');
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).render('login', { error: 'Ese correo ya tiene cuenta.', mode: 'signup' });
    throw e;
  }
}));

app.post('/salir', (req, res) => req.session.destroy(() => res.redirect('/')));

// ---------- Panel y registro ----------
app.get('/panel', need, wrap(async (req, res) => {
  const [works] = await db.query(
    `SELECT w.id, w.title, w.type, r.code, r.registered_at, r.anchor_status,
            EXISTS(SELECT 1 FROM work_files f WHERE f.work_id=w.id AND f.stored_as IS NOT NULL) AS has_copy
       FROM works w LEFT JOIN registrations r ON r.work_id=w.id
      WHERE w.user_id=? ORDER BY w.id DESC`, [req.session.user.id]);
  res.render('panel', { works });
}));

app.get('/registrar', need, (req, res) => res.render('register', { error: null }));

// Paso 1 (solo si el usuario guarda copia): URL firmada para subir directo a R2
app.post('/api/subida', need, wrap(async (req, res) => {
  const size = Number(req.body.size);
  if (!(size > 0) || size > MAX_BYTES) return res.status(400).json({ error: `Máximo ${MAX_BYTES / 1048576} MB por archivo.` });
  const key = r2.newKey(req.session.user.id);
  res.json({ key, url: await r2.presignPut(key) });
}));

app.post('/registrar', need, wrap(async (req, res) => {
  const { title = '', type = 'otro', description = '', filename = '', size = '0', mime = '', r2_key = '' } = req.body;
  const fileHash = (req.body.file_hash || '').toLowerCase();
  const fail = (m) => res.status(400).render('register', { error: m });
  if (!title.trim()) return fail('Falta el título.');
  if (!/^[0-9a-f]{64}$/.test(fileHash)) return fail('Huella inválida: vuelve a elegir el archivo.');
  let stored = null;
  if (r2_key) {
    if (!r2.ownsKey(req.session.user.id, r2_key) || !(await r2.head(r2_key))) return fail('No se encontró la copia subida.');
    if ((await r2.hashObject(r2_key)) !== fileHash) { await r2.remove(r2_key); return fail('La copia subida no coincide con la huella calculada.'); }
    stored = r2_key;
  }
  const meta = { originalname: filename.slice(0, 255) || 'archivo', mimetype: mime.slice(0, 120), size: Number(size) || 0 };
  req.file = meta;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [w] = await conn.query('INSERT INTO works (user_id,title,type,description) VALUES (?,?,?,?)',
      [req.session.user.id, title.trim().slice(0, 200), type, description.trim() || null]);
    const [f] = await conn.query(
      'INSERT INTO work_files (work_id,filename,mime,size_bytes,sha256,stored_as) VALUES (?,?,?,?,?,?)',
      [w.insertId, req.file.originalname.slice(0, 255), req.file.mimetype, req.file.size, fileHash, stored]);
    // Bloquea el último eslabón para que la cadena sea estrictamente secuencial
    const [[last]] = await conn.query('SELECT entry_hash FROM registrations ORDER BY id DESC LIMIT 1 FOR UPDATE');
    const prev = last ? last.entry_hash : chain.GENESIS;
    const at = new Date();
    const code = chain.newCode();
    await conn.query(
      `INSERT INTO registrations (code,work_id,file_id,user_id,file_hash,prev_hash,entry_hash,registered_at)
       VALUES (?,?,?,?,?,?,?,?)`,
      [code, w.insertId, f.insertId, req.session.user.id, fileHash, prev,
       chain.entryHash(prev, fileHash, req.session.user.id, at), at]);
    await conn.commit();
    await audit(req, 'register', code);
    res.redirect('/v/' + code);
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

app.get('/obras/:id/archivo', need, wrap(async (req, res) => {
  const [[f]] = await db.query(
    `SELECT f.stored_as, f.filename FROM work_files f JOIN works w ON w.id=f.work_id
      WHERE w.id=? AND w.user_id=? AND f.stored_as IS NOT NULL`, [req.params.id, req.session.user.id]);
  if (!f) return res.status(404).render('msg', { title: 'No encontrado', text: 'Esa obra no tiene copia guardada.' });
  await audit(req, 'download', req.params.id);
  res.redirect(await r2.presignGet(f.stored_as, f.filename));
}));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('msg', { title: 'Error', text: 'Algo falló. Inténtalo de nuevo.' });
});

if (require.main === module) {
  const port = Number(process.env.PORT || 3100);
  app.listen(port, () => console.log(`Autoría escuchando en ${BASE_URL} (puerto ${port})`));
}
module.exports = app;
