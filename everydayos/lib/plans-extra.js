'use strict';
// Planes guiados, etapa 2: hora de aviso propia y lista de compras de la semana para los planes de comida.
const db = require('./db');
const packs = require('./packs');
const menus = require('./menus');
const { addDays } = require('./dates');

const validTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || ''));

async function ownPlan(userId, planId) {
  const r = await db.query("SELECT id, pack_key, title, start_date, params, status FROM user_plans WHERE id = ? AND user_id = ?", [planId, userId]);
  return r[0] || null;
}

// Guarda la hora de aviso del plan ('' la quita).
async function setRemindTime(userId, planId, time) {
  const t = String(time || '').trim();
  if (t && !validTime(t)) return { error: 'La hora no es válida. Usa el formato 07:30.' };
  const pl = await ownPlan(userId, planId);
  if (!pl) return { error: 'Plan no encontrado.' };
  await db.query('UPDATE user_plans SET remind_time = ?, last_remind = NULL WHERE id = ?', [t || null, planId]);
  return { ok: true, off: !t };
}

// Ingredientes de los próximos 7 días (desde hoy; si el plan aún no empieza, desde el día 1) sumados.
async function weekShopping(userId, planId, today) {
  const pl = await ownPlan(userId, planId);
  if (!pl || pl.status !== 'activo') return { error: 'Ese plan ya no está activo.' };
  const pack = packs.get(pl.pack_key); if (!pack) return { error: 'Plan no encontrado.' };
  const q = packs.resolveParams(pack, (() => { try { return JSON.parse(pl.params || '{}'); } catch (e) { return {}; } })());
  const idx = Math.max(1, packs.dayIndex(String(pl.start_date).slice(0, 10), today));
  const lists = [];
  for (let n = idx; n < idx + 7 && n <= pack.days; n++) { const d = pack.day(n, q); if (d && d.foods) lists.push(d.foods); }
  if (!lists.length) return { error: 'Este plan no trae ingredientes para comprar.' };
  return { title: `Mercado: ${pl.title} (días ${idx}–${Math.min(pack.days, idx + 6)})`, items: menus.shopping(lists) };
}

// Crea la lista en Alimentación → Lista de compras.
async function saveShopping(userId, planId, today) {
  const w = await weekShopping(userId, planId, today);
  if (w.error) return w;
  await db.transaction(async (q) => {
    const r = await q('INSERT INTO shopping_lists (user_id, title) VALUES (?, ?)', [userId, w.title.slice(0, 255)]);
    for (const it of w.items) await q('INSERT INTO shopping_list_items (shopping_list_id, name, quantity) VALUES (?, ?, ?)', [r.insertId, it.name.slice(0, 255), it.quantity.slice(0, 60)]);
  });
  return { ok: true, count: w.items.length };
}

// Cada minuto: avisa de lo que toca hoy a quien eligió hora (push; si no tiene dispositivo, correo). Una vez por día.
async function processPlanReminders(sendPush, sendEmail, now = new Date()) {
  const { localToday } = require('./dues');
  const today = localToday();
  const hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const from = new Date(now.getTime() - 120 * 60000);
  const hmFrom = String(from.getHours()).padStart(2, '0') + ':' + String(from.getMinutes()).padStart(2, '0');
  if (hmFrom > hm) return; // cruce de medianoche: se omite, no se avisa tarde
  const rows = await db.query(
    "SELECT id, user_id FROM user_plans WHERE status = 'activo' AND remind_time IS NOT NULL AND remind_time <= ? AND remind_time >= ? AND (last_remind IS NULL OR last_remind < ?) LIMIT 300",
    [hm, hmFrom, today]);
  if (!rows.length) return;
  const plans = require('./plans');
  const nudge = require('./nudge');
  for (const r of rows) {
    try {
      await db.query('UPDATE user_plans SET last_remind = ? WHERE id = ?', [today, r.id]);
      const p = (await plans.view(r.user_id, today)).find((x) => x.id === r.id);
      if (!p || !p.cur || p.cur.done || p.cur.rest) continue;
      const phrase = nudge.pick(nudge.CAT_MSGS.plan, r.user_id, today, r.id);
      const body = `Ahora toca: ${p.cur.title}. ${phrase}`;
      const hasDev = (await db.query('SELECT 1 FROM push_subscriptions WHERE user_id = ? LIMIT 1', [r.user_id])).length > 0;
      if (hasDev) await sendPush(r.user_id, body.slice(0, 180));
      else await sendEmail(r.user_id, `Es la hora de tu plan: ${p.title}`, (row) => `Hola ${row.name || ''},\n\nHoy, día ${p.cur.n} de ${p.days}: ${p.cur.title}\n\n${p.cur.detail}\n\n${phrase}\n\nCuando termines, márcalo en «Mis planes».\n\n— NEXORA`, { cta: { label: 'Ver mi plan de hoy', path: '/planes' } });
    } catch (err) { console.error('[notify] aviso de plan', r.id, err.message); }
  }
}

module.exports = { validTime, setRemindTime, weekShopping, saveShopping, processPlanReminders };
