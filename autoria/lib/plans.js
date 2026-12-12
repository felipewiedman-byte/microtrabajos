const db = require('./db');

// Plan vigente del usuario: si venció, cuenta como "gratis"
async function planFor(userId) {
  const [[p]] = await db.query(
    `SELECT u.plan_id AS own_plan, u.plan_until, p.* FROM users u
       JOIN plans p ON p.id = IF(u.plan_until IS NOT NULL AND u.plan_until < UTC_TIMESTAMP(), 'gratis', u.plan_id)
      WHERE u.id=?`, [userId]);
  return p;
}
async function usage(userId) {
  const [[a]] = await db.query(
    "SELECT COUNT(*) n FROM registrations WHERE user_id=? AND registered_at >= DATE_FORMAT(UTC_TIMESTAMP(),'%Y-%m-01')", [userId]);
  const [[b]] = await db.query(
    'SELECT COALESCE(SUM(f.size_bytes),0) bytes FROM work_files f JOIN works w ON w.id=f.work_id WHERE w.user_id=? AND f.stored_as IS NOT NULL', [userId]);
  return { registrosMes: a.n, bytes: Number(b.bytes) };
}
// Suma 30 días (acumula si ya tenía ese plan vigente)
async function activatePlan(userId, planId, days = 30) {
  const [[u]] = await db.query('SELECT plan_id, plan_until FROM users WHERE id=?', [userId]);
  const now = new Date();
  const base = u.plan_id === planId && u.plan_until && new Date(u.plan_until) > now ? new Date(u.plan_until) : now;
  const until = new Date(base.getTime() + days * 864e5);
  await db.query('UPDATE users SET plan_id=?, plan_until=? WHERE id=?', [planId, until, userId]);
  return until;
}
module.exports = { planFor, usage, activatePlan };
