'use strict';
// Datos del recomendador: señales de uso de un usuario, planes que aún no tiene y registro de eventos
// (visto, clic, correo, push) para medir qué recomendaciones funcionan. Pocas consultas, todas acotadas.
const db = require('./db');
const D = require('./dates');
const coach = require('./coach');

// Planes de la Tienda que el usuario todavía no tiene.
function productsFor(userId) {
  return db.query("SELECT p.id, p.title, p.pack_key, p.price_cents, p.is_free FROM products p LEFT JOIN purchases purch ON purch.product_id = p.id AND purch.user_id = ? WHERE p.status = 'activo' AND p.pack_key IS NOT NULL AND purch.id IS NULL LIMIT 60", [userId]);
}

// Señales que no están en el panel de inicio: ejercicio reciente, metas y deudas.
async function extraSignals(userId, today) {
  const [r] = await db.query("SELECT (SELECT COUNT(*) FROM module_items WHERE user_id = ? AND module = 'fitness' AND item_date >= ?) AS fit, (SELECT COUNT(*) FROM savings_goals WHERE user_id = ?) AS goals, (SELECT COUNT(*) FROM debts WHERE user_id = ?) AS debts", [userId, D.addDays(today, -14), userId, userId]);
  return { fit: Number((r || {}).fit) || 0, goals: Number((r || {}).goals) || 0, debts: Number((r || {}).debts) || 0 };
}

// Señales completas de un usuario sin pasar por el panel (lo usa el aviso semanal): 3 consultas acotadas.
async function signalsFor(userId, today) {
  const month = D.monthKey(0, today), from = D.monthStart(month);
  const [tx, habits, extra] = await Promise.all([
    db.query("SELECT type, category, SUM(amount) AS s FROM transactions WHERE user_id = ? AND tx_date >= ? AND tx_date < ? GROUP BY type, category", [userId, from, D.nextMonthStart(month)]),
    db.query("SELECT COUNT(*) AS n FROM module_items WHERE user_id = ? AND module = 'habitos' AND item_date >= ?", [userId, D.addDays(today, -7)]),
    extraSignals(userId, today),
  ]);
  let income = 0, expense = 0; const cats = {};
  tx.forEach((r) => { const v = Number(r.s) || 0; if (r.type === 'ingreso') income += v; else if (r.type === 'gasto') { expense += v; cats[r.category] = (cats[r.category] || 0) + v; } });
  const topCategories = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([category, total]) => ({ category, total }));
  const habitStreak = Number(habits[0].n) || 0;
  const hasData = !!(income || expense || habitStreak || extra.goals || extra.debts || extra.fit);
  return { hasData, income, expense, topCategories, habitStreak, hasFitness: extra.fit > 0, hasGoals: extra.goals > 0, hasDebts: extra.debts > 0 };
}

// Firma del enlace de baja: solo quien recibió el correo puede apagar sus sugerencias.
const unsubToken = (userId) => require('crypto').createHmac('sha256', process.env.SESSION_SECRET || 'everydayos-dev-secret-change-me').update('coach-baja:' + Number(userId)).digest('hex').slice(0, 32);

// Planes que ya se enviaron 3 veces por correo en 60 días sin ningún clic: se dejan descansar para no insistir.
async function ignoredKeys(userId, today) {
  const rows = await db.query(
    `SELECT pack_key FROM coach_events WHERE user_id = ? AND day >= ? GROUP BY pack_key
      HAVING SUM(kind = 'correo') >= 3 AND SUM(kind = 'clic') = 0 LIMIT 60`, [userId, require('./dates').addDays(today, -60)]);
  return new Set(rows.map((r) => r.pack_key));
}

async function recommendFor(userId, today) {
  const sig = await signalsFor(userId, today);
  if (!sig.hasData) return [];
  const [products, skip] = await Promise.all([productsFor(userId), ignoredKeys(userId, today)]);
  return coach.recommend(sig, products.filter((p) => !skip.has(p.pack_key)));
}

// Registra eventos sin bloquear la respuesta: una sola consulta; (usuario, plan, tipo, día) no se repite.
function log(userId, keys, kind, today) {
  const list = (keys || []).filter(Boolean);
  if (!list.length) return Promise.resolve();
  return db.query('INSERT IGNORE INTO coach_events (user_id, pack_key, kind, day) VALUES ' + list.map(() => '(?, ?, ?, ?)').join(','), list.flatMap((k) => [userId, k, kind, today])).catch((e) => console.error('[coach] log', e.message));
}

module.exports = { unsubToken, ignoredKeys, productsFor, extraSignals, signalsFor, recommendFor, log };
