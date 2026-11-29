// Referidos: cada cuenta tiene un enlace. Quien se registra con él recibe días extra de prueba; quien lo invitó gana meses gratis
// cuando el invitado PAGA su primer plan (no al registrarse: así no se abusa con cuentas falsas).
const crypto = require('crypto');
const { db, one, all, run, tx, now, settings } = require('./db');
const Plans = require('./plans');
const mail = require('./mail');

db.exec(`CREATE TABLE IF NOT EXISTS referrals (id INTEGER PRIMARY KEY AUTOINCREMENT, referrer_id INTEGER NOT NULL, referred_id INTEGER NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'registered', reason TEXT NOT NULL DEFAULT '', months INTEGER NOT NULL DEFAULT 0, ip_hash TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, rewarded_at INTEGER)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_ref_referrer ON referrals(referrer_id, status)');
for (const q of ['ALTER TABLE users ADD COLUMN ref_code TEXT', 'ALTER TABLE users ADD COLUMN ref_months INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE users ADD COLUMN ref_credit INTEGER NOT NULL DEFAULT 0', "ALTER TABLE users ADD COLUMN reg_ip TEXT NOT NULL DEFAULT ''"]) { try { db.exec(q); } catch { /* ya existe */ } }
try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_user_refcode ON users(ref_code) WHERE ref_code IS NOT NULL'); } catch { /* ignorar */ }

// Ajustes (Admin → Referidos). Valores por defecto: activo, 1 mes por invitado, tope 12 meses, +7 días de prueba para el invitado.
const cfg = () => { const s = settings(), n = (k, d, lo, hi) => { const v = parseInt(s[k], 10); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  return { on: s.ref_on !== '0', per: n('ref_months_per', 1, 1, 12), cap: n('ref_cap_months', 12, 1, 120), guest: n('ref_guest_days', 7, 0, 60) }; };

const SALT = String(process.env.SESSION_SECRET || 'cambiar-este-secreto') + ':vitrina-ref';
const ipHash = (ip) => crypto.createHmac('sha256', SALT).update(String(ip || '')).digest('hex').slice(0, 24);
const normEmail = (e) => require('./trial').normEmail ? require('./trial').normEmail(e) : String(e || '').toLowerCase();
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789'; // sin letras ni números que se confunden
const newCode = () => Array.from(crypto.randomBytes(7), (b) => ALPHA[b % ALPHA.length]).join('');
// Código de la cuenta (se crea la primera vez que se pide).
function codeOf(userId) {
  const u = one('SELECT ref_code FROM users WHERE id=?', userId); if (!u) return null;
  if (u.ref_code) return u.ref_code;
  for (let i = 0; i < 8; i++) { const c = newCode(); try { run('UPDATE users SET ref_code=? WHERE id=? AND ref_code IS NULL', c, userId); const r = one('SELECT ref_code FROM users WHERE id=?', userId); if (r.ref_code) return r.ref_code; } catch { /* choque: otro intento */ } }
  return null;
}
// Quién invita con ese código (solo cuentas activas) o null.
const inviter = (code) => /^[a-z0-9]{6,10}$/.test(String(code || '')) && cfg().on ? one("SELECT id, name, email, ref_months, reg_ip FROM users WHERE ref_code=? AND status='active' AND role='owner'", String(code)) : null;

// Al registrarse con un enlace: devuelve los días extra de prueba y deja el registro del invitado.
function onSignup(code, newUser, ip) {
  const c = cfg(), inv = inviter(code); if (!inv || inv.id === newUser.id) return 0;
  run('UPDATE users SET reg_ip=? WHERE id=?', ipHash(ip), newUser.id);
  let status = 'registered', reason = '';
  if (normEmail(inv.email) === normEmail(newUser.email)) { status = 'rejected'; reason = 'mismo correo'; }
  else if (inv.reg_ip && inv.reg_ip === ipHash(ip)) { status = 'rejected'; reason = 'misma red de registro'; }
  try { run('INSERT INTO referrals(referrer_id,referred_id,status,reason,ip_hash,created_at) VALUES (?,?,?,?,?,?)', inv.id, newUser.id, status, reason, ipHash(ip), now()); } catch { return 0; }
  return status === 'rejected' ? 0 : c.guest;
}
// Primer pago real del invitado: el invitador gana meses (hasta el tope). Se llama dentro de la transacción de activar el plan.
function reward(referredId, orderAmount) {
  const row = one("SELECT * FROM referrals WHERE referred_id=? AND status='registered'", referredId);
  if (!row || !(Number(orderAmount) > 0)) return null;
  return grant(row);
}
function grant(row) {
  const c = cfg(), inv = one("SELECT * FROM users WHERE id=? AND status='active'", row.referrer_id);
  if (!inv) { run("UPDATE referrals SET status='rejected', reason='invitador inactivo' WHERE id=?", row.id); return null; }
  const give = Math.max(0, Math.min(c.per, c.cap - (inv.ref_months || 0)));
  run("UPDATE referrals SET status='rewarded', months=?, reason=?, rewarded_at=? WHERE id=?", give, give < c.per ? (give ? 'tope parcial' : 'tope alcanzado') : '', now(), row.id);
  if (!give) return { inv, months: 0 };
  const paid = ['basic', 'pro'].includes(inv.plan) && inv.plan_until && inv.plan_until > now();
  if (paid) run('UPDATE users SET plan_until=?, ref_months=ref_months+? WHERE id=?', Plans.addMonths(inv.plan_until, give), give, inv.id);
  else run('UPDATE users SET ref_credit=ref_credit+?, ref_months=ref_months+? WHERE id=?', give, give, inv.id); // se aplica en su próxima compra
  return { inv, months: give, paid };
}
function notifyReward(res, invitedName) {
  if (!res || !res.months) return;
  const t = res.paid ? 'Ya sumamos el mes a tu plan.' : 'Lo aplicaremos cuando contrates tu plan.';
  mail.send({ to: res.inv.email, subject: `¡Ganaste ${res.months} ${res.months === 1 ? 'mes' : 'meses'} gratis!`, title: '¡Un invitado tuyo ya es cliente!', lines: [`${invitedName} contrató su plan con tu enlace.`, `Ganaste ${res.months} ${res.months === 1 ? 'mes' : 'meses'} gratis. ${t}`] }).catch(() => {});
}
// Compra del propio invitador: se le suman los meses guardados.
function applyCredit(userId, planUntil) {
  const u = one('SELECT ref_credit FROM users WHERE id=?', userId); if (!u || !u.ref_credit) return planUntil;
  run('UPDATE users SET ref_credit=0 WHERE id=?', userId);
  return Plans.addMonths(planUntil, u.ref_credit);
}
function stats(userId) {
  const c = cfg(), rows = all(`SELECT r.status, r.months, r.created_at, r.rewarded_at, u.name FROM referrals r JOIN users u ON u.id=r.referred_id WHERE r.referrer_id=? AND r.status<>'rejected' ORDER BY r.id DESC LIMIT 100`, userId);
  const me = one('SELECT ref_months, ref_credit FROM users WHERE id=?', userId) || {};
  return { rows, registered: rows.length, paid: rows.filter((x) => x.status === 'rewarded').length, earned: me.ref_months || 0, credit: me.ref_credit || 0, cap: c.cap, per: c.per, guest: c.guest, left: Math.max(0, c.cap - (me.ref_months || 0)) };
}
module.exports = { cfg, codeOf, inviter, onSignup, reward, grant, notifyReward, applyCredit, stats, ipHash };
