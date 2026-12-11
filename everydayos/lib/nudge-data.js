'use strict';
// Qué le toca hoy a una persona: plan guiado, pendientes, hábitos, metas de ahorro, estudio y ejercicio.
// Pocas consultas acotadas. Todo lo que ella misma creó cuenta, no solo lo que compró.
const db = require('./db');
const D = require('./dates');
const settings = require('./settings');
const nudge = require('./nudge');

const days = (a, b) => Math.max(0, Math.round((D.toMs(a) - D.toMs(b)) / 86400000));
const clip = (s, n = 60) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

async function sectionsFor(userId, today) {
  const plans = require('./plans');
  const [info, tasks, habits, fit, goals, courses, idates] = await Promise.all([
    plans.nudgeInfo(userId, today),
    db.query('SELECT title, due_date FROM tasks WHERE user_id = ? AND is_done = 0 AND due_date IS NOT NULL AND due_date <= ? ORDER BY due_date LIMIT 4', [userId, today]),
    db.query("SELECT title, MAX(item_date) AS last FROM module_items WHERE user_id = ? AND module = 'habitos' AND item_date >= ? AND COALESCE(category, '') <> 'Plan guiado' GROUP BY title LIMIT 20", [userId, D.addDays(today, -14)]),
    db.query("SELECT MAX(item_date) AS last FROM module_items WHERE user_id = ? AND module = 'fitness' AND item_date >= ? AND COALESCE(category, '') <> 'Plan guiado'", [userId, D.addDays(today, -21)]),
    db.query("SELECT g.title, COALESCE(MAX(d.dep_date), DATE(g.created_at)) AS last FROM savings_goals g LEFT JOIN savings_deposits d ON d.goal_id = g.id WHERE g.user_id = ? AND g.id NOT IN (SELECT goal_id FROM user_plans WHERE user_id = ? AND status = 'activo' AND goal_id IS NOT NULL) GROUP BY g.id, g.title, g.created_at LIMIT 10", [userId, userId]),
    db.query("SELECT c.title, COALESCE((SELECT MAX(session_date) FROM study_sessions s WHERE s.course_id = c.id), DATE(c.created_at)) AS last FROM courses c WHERE c.user_id = ? AND c.status = 'activo' ORDER BY c.id DESC LIMIT 3", [userId]),
    db.query('SELECT title, kind, event_date, yearly, remind_days FROM important_dates WHERE user_id = ? LIMIT 100', [userId]),
  ]);
  const sec = [];
  sec.push({ cat: 'plan', today: info.today, late: info.late });
  sec.push({ cat: 'fechas', items: require('./fechas').lines(idates, today) });
  sec.push({ cat: 'tareas', items: tasks.map((t) => { const d = String(t.due_date).slice(0, 10); return d < today ? `• ${clip(t.title)}: venció hace ${days(today, d)} ${days(today, d) === 1 ? 'día' : 'días'}.` : `• ${clip(t.title)}: es para hoy.`; }) });
  sec.push({ cat: 'habitos', items: habits.filter((h) => String(h.last).slice(0, 10) < today).slice(0, 3).map((h) => `• ${clip(h.title)}: hoy aún no lo registras.`) });
  const fl = fit[0] && fit[0].last ? String(fit[0].last).slice(0, 10) : '';
  sec.push({ cat: 'fitness', items: fl && days(today, fl) >= 3 ? [`• Hace ${days(today, fl)} días que no registras ejercicio. Hoy es buen día para moverte.`] : [] });
  sec.push({ cat: 'ahorro', items: goals.filter((g) => days(today, String(g.last).slice(0, 10)) >= 7).slice(0, 2).map((g) => `• ${clip(g.title)}: llevas ${days(today, String(g.last).slice(0, 10))} días sin aportar. Aunque sea poco, suma.`) });
  sec.push({ cat: 'estudio', items: courses.filter((c) => days(today, String(c.last).slice(0, 10)) >= 3).slice(0, 2).map((c) => `• ${clip(c.title)}: llevas ${days(today, String(c.last).slice(0, 10))} días sin estudiar.`) });
  return sec;
}

async function pools() {
  const all = await settings.getAllSettings();
  return Object.fromEntries(nudge.CATS.map(([c]) => [c, nudge.messages(all.coach_msgs, all['coach_msgs_' + c], c)]));
}

// Mensaje completo del día para una persona (o null si no le toca nada).
async function compose(userId, today, name, brandName) {
  return nudge.build({ name, brandName, userId, date: today, pools: await pools(), sections: await sectionsFor(userId, today) });
}

module.exports = { sectionsFor, compose, pools };
