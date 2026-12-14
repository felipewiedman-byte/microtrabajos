// Beneficios que concede Wiedman Records (distribución musical, plan Artista Plus): días del plan Creador de Autoría.
// Reglas de seguridad: solo planes de la lista, nunca se baja a alguien de un plan superior vigente,
// solo se aplica a cuentas con el correo VERIFICADO, y (origen, ref) hace cada aviso idempotente.
const crypto = require('crypto');
const db = require('./db');
const { planFor, activatePlan } = require('./plans');

const PLANES_OK = new Set(['creador']);
const secret = () => { const s = process.env.WIEDMAN_PUENTE_SECRET || ''; return s.length >= 32 ? s : ''; };
const firma = (s, ts, d) => crypto.createHmac('sha256', s).update([ts, d.email, d.plan_id, d.dias, d.origen, d.ref].join('\n')).digest('hex');
function firmaOk(d, ts, sig) {
  const s = secret(); if (!s) return false;
  const t = Number(ts); if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const a = Buffer.from(firma(s, ts, d)); const b = Buffer.from(String(sig || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function validar(d) {
  const email = String(d.email || '').toLowerCase().trim(); const dias = Number(d.dias);
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 190) return null;
  if (!PLANES_OK.has(String(d.plan_id))) return null;
  if (!Number.isInteger(dias) || dias < 1 || dias > 800) return null;
  if (!/^[a-z_]{3,30}$/.test(String(d.origen || ''))) return null;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(String(d.ref || ''))) return null;
  return { email, plan_id: String(d.plan_id), dias, origen: String(d.origen), ref: String(d.ref) };
}
// Aplica un beneficio pendiente a una cuenta concreta (dentro de transacción). Devuelve 'aplicado' u 'omitido'.
async function aplicarUno(conn, userId, b) {
  const [[x]] = await conn.query('SELECT aplicado_at FROM beneficios WHERE id=? FOR UPDATE', [b.id]);
  if (!x || x.aplicado_at) return 'ya';
  const [[u]] = await conn.query('SELECT plan_id, plan_until FROM users WHERE id=? FOR UPDATE', [userId]);
  const activo = u.plan_until && new Date(u.plan_until) > new Date();
  let nota = null; let estado = 'aplicado';
  if (activo && u.plan_id !== b.plan_id) {
    const [pl] = await conn.query('SELECT id, price FROM plans WHERE id IN (?,?)', [u.plan_id, b.plan_id]);
    const cur = pl.find((p) => p.id === u.plan_id); const nuevo = pl.find((p) => p.id === b.plan_id);
    if (cur && nuevo && Number(cur.price) >= Number(nuevo.price)) { estado = 'omitido'; nota = 'plan_igual_o_superior_vigente'; }
  }
  if (estado === 'aplicado') await activatePlan(userId, b.plan_id, b.dias, conn);
  await conn.query('UPDATE beneficios SET aplicado_at=UTC_TIMESTAMP(), user_id=?, nota=? WHERE id=?', [userId, nota, b.id]);
  return estado;
}
// Aplica todos los pendientes de un correo a una cuenta cuyo correo está verificado.
async function aplicarPendientes(userId) {
  const [[u]] = await db.query('SELECT email, email_verified_at FROM users WHERE id=?', [userId]);
  if (!u || !u.email_verified_at) return 0;
  const [pend] = await db.query('SELECT * FROM beneficios WHERE email=? AND aplicado_at IS NULL ORDER BY id', [u.email.toLowerCase()]);
  let n = 0;
  for (const b of pend) {
    const conn = await db.getConnection();
    try { await conn.beginTransaction(); const r = await aplicarUno(conn, userId, b); await conn.commit(); if (r === 'aplicado') n++; }
    catch (e) { await conn.rollback(); console.error('beneficios:', e.message); }
    finally { conn.release(); }
  }
  return n;
}
// Registra un beneficio llegado desde Wiedman y lo aplica si la cuenta ya existe y está verificada.
async function conceder(d) {
  await db.query('INSERT IGNORE INTO beneficios (email, plan_id, dias, origen, ref) VALUES (?,?,?,?,?)', [d.email, d.plan_id, d.dias, d.origen, d.ref]);
  const [[b]] = await db.query('SELECT * FROM beneficios WHERE origen=? AND ref=?', [d.origen, d.ref]);
  if (b.aplicado_at) return { estado: b.nota ? 'omitido' : 'aplicado' };
  const [[u]] = await db.query('SELECT id, email_verified_at, disabled FROM users WHERE email=?', [d.email]);
  if (!u || !u.email_verified_at || u.disabled) return { estado: 'pendiente' };
  await aplicarPendientes(u.id);
  const [[c]] = await db.query('SELECT aplicado_at, nota FROM beneficios WHERE id=?', [b.id]);
  return { estado: c.aplicado_at ? (c.nota ? 'omitido' : 'aplicado') : 'pendiente' };
}
module.exports = { secret, firma, firmaOk, validar, conceder, aplicarPendientes, PLANES_OK };
