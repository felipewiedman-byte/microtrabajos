require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');

const db = require('./lib/db');
const { requireAuth, redirectIfAuthed, registerUser, verifyLogin, getUserById } = require('./lib/auth');
const { computeDashboard } = require('./lib/stats');

const app = express();
const PORT = process.env.PORT || 3100;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'everydayos-dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 * 30 },
}));

app.use(async (req, res, next) => {
  res.locals.user = null;
  if (req.session.userId) {
    try {
      res.locals.user = await getUserById(req.session.userId);
    } catch {
      res.locals.user = null;
    }
  }
  next();
});

app.get('/', (req, res) => res.redirect(req.session.userId ? '/dashboard' : '/login'));

app.get('/login', redirectIfAuthed, (req, res) => res.render('login', { error: null }));
app.post('/login', redirectIfAuthed, async (req, res) => {
  try {
    const user = await verifyLogin(req.body.email, req.body.password);
    if (!user) return res.render('login', { error: 'Correo o contraseña incorrectos' });
    req.session.userId = user.id;
    res.redirect('/dashboard');
  } catch (err) {
    res.render('login', { error: err.message });
  }
});

app.get('/register', redirectIfAuthed, (req, res) => res.render('register', { error: null }));
app.post('/register', redirectIfAuthed, async (req, res) => {
  try {
    const user = await registerUser(req.body);
    req.session.userId = user.id;
    res.redirect('/dashboard');
  } catch (err) {
    res.render('register', { error: err.message });
  }
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

app.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const stats = await computeDashboard(req.session.userId);
    res.render('dashboard', { user: res.locals.user, stats });
  } catch (err) { next(err); }
});

// ---------- Tareas ----------
app.get('/tareas', requireAuth, async (req, res, next) => {
  try {
    const tasks = await db.query(
      'SELECT * FROM tasks WHERE user_id = ? ORDER BY is_done ASC, due_date IS NULL, due_date ASC, id DESC',
      [req.session.userId]
    );
    res.render('tareas', { user: res.locals.user, tasks, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/tareas', requireAuth, async (req, res) => {
  const { title, dueDate, priority, area } = req.body;
  if (!title || !title.trim()) return res.redirect('/tareas');
  await db.query(
    'INSERT INTO tasks (user_id, title, due_date, priority, area) VALUES (?, ?, ?, ?, ?)',
    [req.session.userId, title.trim(), dueDate || null, priority || 'media', (area || '').trim() || null]
  );
  res.redirect('/tareas?flash=' + encodeURIComponent('Tarea añadida'));
});

app.post('/tareas/:id/toggle', requireAuth, async (req, res) => {
  await db.query(
    'UPDATE tasks SET is_done = NOT is_done WHERE id = ? AND user_id = ?',
    [req.params.id, req.session.userId]
  );
  res.redirect('/tareas');
});

app.post('/tareas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM tasks WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/tareas');
});

// ---------- Calendario ----------
app.get('/calendario', requireAuth, async (req, res, next) => {
  try {
    const events = await db.query(
      'SELECT * FROM events WHERE user_id = ? ORDER BY event_date ASC, event_time ASC',
      [req.session.userId]
    );
    res.render('calendario', { user: res.locals.user, events, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/calendario', requireAuth, async (req, res) => {
  const { title, eventDate, eventTime, category } = req.body;
  if (!title || !title.trim() || !eventDate) return res.redirect('/calendario');
  await db.query(
    'INSERT INTO events (user_id, title, event_date, event_time, category) VALUES (?, ?, ?, ?, ?)',
    [req.session.userId, title.trim(), eventDate, eventTime || null, (category || '').trim() || null]
  );
  res.redirect('/calendario?flash=' + encodeURIComponent('Evento añadido'));
});

app.post('/calendario/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM events WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/calendario');
});

// ---------- Finanzas ----------
app.get('/finanzas', requireAuth, async (req, res, next) => {
  try {
    const transactions = await db.query(
      'SELECT * FROM transactions WHERE user_id = ? ORDER BY tx_date DESC, id DESC',
      [req.session.userId]
    );
    const month = new Date().toISOString().slice(0, 7);
    const monthTx = transactions.filter((t) => t.tx_date.slice(0, 7) === month);
    const income = monthTx.filter((t) => t.type === 'ingreso').reduce((s, t) => s + Number(t.amount), 0);
    const expense = monthTx.filter((t) => t.type === 'gasto').reduce((s, t) => s + Number(t.amount), 0);
    res.render('finanzas', {
      user: res.locals.user,
      transactions,
      income,
      expense,
      balance: income - expense,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

app.post('/finanzas', requireAuth, async (req, res) => {
  const { type, amount, category, description, txDate } = req.body;
  const amt = parseFloat(amount);
  if (!['ingreso', 'gasto'].includes(type) || !Number.isFinite(amt) || amt <= 0 || !category || !category.trim()) {
    return res.redirect('/finanzas');
  }
  await db.query(
    'INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, ?, ?, ?, ?, ?)',
    [req.session.userId, type, amt, category.trim(), (description || '').trim() || null, txDate || new Date().toISOString().slice(0, 10)]
  );
  res.redirect('/finanzas?flash=' + encodeURIComponent('Movimiento registrado'));
});

app.post('/finanzas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM transactions WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/finanzas');
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Error interno: ' + err.message);
});

db.ping()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`EVERYDAY OS escuchando en http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('No se pudo conectar a la base de datos:', err.message);
    process.exit(1);
  });
