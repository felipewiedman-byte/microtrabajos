'use strict';
// Planes guiados: lo que se activa al comprar (o agregar gratis) un producto con pack_key.
// Cada día el usuario ve qué toca y lo marca; al marcar se registra en su sección
// (Ahorro, Fitness, Hábitos, Aprendizaje). Todo es del usuario: nunca se toca lo de otros.
const db = require('./db');
const packs = require('./packs');

const { addDays } = require('./dates');
const parse = (s) => { try { return JSON.parse(s) || {}; } catch (e) { return {}; } };
const clip = (t, n) => (t && t.length > n ? t.slice(0, n - 1) + '…' : t);
const MAX_ACTIVE = 8;

async function createGoal(userId, pack, params, start, q = db.query) {
  const g = pack.goal && pack.goal(params);
  if (!g) return null;
  const r = await q('INSERT INTO savings_goals (user_id, title, target, deadline) VALUES (?, ?, ?, ?)', [userId, clip(g.title, 120), g.target, addDays(start, pack.days - 1)]);
  return r.insertId;
}

// Crea el plan al comprar. Idempotente por (usuario, producto).
async function activate(userId, product, today, q = db.query) {
  const pack = packs.get(product.pack_key);
  if (!pack) return null;
  const params = packs.resolveParams(pack, {});
  // Tope de planes activos: el cliente ya pagó, así que el plan SIEMPRE se entrega; si ya tiene MAX_ACTIVE activos queda
  // en "Planes cerrados" y lo inicia con "Reiniciar plan" cuando cierre alguno (antes el tope no se aplicaba al comprar).
  const [{ n }] = await q("SELECT COUNT(*) AS n FROM user_plans WHERE user_id = ? AND status = 'activo'", [userId]);
  const status = Number(n) >= MAX_ACTIVE ? 'abandonado' : 'activo';
  const r = await q('INSERT IGNORE INTO user_plans (user_id, pack_key, product_id, title, start_date, params, status) VALUES (?, ?, ?, ?, ?, ?, ?)', [userId, pack.key, product.id, clip(product.title || pack.title, 160), today, JSON.stringify(params), status]);
  if (!r.affectedRows) return null;
  const goalId = status === 'activo' ? await createGoal(userId, pack, params, today, q) : null; // la meta de ahorro nace al iniciar el plan
  if (goalId) await q('UPDATE user_plans SET goal_id = ? WHERE id = ?', [goalId, r.insertId]);
  return r.insertId;
}

const required = (pack, q) => { let n = 0; for (let i = 1; i <= pack.days; i++) if (!pack.day(i, q).rest) n++; return n; };

async function view(userId, today) {
  const plans = await db.query("SELECT id, pack_key, title, start_date, params, status, goal_id, remind_time FROM user_plans WHERE user_id = ? AND status IN ('activo','terminado','abandonado') ORDER BY status, id DESC LIMIT 30", [userId]);
  if (!plans.length) return [];
  const ids = plans.map((p) => p.id);
  const checks = await db.query(`SELECT plan_id, day_idx FROM plan_checks WHERE plan_id IN (${ids.map(() => '?').join(',')})`, ids);
  const out = [];
  for (const pl of plans) {
    const pack = packs.get(pl.pack_key);
    if (!pack) continue;
    const q = packs.resolveParams(pack, parse(pl.params));
    const start = String(pl.start_date).slice(0, 10);
    const done = new Set(checks.filter((c) => c.plan_id === pl.id).map((c) => c.day_idx));
    const idx = packs.dayIndex(start, today);
    const mk = (n) => Object.assign({ n, done: done.has(n), date: addDays(start, n - 1) }, pack.day(n, q));
    const cur = idx >= 1 && idx <= pack.days ? mk(idx) : null;
    const upcoming = [];
    for (let n = Math.max(idx + 1, 2); n <= pack.days && upcoming.length < 3; n++) upcoming.push(mk(n));
    const pending = [];
    for (let n = Math.min(idx - 1, pack.days); n >= 1 && pending.length < 5; n--) { const d = mk(n); if (!d.done && !d.rest) pending.push(d); }
    const req = required(pack, q), nd = done.size;
    out.push({ id: pl.id, key: pack.key, title: pl.title, emoji: pack.emoji, section: pack.section, effect: pack.effect, start, days: pack.days, status: pl.status, params: q, paramDefs: pack.params || [], idx, notStarted: idx < 1, over: idx > pack.days, cur, upcoming, pending: pending.reverse(), doneCount: nd, required: req, pct: req ? Math.min(100, Math.round((nd / req) * 100)) : 0, remindTime: pl.remind_time || '', shop: !!(cur && cur.foods), canCustomize: nd === 0 && pl.status === 'activo', path: pack.path || null });
  }
  return out;
}

async function ensureGoal(userId, pl, pack, q) {
  if (pl.goal_id) { const g = await db.query('SELECT id FROM savings_goals WHERE id = ? AND user_id = ?', [pl.goal_id, userId]); if (g.length) return pl.goal_id; }
  const id = await createGoal(userId, pack, q, String(pl.start_date).slice(0, 10));
  if (id) await db.query('UPDATE user_plans SET goal_id = ? WHERE id = ?', [id, pl.id]);
  return id;
}

// Marca un día como hecho y lo registra en la sección. Devuelve {ok} o {error}.
async function check(userId, planId, n, today) {
  const rows = await db.query("SELECT id, pack_key, title, start_date, params, goal_id, status FROM user_plans WHERE id = ? AND user_id = ?", [planId, userId]);
  const pl = rows[0];
  if (!pl || pl.status !== 'activo') return { error: 'Ese plan ya no está activo.' };
  const pack = packs.get(pl.pack_key); if (!pack) return { error: 'Plan no encontrado.' };
  const q = packs.resolveParams(pack, parse(pl.params));
  const start = String(pl.start_date).slice(0, 10), idx = packs.dayIndex(start, today);
  n = Number(n) | 0;
  if (n < 1 || n > pack.days) return { error: 'Ese día no existe en el plan.' };
  if (n > idx) return { error: 'Ese día todavía no llega. Hazlo cuando te toque.' };
  const d = pack.day(n, q);
  if (d.rest) return { error: 'Ese día es de descanso: no hay nada que marcar.' };
  const ins = await db.query('INSERT IGNORE INTO plan_checks (plan_id, day_idx) VALUES (?, ?)', [planId, n]);
  if (!ins.affectedRows) return { error: 'Ese día ya estaba marcado.' };
  let kind = null, ref = null;
  try {
    const date = addDays(start, n - 1);
    if (pack.effect === 'deposit' && d.amount) {
      const gid = await ensureGoal(userId, pl, pack, q);
      if (gid) { const r = await db.query('INSERT INTO savings_deposits (goal_id, user_id, amount, note, dep_date) VALUES (?, ?, ?, ?, ?)', [gid, userId, d.amount, clip('Plan · día ' + n, 120), today]); kind = 'dep'; ref = r.insertId; }
    } else if (pack.effect === 'workout' || pack.effect === 'habit' || pack.effect === 'item') {
      const r = await db.query('INSERT INTO module_items (user_id, module, title, category, item_date, status, notes, number_value) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [userId, pack.module || (pack.effect === 'workout' ? 'fitness' : 'habitos'), clip(`${d.activity ? d.activity + ' · ' : ''}${pack.title} · día ${n}`, 255), 'Plan guiado', today, (pack.module === 'trabajo' ? 'completado' : 'hecho'), clip(d.title, 500), d.minutes || null]);
      kind = 'item'; ref = r.insertId;
    } else if (pack.effect === 'study') {
      const r = await db.query('INSERT INTO study_sessions (user_id, session_date, minutes, notes) VALUES (?, ?, ?, ?)', [userId, today, q.minutes || 30, clip(`${pack.title} · día ${n}: ${d.title}`, 500)]);
      kind = 'study'; ref = r.insertId;
    }
    if (kind) await db.query('UPDATE plan_checks SET ref_kind = ?, ref_id = ? WHERE plan_id = ? AND day_idx = ?', [kind, ref, planId, n]);
  } catch (e) { await db.query('DELETE FROM plan_checks WHERE plan_id = ? AND day_idx = ?', [planId, n]); throw e; }
  const c = await db.query('SELECT COUNT(*) AS n FROM plan_checks WHERE plan_id = ?', [planId]);
  let finished = false;
  if (Number(c[0].n) >= required(pack, q)) { await db.query("UPDATE user_plans SET status = 'terminado' WHERE id = ?", [planId]); finished = true; }
  return { ok: true, finished, amount: d.amount || 0 };
}

async function uncheck(userId, planId, n) {
  const rows = await db.query('SELECT id FROM user_plans WHERE id = ? AND user_id = ?', [planId, userId]);
  if (!rows.length) return { error: 'Plan no encontrado.' };
  const c = await db.query('SELECT ref_kind, ref_id FROM plan_checks WHERE plan_id = ? AND day_idx = ?', [planId, Number(n) | 0]);
  if (!c.length) return { error: 'Ese día no estaba marcado.' };
  const t = { dep: 'savings_deposits', item: 'module_items', study: 'study_sessions' }[c[0].ref_kind];
  if (t && c[0].ref_id) await db.query(`DELETE FROM ${t} WHERE id = ? AND user_id = ?`, [c[0].ref_id, userId]);
  await db.query('DELETE FROM plan_checks WHERE plan_id = ? AND day_idx = ?', [planId, Number(n) | 0]);
  await db.query("UPDATE user_plans SET status = 'activo' WHERE id = ? AND status = 'terminado'", [planId]);
  return { ok: true };
}

async function setParams(userId, planId, raw) {
  const rows = await db.query('SELECT id, pack_key, start_date, goal_id, status FROM user_plans WHERE id = ? AND user_id = ?', [planId, userId]);
  const pl = rows[0]; if (!pl || pl.status !== 'activo') return { error: 'Plan no encontrado.' };
  const pack = packs.get(pl.pack_key); if (!pack || !(pack.params || []).length) return { error: 'Este plan no se personaliza.' };
  const c = await db.query('SELECT COUNT(*) AS n FROM plan_checks WHERE plan_id = ?', [planId]);
  if (Number(c[0].n)) return { error: 'Ya empezaste el plan: para cambiarlo, abandónalo y vuelve a activarlo.' };
  const q = packs.resolveParams(pack, raw);
  await db.query('UPDATE user_plans SET params = ? WHERE id = ?', [JSON.stringify(q), planId]);
  const g = pack.goal && pack.goal(q);
  if (g && pl.goal_id) await db.query('UPDATE savings_goals SET target = ?, title = ? WHERE id = ? AND user_id = ?', [g.target, clip(g.title, 120), pl.goal_id, userId]);
  return { ok: true };
}

async function abandon(userId, planId) {
  const r = await db.query("UPDATE user_plans SET status = 'abandonado' WHERE id = ? AND user_id = ? AND status IN ('activo','terminado')", [planId, userId]);
  return r.affectedRows > 0;
}

// Reinicia un plan cerrado o terminado desde hoy (el cliente ya lo compró: no se puede volver a "activar" por la tienda).
// Lo que ya registró en sus secciones se conserva; el avance de días y la meta de ahorro empiezan de cero.
async function restart(userId, planId, today) {
  const rows = await db.query('SELECT id, status FROM user_plans WHERE id = ? AND user_id = ?', [planId, userId]);
  const pl = rows[0];
  if (!pl) return { error: 'Plan no encontrado.' };
  if (pl.status === 'activo') return { error: 'Ese plan ya está activo.' };
  const n = await db.query("SELECT COUNT(*) AS n FROM user_plans WHERE user_id = ? AND status = 'activo'", [userId]);
  if (Number(n[0].n) >= MAX_ACTIVE) return { error: 'Ya tienes ' + MAX_ACTIVE + ' planes activos. Cierra alguno para reiniciar este.' };
  await db.transaction(async (q) => {
    await q('DELETE FROM plan_checks WHERE plan_id = ?', [planId]);
    await q("UPDATE user_plans SET status = 'activo', start_date = ?, goal_id = NULL WHERE id = ? AND user_id = ?", [today, planId, userId]);
  });
  return { ok: true };
}

// Productos del catálogo (borrador) que aún no existen en la tienda. Lo usa el admin.
async function loadCatalog(status, onlyKeys) {
  const have = new Set((await db.query('SELECT pack_key FROM products WHERE pack_key IS NOT NULL')).map((r) => r.pack_key));
  let n = 0;
  for (const pk of packs.PACKS) {
    if (have.has(pk.key) || (onlyKeys && !onlyKeys.includes(pk.key))) continue;
    await db.query("INSERT INTO products (type, title, description, content_body, image_url, price_cents, currency, is_free, status, pack_key) VALUES (?, ?, ?, ?, ?, ?, 'COP', ?, ?, ?)", [pk.type, pk.title, clip(pk.tagline + ' ' + pk.description, 2000), packs.syllabus(pk), '/img/planes/' + pk.key + '.svg', pk.priceCop * 100, pk.priceCop === 0 ? 1 : 0, status === 'activo' ? 'activo' : 'borrador', pk.key]);
    n++;
  }
  return n;
}

// Pone al día la descripción y el temario de los planes ya cargados con lo que dice el código (no toca título, precio ni estado: esos son del admin).
async function syncCatalog() {
  const rows = await db.query('SELECT id, pack_key, description, content_body, image_url FROM products WHERE pack_key IS NOT NULL');
  let n = 0;
  for (const r of rows) {
    const pk = packs.get(r.pack_key); if (!pk) continue;
    const desc = clip(pk.tagline + ' ' + pk.description, 2000), body = packs.syllabus(pk);
    const img = r.image_url ? r.image_url : '/img/planes/' + pk.key + '.svg'; // solo si el admin no puso una propia
    if (desc === r.description && body === r.content_body && img === r.image_url) continue;
    await db.query('UPDATE products SET description = ?, content_body = ?, image_url = ? WHERE id = ?', [desc, body, img, r.id]);
    n++;
  }
  return n;
}

const NEW_KEYS = ['quema-calorias-14', 'control-calorias-30', 'hiit-quema-grasa-4-semanas', 'casa-en-orden-30', 'enfoque-21', 'viaje-sin-estres-30', 'metas-que-se-cumplen-30', 'manana-productiva-21', 'detox-digital-14', 'sueno-reparador-14', 'ingles-diario-30', 'auditoria-gastos-14', 'familia-unida-30'];

// Primera vez: deja los planes ya publicados en la Tienda (una sola vez; si el admin borra uno, no se recrea).
async function seedOnce() {
  const st = require('./settings');
  if (await st.getSetting('packs_seeded')) {
    // Tiendas ya sembradas: añade una sola vez los planes de calorías nuevos.
    if (await st.getSetting('packs_seeded_v3')) return 0;
    await st.setSetting('packs_seeded_v3', '1');
    return loadCatalog('activo', NEW_KEYS);
  }
  const n = await loadCatalog('activo');
  await st.setSetting('packs_seeded', '1');
  await st.setSetting('packs_seeded_v3', '1');
  return n;
}

// Texto del correo/aviso diario: qué toca hoy en cada plan activo.
async function digestText(userId, today) {
  const v = (await view(userId, today)).filter((p) => p.status === 'activo');
  const lines = [];
  for (const p of v) {
    if (p.cur && !p.cur.done && !p.cur.rest) lines.push(`• ${p.title} (día ${p.cur.n} de ${p.days}): ${p.cur.title}${p.cur.amount && !p.cur.title.includes(packs.money(p.cur.amount)) ? ' — ' + packs.money(p.cur.amount) : ''}`);
    else if (p.notStarted) lines.push(`• ${p.title}: empieza el ${p.start}.`);
  }
  return lines;
}

// Datos del aviso diario: lo de hoy y los planes con días atrasados (sin marcar).
async function nudgeInfo(userId, today) {
  const v = (await view(userId, today)).filter((p) => p.status === 'activo');
  const lines = await digestText(userId, today), late = [];
  for (const p of v) if (p.pending && p.pending.length) late.push({ title: p.title, n: p.pending.length });
  return { today: lines, late };
}

module.exports = { activate, view, check, uncheck, setParams, abandon, restart, loadCatalog, syncCatalog, seedOnce, digestText, nudgeInfo, MAX_ACTIVE, addDays };
