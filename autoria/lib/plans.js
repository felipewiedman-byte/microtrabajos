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
// Suma 30 días. Mismo plan vigente: se acumula. Plan superior: los días que quedaban del plan anterior
// se convierten (por precio) en días extra del nuevo, para no perder lo ya pagado.
// Recibe una conexión para poder usarse dentro de una transacción.
async function activatePlan(userId, planId, days = 30, conn = db) {
  const [[u]] = await conn.query('SELECT plan_id, plan_until FROM users WHERE id=? FOR UPDATE', [userId]);
  const now = new Date(); const active = u.plan_until && new Date(u.plan_until) > now;
  let base = now; let extra = 0;
  if (active && u.plan_id === planId) base = new Date(u.plan_until);
  else if (active && u.plan_id !== 'gratis') {
    const [pl] = await conn.query('SELECT id, price FROM plans WHERE id IN (?,?)', [u.plan_id, planId]);
    const o = pl.find((x) => x.id === u.plan_id); const n = pl.find((x) => x.id === planId);
    if (o && n && Number(o.price) > 0 && Number(n.price) > Number(o.price)) extra = Math.floor(((new Date(u.plan_until) - now) / 864e5) * Number(o.price) / Number(n.price));
  }
  const until = new Date(base.getTime() + (days + extra) * 864e5);
  await conn.query('UPDATE users SET plan_id=?, plan_until=? WHERE id=?', [planId, until, userId]);
  return until;
}
// ¿Puede comprar este plan? No se permite bajar a uno más barato mientras el actual siga vigente
async function canBuy(userId, plan) {
  const cur = await planFor(userId);
  const [[u]] = await db.query('SELECT plan_until FROM users WHERE id=?', [userId]);
  if (cur.id !== 'gratis' && cur.id !== plan.id && Number(cur.price) > Number(plan.price)) return { ok: false, plan: cur, until: u.plan_until };
  return { ok: true };
}
module.exports = { planFor, usage, activatePlan, canBuy };
