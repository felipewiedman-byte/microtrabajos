require('dotenv').config();
const express = require('express');
const session = require('express-session');
const cron = require('node-cron');
const path = require('path');

const db = require('./lib/db');
const { requireAuth, redirectIfAuthed, registerUser, verifyLogin, getUserById } = require('./lib/auth');
const { checkSource, runDueChecks } = require('./lib/checker');
const { compareAcrossStores } = require('./lib/compare');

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

// ---------- helpers ----------
async function computeStats(userId) {
  const sources = await db.query('SELECT * FROM sources WHERE user_id = ? ORDER BY created_at DESC', [userId]);
  const events = await db.query(
    'SELECT * FROM events WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 200',
    [userId]
  );
  const todayKey = new Date().toISOString().slice(0, 10);
  const changesToday = events.filter((e) => e.type === 'change' && String(e.created_at).slice(0, 10) === todayKey).length;
  return {
    sources,
    events,
    totalSources: sources.length,
    active: sources.filter((s) => s.status === 'active').length,
    paused: sources.filter((s) => s.status === 'paused').length,
    error: sources.filter((s) => s.status === 'error').length,
    changesToday,
    pendingAlerts: events.filter((e) => e.type === 'change' && !e.is_read).length,
    dailyChanges: last7DaysSeries(events),
    typeDistribution: sourceTypeDistribution(sources),
    topSources: topSourcesByActivity(sources, events),
    changesTodayTrend: trendVsYesterday(events, 'change'),
    errorsTodayTrend: trendVsYesterday(events, 'error'),
  };
}

// Builds a 7-day (oldest -> newest) series of real "change" and "error" event counts.
function last7DaysSeries(events) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
    const changes = events.filter((e) => e.type === 'change' && String(e.created_at).slice(0, 10) === key).length;
    const errors = events.filter((e) => e.type === 'error' && String(e.created_at).slice(0, 10) === key).length;
    days.push({ key, label, count: changes, changes, errors });
  }
  return days;
}

// Real change-count ranking of sources (top 5), for a "most active" list.
function topSourcesByActivity(sources, events) {
  const counts = {};
  for (const e of events) {
    if (e.type === 'change') counts[e.source_id] = (counts[e.source_id] || 0) + 1;
  }
  return sources
    .map((s) => ({ ...s, changeCount: counts[s.id] || 0 }))
    .filter((s) => s.changeCount > 0)
    .sort((a, b) => b.changeCount - a.changeCount)
    .slice(0, 5);
}

// % change today vs yesterday for a given event type, or null if there's nothing to compare.
function trendVsYesterday(events, type) {
  const todayKey = new Date().toISOString().slice(0, 10);
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterdayKey = y.toISOString().slice(0, 10);
  const today = events.filter((e) => e.type === type && String(e.created_at).slice(0, 10) === todayKey).length;
  const yesterday = events.filter((e) => e.type === type && String(e.created_at).slice(0, 10) === yesterdayKey).length;
  if (yesterday === 0) return today > 0 ? { pct: 100, up: true } : null;
  const pct = Math.round(((today - yesterday) / yesterday) * 100);
  return { pct: Math.abs(pct), up: pct >= 0 };
}

// Real counts of how many sources are of each monitoring type, for the donut chart.
function sourceTypeDistribution(sources) {
  const labels = { page: 'Página completa', price: 'Precio', title: 'Texto / título' };
  const colors = { page: '#93b1ff', price: '#5fe3a3', title: '#f5b94a' };
  const total = sources.length || 1;
  return Object.keys(labels).map((type) => {
    const count = sources.filter((s) => s.type === type).length;
    return { type, label: labels[type], color: colors[type], count, pct: Math.round((count / total) * 100) };
  });
}

// ---------- auth routes ----------
app.get('/', (req, res) => res.redirect(req.session.userId ? '/dashboard' : '/login'));

app.get('/login', redirectIfAuthed, (req, res) => {
  res.render('login', { error: null });
});

app.post('/login', redirectIfAuthed, async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await verifyLogin(email, password);
    if (!user) return res.render('login', { error: 'Correo o contraseña incorrectos' });
    req.session.userId = user.id;
    res.redirect('/dashboard');
  } catch (err) {
    res.render('login', { error: 'No se pudo conectar a la base de datos: ' + err.message });
  }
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
app.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const stats = await computeStats(req.session.userId);
    res.render('dashboard', { stats, recentEvents: stats.events.slice(0, 8) });
  } catch (err) { next(err); }
});

app.get('/radar', requireAuth, async (req, res, next) => {
  try {
    const stats = await computeStats(req.session.userId);
    const filter = req.query.filter || 'all';
    let sources = stats.sources;
    if (filter === 'active') sources = sources.filter((s) => s.status === 'active');
    if (filter === 'paused') sources = sources.filter((s) => s.status === 'paused');
    if (filter === 'error') sources = sources.filter((s) => s.status === 'error');
    res.render('radar', { stats, sources, filter, flash: req.query.flash || null, flashError: req.query.err || null });
  } catch (err) { next(err); }
});

app.post('/radar', requireAuth, async (req, res) => {
  const { name, url, type, frequencyMinutes } = req.body;
  try {
    if (!name || !url) throw new Error('Nombre y URL son obligatorios');
    new URL(url);
    await db.query(
      `INSERT INTO sources (user_id, name, url, type, frequency_minutes, status)
       VALUES (?, ?, ?, ?, ?, 'active')`,
      [
        req.session.userId,
        name.trim(),
        url.trim(),
        ['price', 'title', 'page'].includes(type) ? type : 'page',
        Math.max(5, parseInt(frequencyMinutes, 10) || 60),
      ]
    );
    res.redirect('/radar?flash=' + encodeURIComponent('Fuente añadida. Se comprobará en segundo plano.'));
  } catch (err) {
    res.redirect('/radar?err=' + encodeURIComponent(err.message));
  }
});

async function withOwnedSource(req, res, fn) {
  const rows = await db.query('SELECT id FROM sources WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  if (!rows.length) return res.redirect('/radar?err=' + encodeURIComponent('Fuente no encontrada'));
  await fn();
  res.redirect('/radar');
}

app.post('/radar/:id/pause', requireAuth, (req, res) =>
  withOwnedSource(req, res, () => db.query('UPDATE sources SET status = "paused" WHERE id = ?', [req.params.id]))
);
app.post('/radar/:id/resume', requireAuth, (req, res) =>
  withOwnedSource(req, res, () => db.query('UPDATE sources SET status = "active", last_error = NULL WHERE id = ?', [req.params.id]))
);
app.post('/radar/:id/delete', requireAuth, (req, res) =>
  withOwnedSource(req, res, () => db.query('DELETE FROM sources WHERE id = ?', [req.params.id]))
);
app.post('/radar/:id/check-now', requireAuth, async (req, res) => {
  const rows = await db.query('SELECT id FROM sources WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  if (rows.length) await checkSource(rows[0].id);
  res.redirect('/radar?flash=' + encodeURIComponent('Comprobación ejecutada'));
});

app.get('/comparar', requireAuth, async (req, res, next) => {
  const q = (req.query.q || '').trim();
  const err = req.query.err || null;
  if (!q) return res.render('comparar', { q: '', results: null, error: null, err });
  try {
    const results = await compareAcrossStores(q);
    res.render('comparar', { q, results, error: null, err });
  } catch (e) {
    res.render('comparar', { q, results: [], error: 'Error buscando: ' + e.message, err });
  }
});

app.post('/comparar/vigilar', requireAuth, async (req, res) => {
  const { name, url } = req.body;
  try {
    if (!name || !url) throw new Error('Datos incompletos');
    new URL(url);
    await db.query(
      `INSERT INTO sources (user_id, name, url, type, frequency_minutes, status)
       VALUES (?, ?, ?, 'price', 60, 'active')`,
      [req.session.userId, name.trim().slice(0, 190), url.trim()]
    );
    res.redirect('/precios?flash=' + encodeURIComponent('Producto añadido al rastreador desde el comparador'));
  } catch (err) {
    res.redirect('/comparar?q=' + encodeURIComponent(req.body.q || '') + '&err=' + encodeURIComponent(err.message));
  }
});

app.get('/precios', requireAuth, async (req, res, next) => {
  try {
    const priceSources = await db.query(
      'SELECT * FROM sources WHERE user_id = ? AND type = "price" ORDER BY created_at DESC',
      [req.session.userId]
    );
    const historyRows = await db.query(
      `SELECT ph.* FROM price_history ph
       INNER JOIN sources s ON s.id = ph.source_id
       WHERE s.user_id = ? ORDER BY ph.checked_at ASC`,
      [req.session.userId]
    );
    const historyBySource = {};
    for (const row of historyRows) {
      (historyBySource[row.source_id] ||= []).push(row);
    }
    const sourcesWithHistory = priceSources.map((s) => {
      const history = (historyBySource[s.id] || []).slice(-30);
      const prices = history.map((h) => Number(h.price));
      const current = s.last_value != null ? Number(s.last_value) : null;
      const first = prices.length ? prices[0] : current;
      const changePct = current != null && first ? (((current - first) / first) * 100).toFixed(1) : null;
      return { ...s, history, changePct };
    });
    res.render('precios', {
      sources: sourcesWithHistory,
      flash: req.query.flash || null,
      flashError: req.query.err || null,
    });
  } catch (err) { next(err); }
});

app.post('/precios/:id/target', requireAuth, async (req, res) => {
  const rows = await db.query('SELECT id FROM sources WHERE id = ? AND user_id = ? AND type = "price"', [req.params.id, req.session.userId]);
  if (!rows.length) return res.redirect('/precios?err=' + encodeURIComponent('Fuente no encontrada'));
  const raw = (req.body.targetPrice || '').trim();
  const target = raw === '' ? null : parseFloat(raw);
  await db.query('UPDATE sources SET target_price = ? WHERE id = ?', [Number.isFinite(target) ? target : null, req.params.id]);
  res.redirect('/precios?flash=' + encodeURIComponent('Precio objetivo actualizado'));
});

app.get('/automatizaciones', requireAuth, async (req, res, next) => {
  try {
    const sources = await db.query(
      'SELECT * FROM sources WHERE user_id = ? ORDER BY created_at DESC',
      [req.session.userId]
    );
    res.render('automatizaciones', {
      sources,
      flash: req.query.flash || null,
      flashError: req.query.err || null,
    });
  } catch (err) { next(err); }
});

app.post('/automatizaciones/:id', requireAuth, async (req, res) => {
  const rows = await db.query('SELECT id, type FROM sources WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  if (!rows.length) return res.redirect('/automatizaciones?err=' + encodeURIComponent('Fuente no encontrada'));

  const rawPause = (req.body.autoPauseAfter || '').trim();
  const autoPauseAfter = rawPause === '' ? null : parseInt(rawPause, 10);

  const rawMinChange = (req.body.minChangePct || '').trim();
  const minChangePct = rawMinChange === '' ? null : parseFloat(rawMinChange);

  await db.query(
    'UPDATE sources SET auto_pause_after = ?, min_change_pct = ? WHERE id = ?',
    [
      Number.isFinite(autoPauseAfter) && autoPauseAfter > 0 ? autoPauseAfter : null,
      Number.isFinite(minChangePct) && minChangePct > 0 ? minChangePct : null,
      req.params.id,
    ]
  );
  res.redirect('/automatizaciones?flash=' + encodeURIComponent('Reglas de automatización guardadas'));
});

app.get('/alertia', requireAuth, async (req, res, next) => {
  try {
    const stats = await computeStats(req.session.userId);
    const sourceById = Object.fromEntries(stats.sources.map((s) => [s.id, s]));
    res.render('alertia', { stats, events: stats.events, sourceById });
  } catch (err) { next(err); }
});

app.post('/alertia/:id/read', requireAuth, async (req, res) => {
  await db.query('UPDATE events SET is_read = 1 WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/alertia');
});

// Manual trigger, useful for demos without waiting for the cron tick.
app.post('/api/run-checks', requireAuth, async (req, res) => {
  const n = await runDueChecks();
  res.json({ checked: n });
});

const PERIOD_DAYS = { dia: 1, semana: 7, mes: 30 };

async function computeReport(userId, periodKey) {
  const days = PERIOD_DAYS[periodKey] || 7;
  const sources = await db.query('SELECT id, name, type FROM sources WHERE user_id = ?', [userId]);
  const sourceById = Object.fromEntries(sources.map((s) => [s.id, s]));
  const events = await db.query(
    'SELECT * FROM events WHERE user_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY) ORDER BY created_at DESC',
    [userId, days]
  );
  const changes = events.filter((e) => e.type === 'change');
  const errors = events.filter((e) => e.type === 'error');

  const bySource = {};
  for (const e of changes) {
    const key = e.source_id;
    (bySource[key] ||= { source: sourceById[key], count: 0, events: [] });
    bySource[key].count += 1;
    bySource[key].events.push(e);
  }
  const perSource = Object.values(bySource).sort((a, b) => b.count - a.count);

  const byDay = {};
  for (const e of changes) {
    const key = String(e.created_at).slice(0, 10);
    byDay[key] = (byDay[key] || 0) + 1;
  }
  const dayKeys = Object.keys(byDay).sort();

  return {
    periodKey,
    days,
    totalChanges: changes.length,
    totalErrors: errors.length,
    perSource,
    byDay: dayKeys.map((k) => ({ day: k, count: byDay[k] })),
    events,
  };
}

app.get('/informes', requireAuth, async (req, res, next) => {
  try {
    const periodKey = ['dia', 'semana', 'mes'].includes(req.query.periodo) ? req.query.periodo : 'semana';
    const report = await computeReport(req.session.userId, periodKey);
    res.render('informes', { report });
  } catch (err) { next(err); }
});

app.get('/informes/export.csv', requireAuth, async (req, res, next) => {
  try {
    const periodKey = ['dia', 'semana', 'mes'].includes(req.query.periodo) ? req.query.periodo : 'semana';
    const report = await computeReport(req.session.userId, periodKey);
    const rows = [['Fecha', 'Fuente', 'Tipo', 'Mensaje', 'Valor anterior', 'Valor nuevo']];
    for (const e of report.events) {
      const s = report.perSource.find((p) => p.source && p.source.id === e.source_id);
      const sourceName = (s && s.source && s.source.name) || 'Fuente eliminada';
      rows.push([
        new Date(e.created_at).toISOString(),
        sourceName,
        e.type,
        e.message,
        e.old_value ?? '',
        e.new_value ?? '',
      ]);
    }
    const csv = rows
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="watchtower_informe_${periodKey}.csv"`);
    res.send(csv);
  } catch (err) { next(err); }
});

app.use((req, res) => res.status(404).send('No encontrado'));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Error del servidor: ' + err.message);
});

cron.schedule('* * * * *', () => {
  runDueChecks().catch((e) => console.error('cron error', e.message));
});

db.ping()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`WATCHTOWER escuchando en http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('No se pudo conectar a MySQL:', err.message);
    console.error('Revisa DB_HOST/DB_USER/DB_PASSWORD/DB_NAME en tu archivo .env y que la base de datos exista (schema.sql).');
    process.exit(1);
  });

module.exports = app;
