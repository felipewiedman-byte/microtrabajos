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

// ---------- Salud y bienestar ----------
app.get('/salud', requireAuth, async (req, res, next) => {
  try {
    const [logs, appointments] = await Promise.all([
      db.query('SELECT * FROM health_logs WHERE user_id = ? ORDER BY log_date DESC, id DESC LIMIT 14', [req.session.userId]),
      db.query('SELECT * FROM medical_appointments WHERE user_id = ? ORDER BY appt_date ASC, appt_time ASC', [req.session.userId]),
    ]);
    const today = new Date().toISOString().slice(0, 10);
    const upcomingAppointments = appointments.filter((a) => a.appt_date >= today);
    const latest = logs[0] || null;
    const withSleep = logs.filter((l) => l.sleep_hours !== null);
    const avgSleep = withSleep.length
      ? withSleep.reduce((s, l) => s + Number(l.sleep_hours), 0) / withSleep.length
      : null;
    res.render('salud', {
      user: res.locals.user,
      logs,
      upcomingAppointments,
      latest,
      avgSleep,
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

app.post('/salud/registro', requireAuth, async (req, res) => {
  const { logDate, weightKg, sleepHours, mood, notes } = req.body;
  await db.query(
    'INSERT INTO health_logs (user_id, log_date, weight_kg, sleep_hours, mood, notes) VALUES (?, ?, ?, ?, ?, ?)',
    [
      req.session.userId,
      logDate || new Date().toISOString().slice(0, 10),
      weightKg ? parseFloat(weightKg) : null,
      sleepHours ? parseFloat(sleepHours) : null,
      mood || null,
      (notes || '').trim() || null,
    ]
  );
  res.redirect('/salud?flash=' + encodeURIComponent('Registro de bienestar guardado'));
});

app.post('/salud/registro/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM health_logs WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/salud');
});

app.post('/salud/citas', requireAuth, async (req, res) => {
  const { title, specialty, apptDate, apptTime, notes } = req.body;
  if (!title || !title.trim() || !apptDate) return res.redirect('/salud');
  await db.query(
    'INSERT INTO medical_appointments (user_id, title, specialty, appt_date, appt_time, notes) VALUES (?, ?, ?, ?, ?, ?)',
    [req.session.userId, title.trim(), (specialty || '').trim() || null, apptDate, apptTime || null, (notes || '').trim() || null]
  );
  res.redirect('/salud?flash=' + encodeURIComponent('Cita médica añadida'));
});

app.post('/salud/citas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM medical_appointments WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/salud');
});

const MODULES = {
  fitness: { title: 'Fitness', subtitle: 'Tus entrenamientos y actividad física', icon: '🏋️', titleLabel: 'Actividad', categoryLabel: 'Tipo', categoryPlaceholder: 'Cardio, Fuerza, Yoga...', dateLabel: 'Fecha', numberLabel: 'Duración (min)', numberStep: '1' },
  nutricion: { title: 'Nutrición', subtitle: 'Comidas y calorías del día', icon: '🍽️', titleLabel: 'Comida', categoryLabel: 'Tipo de comida', categoryPlaceholder: 'Desayuno, Almuerzo...', dateLabel: 'Fecha', numberLabel: 'Calorías', numberStep: '1' },
  habitos: { title: 'Agua y hábitos', subtitle: 'Hidratación y hábitos diarios', icon: '💧', titleLabel: 'Hábito', categoryLabel: 'Categoría', categoryPlaceholder: 'Agua, Meditar, Leer...', dateLabel: 'Fecha', numberLabel: 'Cantidad (ml / veces)', numberStep: '1' },
  estudios: { title: 'Estudios', subtitle: 'Cursos, materias y pendientes académicos', icon: '📚', titleLabel: 'Título', categoryLabel: 'Materia', categoryPlaceholder: 'Matemáticas, Inglés...', dateLabel: 'Fecha límite', numberLabel: 'Progreso (%)', numberStep: '1' },
  trabajo: { title: 'Trabajo', subtitle: 'Proyectos y pendientes laborales', icon: '💼', titleLabel: 'Título', categoryLabel: 'Proyecto / Cliente', categoryPlaceholder: 'Proyecto X...', dateLabel: 'Fecha límite', numberLabel: 'Horas estimadas', numberStep: '0.5' },
  hogar: { title: 'Familia y hogar', subtitle: 'Tareas y pendientes del hogar', icon: '🏠', titleLabel: 'Tarea', categoryLabel: 'Área', categoryPlaceholder: 'Limpieza, Mantenimiento...', dateLabel: 'Fecha', numberLabel: 'Costo estimado', numberStep: '0.01' },
  relaciones: { title: 'Relaciones', subtitle: 'Contactos importantes y seguimiento', icon: '❤️', titleLabel: 'Nombre', categoryLabel: 'Relación', categoryPlaceholder: 'Familia, Amigo, Pareja...', dateLabel: 'Último contacto', numberLabel: null, numberStep: null },
  viajes: { title: 'Viajes', subtitle: 'Viajes planeados y presupuesto', icon: '✈️', titleLabel: 'Destino', categoryLabel: 'Tipo', categoryPlaceholder: 'Vacaciones, Trabajo...', dateLabel: 'Fecha de salida', numberLabel: 'Presupuesto', numberStep: '0.01' },
  vehiculos: { title: 'Vehículos', subtitle: 'Mantenimiento y gastos de tus vehículos', icon: '🚗', titleLabel: 'Vehículo', categoryLabel: 'Tipo de mantenimiento', categoryPlaceholder: 'Aceite, Llantas...', dateLabel: 'Fecha', numberLabel: 'Costo', numberStep: '0.01' },
  mascotas: { title: 'Mascotas', subtitle: 'Cuidado y citas veterinarias', icon: '🐾', titleLabel: 'Mascota', categoryLabel: 'Tipo de cuidado', categoryPlaceholder: 'Vacuna, Baño, Veterinario...', dateLabel: 'Fecha', numberLabel: 'Costo', numberStep: '0.01' },
  entretenimiento: { title: 'Entretenimiento', subtitle: 'Series, películas y pendientes de ocio', icon: '🎬', titleLabel: 'Título', categoryLabel: 'Tipo', categoryPlaceholder: 'Película, Serie, Libro...', dateLabel: 'Fecha', numberLabel: 'Calificación (1-10)', numberStep: '1' },
  objetivos: { title: 'Objetivos', subtitle: 'Metas personales y su progreso', icon: '🎯', titleLabel: 'Meta', categoryLabel: 'Área', categoryPlaceholder: 'Personal, Profesional...', dateLabel: 'Fecha objetivo', numberLabel: 'Progreso (%)', numberStep: '1' },
  documentos: { title: 'Documentos', subtitle: 'Documentos importantes y vencimientos', icon: '📄', titleLabel: 'Documento', categoryLabel: 'Categoría', categoryPlaceholder: 'Identificación, Seguro...', dateLabel: 'Vence', numberLabel: null, numberStep: null },
};

app.get('/modulos', requireAuth, (req, res) => {
  res.render('modulos', { user: res.locals.user, modules: MODULES });
});

app.get('/:mod', requireAuth, async (req, res, next) => {
  const cfg = MODULES[req.params.mod];
  if (!cfg) return next();
  try {
    const items = await db.query(
      'SELECT * FROM module_items WHERE user_id = ? AND module = ? ORDER BY item_date IS NULL, item_date DESC, id DESC',
      [req.session.userId, req.params.mod]
    );
    res.render('module', { user: res.locals.user, mod: req.params.mod, cfg, items, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/:mod', requireAuth, async (req, res, next) => {
  const cfg = MODULES[req.params.mod];
  if (!cfg) return next();
  const { title, category, itemDate, numberValue, notes } = req.body;
  if (!title || !title.trim()) return res.redirect('/' + req.params.mod);
  await db.query(
    'INSERT INTO module_items (user_id, module, title, category, item_date, number_value, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.session.userId, req.params.mod, title.trim(), (category || '').trim() || null, itemDate || null, numberValue === '' ? null : numberValue, (notes || '').trim() || null]
  );
  res.redirect('/' + req.params.mod + '?flash=' + encodeURIComponent('Registro añadido'));
});

app.post('/:mod/:id/delete', requireAuth, async (req, res, next) => {
  if (!MODULES[req.params.mod]) return next();
  await db.query('DELETE FROM module_items WHERE id = ? AND user_id = ? AND module = ?', [req.params.id, req.session.userId, req.params.mod]);
  res.redirect('/' + req.params.mod);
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
