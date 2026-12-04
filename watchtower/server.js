require('dotenv').config();
const express = require('express');
const session = require('express-session');
const cron = require('node-cron');
const path = require('path');

const { withDb, readDb } = require('./lib/db');
const { requireAuth, redirectIfAuthed, registerUser, verifyLogin } = require('./lib/auth');
const { checkSource, runDueChecks } = require('./lib/checker');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'watchtower-dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 },
}));

app.use((req, res, next) => {
  res.locals.user = null;
  if (req.session.userId) {
    const db = readDb();
    res.locals.user = db.users.find((u) => u.id === req.session.userId) || null;
  }
  next();
});

// ---------- helpers ----------
function computeStats(db, userId) {
  const sources = db.sources.filter((s) => s.userId === userId);
  const events = db.events.filter((e) => e.userId === userId);
  const todayKey = new Date().toISOString().slice(0, 10);
  const changesToday = events.filter((e) => e.type === 'change' && e.createdAt.slice(0, 10) === todayKey).length;
  return {
    sources,
    events,
    totalSources: sources.length,
    active: sources.filter((s) => s.status === 'active').length,
    paused: sources.filter((s) => s.status === 'paused').length,
    error: sources.filter((s) => s.status === 'error').length,
    changesToday,
    pendingAlerts: events.filter((e) => e.type === 'change' && !e.read).length,
  };
}

// ---------- auth routes ----------
app.get('/', (req, res) => res.redirect(req.session.userId ? '/dashboard' : '/login'));

app.get('/login', redirectIfAuthed, (req, res) => {
  res.render('login', { error: null });
});

app.post('/login', redirectIfAuthed, async (req, res) => {
  const { email, password } = req.body;
  const user = await verifyLogin(email, password);
  if (!user) return res.render('login', { error: 'Correo o contraseña incorrectos' });
  req.session.userId = user.id;
  res.redirect('/dashboard');
});

app.get('/register', redirectIfAuthed, (req, res) => {
  res.render('register', { error: null });
});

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

// ---------- app routes ----------
app.get('/dashboard', requireAuth, (req, res) => {
  const db = readDb();
  const stats = computeStats(db, req.session.userId);
  res.render('dashboard', { stats, recentEvents: stats.events.slice(0, 8) });
});

app.get('/radar', requireAuth, (req, res) => {
  const db = readDb();
  const stats = computeStats(db, req.session.userId);
  const filter = req.query.filter || 'all';
  let sources = stats.sources;
  if (filter === 'active') sources = sources.filter((s) => s.status === 'active');
  if (filter === 'paused') sources = sources.filter((s) => s.status === 'paused');
  if (filter === 'error') sources = sources.filter((s) => s.status === 'error');
  res.render('radar', { stats, sources, filter, flash: req.query.flash || null, flashError: req.query.err || null });
});

app.post('/radar', requireAuth, async (req, res) => {
  const { name, url, type, frequencyMinutes } = req.body;
  try {
    if (!name || !url) throw new Error('Nombre y URL son obligatorios');
    new URL(url);
    await withDb((db) => {
      db.sources.push({
        id: String((db.nextId = (db.nextId || 1) + 1) - 1),
        userId: req.session.userId,
        name: name.trim(),
        url: url.trim(),
        type: ['price', 'title', 'page'].includes(type) ? type : 'page',
        frequencyMinutes: Math.max(5, parseInt(frequencyMinutes, 10) || 60),
        status: 'active',
        lastCheckedAt: null,
        lastError: null,
        lastValue: null,
        lastLabel: null,
        createdAt: new Date().toISOString(),
      });
    });
    res.redirect('/radar?flash=' + encodeURIComponent('Fuente añadida. Se comprobará en segundo plano.'));
  } catch (err) {
    res.redirect('/radar?err=' + encodeURIComponent(err.message));
  }
});

async function mutateOwnedSource(req, res, mutate) {
  const db = readDb();
  const source = db.sources.find((s) => s.id === req.params.id && s.userId === req.session.userId);
  if (!source) return res.redirect('/radar?err=' + encodeURIComponent('Fuente no encontrada'));
  await withDb((d) => {
    const s = d.sources.find((x) => x.id === req.params.id);
    if (s) mutate(s);
  });
  res.redirect('/radar');
}

app.post('/radar/:id/pause', requireAuth, (req, res) => mutateOwnedSource(req, res, (s) => { s.status = 'paused'; }));
app.post('/radar/:id/resume', requireAuth, (req, res) => mutateOwnedSource(req, res, (s) => { s.status = 'active'; s.lastError = null; }));
app.post('/radar/:id/delete', requireAuth, async (req, res) => {
  const id = req.params.id;
  await withDb((db) => {
    db.sources = db.sources.filter((s) => !(s.id === id && s.userId === req.session.userId));
    db.events = db.events.filter((e) => e.sourceId !== id || e.userId !== req.session.userId);
  });
  res.redirect('/radar');
});
app.post('/radar/:id/check-now', requireAuth, async (req, res) => {
  const db = readDb();
  const source = db.sources.find((s) => s.id === req.params.id && s.userId === req.session.userId);
  if (source) await checkSource(source.id);
  res.redirect('/radar?flash=' + encodeURIComponent('Comprobación ejecutada'));
});

app.get('/alertia', requireAuth, (req, res) => {
  const db = readDb();
  const stats = computeStats(db, req.session.userId);
  const sourceById = Object.fromEntries(stats.sources.map((s) => [s.id, s]));
  res.render('alertia', { stats, events: stats.events, sourceById });
});

app.post('/alertia/:id/read', requireAuth, async (req, res) => {
  const id = req.params.id;
  await withDb((db) => {
    const e = db.events.find((x) => x.id === id && x.userId === req.session.userId);
    if (e) e.read = true;
  });
  res.redirect('/alertia');
});

// Manual trigger, useful for demos without waiting for the cron tick.
app.post('/api/run-checks', requireAuth, async (req, res) => {
  const n = await runDueChecks();
  res.json({ checked: n });
});

app.use((req, res) => res.status(404).send('No encontrado'));

cron.schedule('* * * * *', () => {
  runDueChecks().catch(() => {});
});

app.listen(PORT, () => {
  console.log(`WATCHTOWER escuchando en http://localhost:${PORT}`);
});

module.exports = app;
