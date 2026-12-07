'use strict';
// Alimentación: recetas, plan semanal, compras y registro de comidas.
// Se registra desde server.js en el mismo orden que antes (las rutas con comodín, como /:mod, siguen al final).
module.exports = function register(app, ctx) {
  const { db, V, dates, health, requireAuth } = ctx;
// ---------- Alimentación ----------
const MEAL_TYPES = ['desayuno', 'almuerzo', 'cena', 'merienda'];

app.get('/nutricion', requireAuth, async (req, res, next) => {
  try {
    const uid = req.session.userId;
    const weekStart = dates.mondayOf(dates.localToday());
    const [recipes, planItems, shoppingLists, recentLogs, mealTypeRows] = await Promise.all([
      db.query('SELECT * FROM recipes WHERE user_id = ? ORDER BY created_at DESC LIMIT 200', [uid]),
      db.query('SELECT * FROM meal_plan_items WHERE user_id = ? AND week_start = ?', [uid, weekStart]),
      db.query('SELECT * FROM shopping_lists WHERE user_id = ? ORDER BY created_at DESC LIMIT 30', [uid]),
      db.query('SELECT * FROM meal_logs WHERE user_id = ? ORDER BY log_date DESC, id DESC LIMIT 8', [uid]),
      db.query('SELECT meal_type, COUNT(*) AS c, COALESCE(SUM(CASE WHEN log_date = CURDATE() THEN kcal END), 0) AS kcal_today FROM meal_logs WHERE user_id = ? GROUP BY meal_type', [uid]),
    ]);
    const mealTypeCounts = MEAL_TYPES.map((mt) => {
      const row = mealTypeRows.find((r) => r.meal_type === mt);
      return row ? row.c : 0;
    });
    const listIds = shoppingLists.map((l) => l.id);
    let itemsByList = {};
    if (listIds.length) {
      const items = await db.query(
        `SELECT * FROM shopping_list_items WHERE shopping_list_id IN (${listIds.map(() => '?').join(',')}) ORDER BY is_checked ASC, id ASC`,
        listIds
      );
      items.forEach((it) => { (itemsByList[it.shopping_list_id] = itemsByList[it.shopping_list_id] || []).push(it); });
    }
    const planByCell = {};
    planItems.forEach((p) => { planByCell[`${p.day_of_week}_${p.meal_type}`] = p; });

    res.render('nutricion', {
      user: res.locals.user,
      recipes,
      weekStart,
      planByCell,
      mealTypes: MEAL_TYPES,
      shoppingLists,
      itemsByList,
      recentLogs,
      mealTypeCounts,
      kcalToday: (mealTypeRows || []).reduce((a, r) => a + Number(r.kcal_today || 0), 0),
      flash: req.query.flash || null,
    });
  } catch (err) { next(err); }
});

app.post('/nutricion/recetas', requireAuth, async (req, res) => {
  const { title, category, imageUrl, prepMinutes, servings, instructions } = req.body;
  if (!title || !title.trim()) return res.redirect('/nutricion');
  await db.query(
    'INSERT INTO recipes (user_id, title, category, image_url, prep_minutes, servings, instructions) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.session.userId, title.trim(), (category || '').trim() || null, (imageUrl || '').trim() || null, prepMinutes || null, servings || null, (instructions || '').trim() || null]
  );
  res.redirect('/nutricion?flash=' + encodeURIComponent('¡Receta guardada! Ya puedes agregarla a tu plan semanal.'));
});

app.post('/nutricion/recetas/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM recipes WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/nutricion');
});

app.get('/nutricion/recetas/:id', requireAuth, async (req, res, next) => {
  try {
    const [recipe] = await db.query('SELECT * FROM recipes WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (!recipe) return next();
    const ingredients = await db.query(
      'SELECT ri.id, ri.quantity, i.name FROM recipe_ingredients ri JOIN ingredients i ON i.id = ri.ingredient_id WHERE ri.recipe_id = ? ORDER BY ri.id',
      [recipe.id]
    );
    res.render('receta', { user: res.locals.user, recipe, ingredients, flash: req.query.flash || null });
  } catch (err) { next(err); }
});

app.post('/nutricion/recetas/:id/ingredientes', requireAuth, async (req, res, next) => {
  try {
    const { name, quantity } = req.body;
    if (!name || !name.trim()) return res.redirect('/nutricion/recetas/' + req.params.id);
    const [recipe] = await db.query('SELECT id FROM recipes WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (!recipe) return next();
    await db.query('INSERT INTO ingredients (user_id, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)', [req.session.userId, name.trim()]);
    const [ingredient] = await db.query('SELECT id FROM ingredients WHERE user_id = ? AND name = ?', [req.session.userId, name.trim()]);
    await db.query('INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity) VALUES (?, ?, ?)', [recipe.id, ingredient.id, (quantity || '').trim() || null]);
    res.redirect('/nutricion/recetas/' + req.params.id);
  } catch (err) { next(err); }
});

app.post('/nutricion/ingredientes/:id/delete', requireAuth, async (req, res) => {
  const [row] = await db.query(
    'SELECT ri.id AS ri_id, r.id AS recipe_id FROM recipe_ingredients ri JOIN recipes r ON r.id = ri.recipe_id WHERE ri.id = ? AND r.user_id = ?',
    [req.params.id, req.session.userId]
  );
  if (!row) return res.redirect('/nutricion');
  await db.query('DELETE FROM recipe_ingredients WHERE id = ?', [row.ri_id]);
  res.redirect('/nutricion/recetas/' + row.recipe_id);
});

app.post('/nutricion/plan', requireAuth, async (req, res) => {
  const { dayOfWeek, mealType } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'La comida' });
  const rid = V.int(req.body.recipeId, { min: 1, label: 'La receta' });
  const recipeId = rid ? ((await db.query('SELECT id FROM recipes WHERE id = ? AND user_id = ?', [rid, req.session.userId]))[0] || {}).id || null : null;
  if (!MEAL_TYPES.includes(mealType)) return res.redirect('/nutricion');
  const weekStart = dates.mondayOf(dates.localToday());
  const day = Number(dayOfWeek);
  if (!Number.isInteger(day) || day < 0 || day > 6) return res.redirect('/nutricion');
  await db.query('DELETE FROM meal_plan_items WHERE user_id = ? AND week_start = ? AND day_of_week = ? AND meal_type = ?', [req.session.userId, weekStart, day, mealType]);
  if (recipeId || title) {
    await db.query(
      'INSERT INTO meal_plan_items (user_id, week_start, day_of_week, meal_type, recipe_id, title) VALUES (?, ?, ?, ?, ?, ?)',
      [req.session.userId, weekStart, day, mealType, recipeId, title]
    );
  }
  res.redirect('/nutricion');
});

app.post('/nutricion/compras', requireAuth, async (req, res) => {
  const { title } = req.body;
  if (!title || !title.trim()) return res.redirect('/nutricion');
  await db.query('INSERT INTO shopping_lists (user_id, title) VALUES (?, ?)', [req.session.userId, title.trim()]);
  res.redirect('/nutricion');
});

app.post('/nutricion/compras/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM shopping_lists WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/nutricion');
});

app.post('/nutricion/compras/:id/items', requireAuth, async (req, res, next) => {
  try {
    const { name, quantity } = req.body;
    if (!name || !name.trim()) return res.redirect('/nutricion');
    const [list] = await db.query('SELECT id FROM shopping_lists WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (!list) return next();
    await db.query('INSERT INTO shopping_list_items (shopping_list_id, name, quantity) VALUES (?, ?, ?)', [list.id, name.trim(), (quantity || '').trim() || null]);
    res.redirect('/nutricion');
  } catch (err) { next(err); }
});

app.post('/nutricion/items/:id/toggle', requireAuth, async (req, res) => {
  const [row] = await db.query(
    'SELECT sli.id FROM shopping_list_items sli JOIN shopping_lists sl ON sl.id = sli.shopping_list_id WHERE sli.id = ? AND sl.user_id = ?',
    [req.params.id, req.session.userId]
  );
  if (row) await db.query('UPDATE shopping_list_items SET is_checked = NOT is_checked WHERE id = ?', [row.id]);
  res.redirect('/nutricion');
});

app.post('/nutricion/items/:id/delete', requireAuth, async (req, res) => {
  const [row] = await db.query(
    'SELECT sli.id FROM shopping_list_items sli JOIN shopping_lists sl ON sl.id = sli.shopping_list_id WHERE sli.id = ? AND sl.user_id = ?',
    [req.params.id, req.session.userId]
  );
  if (row) await db.query('DELETE FROM shopping_list_items WHERE id = ?', [row.id]);
  res.redirect('/nutricion');
});

// Vista previa en vivo de calorías mientras el usuario escribe (cálculo local, sin servicios externos).
app.get('/api/estimar', requireAuth, (req, res) => {
  const q = String(req.query.q || '').slice(0, 200);
  if (req.query.tipo === 'actividad') {
    const b = health.estimateBurn(q, req.query.min, res.locals.user && res.locals.user.weight_kg);
    return res.json({ kcal: b.kcal, known: b.known, defaultWeight: !!b.defaultWeight });
  }
  const m = health.estimateMeal(q);
  res.json({ kcal: m.kcal, items: m.items.map((i) => i.name) });
});

app.post('/nutricion/registro', requireAuth, async (req, res) => {
  const { logDate, mealType } = req.body;
  const title = V.text(req.body.title, { max: 255, label: 'La comida' });
  if (!MEAL_TYPES.includes(mealType) || !title) return res.redirect('/nutricion');
  // Calorías: las que escribe el usuario o, si las deja vacías, la estimación automática del texto.
  const manual = parseInt(req.body.kcal, 10);
  const kcal = manual > 0 && manual < 10000 ? manual : health.estimateMeal(title).kcal;
  await db.query('INSERT INTO meal_logs (user_id, log_date, meal_type, title, kcal) VALUES (?, ?, ?, ?, ?)', [req.session.userId, V.date(logDate, { def: dates.localToday(), label: 'La fecha' }), mealType, title, kcal]);
  res.redirect('/nutricion');
});

app.post('/nutricion/registro/:id/delete', requireAuth, async (req, res) => {
  await db.query('DELETE FROM meal_logs WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
  res.redirect('/nutricion');
});

};
