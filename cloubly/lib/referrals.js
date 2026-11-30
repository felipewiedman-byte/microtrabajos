// Referidos: cada cuenta tiene un enlace. Quien se registra con él recibe días extra de prueba; quien lo invitó gana meses gratis
// cuando el invitado PAGA su primer plan (no al registrarse: así no se abusa con cuentas falsas).
const crypto = require('crypto');
const { db, one, all, run, tx, now, settings, tryExec } = require('./db');
const Plans = require('./plans');
const mail = require('./mail');

db.exec(`CREATE TABLE IF NOT EXISTS ref_invites (id INTEGER PRIMARY KEY AUTOINCREMENT, referrer_id INTEGER NOT NULL, referred_id INTEGER NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'registered', reason TEXT NOT NULL DEFAULT '', months INTEGER NOT NULL DEFAULT 0, ip_hash TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, rewarded_at INTEGER, reward_at INTEGER)`);
try { db.exec('ALTER TABLE ref_invites ADD COLUMN reward_at INTEGER'); } catch { /* ya existe */ }
tryExec('CREATE INDEX IF NOT EXISTS idx_refinv_referrer ON ref_invites(referrer_id, status)');
tryExec("CREATE INDEX IF NOT EXISTS idx_refinv_held ON ref_invites(reward_at) WHERE status='held'");
for (const q of ['ALTER TABLE users ADD COLUMN rf_code TEXT', 'ALTER TABLE users ADD COLUMN rf_months INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE users ADD COLUMN rf_credit INTEGER NOT NULL DEFAULT 0', "ALTER TABLE users ADD COLUMN rf_ip TEXT NOT NULL DEFAULT ''"]) { try { db.exec(q); } catch { /* ya existe */ } }
tryExec('CREATE UNIQUE INDEX IF NOT EXISTS idx_user_rfcode ON users(rf_code) WHERE rf_code IS NOT NULL');
// Migración única: los códigos que ya se habían generado en la versión anterior (columna ref_code) se conservan para que los enlaces compartidos sigan funcionando.
try {
if (!db.prepare("SELECT 1 x FROM settings WHERE key='rf_cols_v1'").get()) {
  try { db.exec("UPDATE users SET rf_code=ref_code WHERE rf_code IS NULL AND ref_code GLOB '[a-hj-km-np-z2-9][a-hj-km-np-z2-9][a-hj-km-np-z2-9][a-hj-km-np-z2-9][a-hj-km-np-z2-9][a-hj-km-np-z2-9][a-hj-km-np-z2-9]'"); } catch { /* la columna antigua no existe */ }
  db.exec("INSERT INTO settings(key,value) VALUES ('rf_cols_v1','1')");
}
} catch (e) { console.error('[Vitrina] Migración rf_cols_v1 falló (el sitio sigue funcionando):', e.message); }

// Ajustes (Admin → Referidos). Valores por defecto: activo, 1 mes por invitado, tope 12 meses, +7 días de prueba para el invitado.
const cfg = () => { const s = settings(), n = (k, d, lo, hi) => { const v = parseInt(s[k], 10); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  return { on: s.ref_on !== '0', per: n('ref_months_per', 1, 1, 12), cap: n('ref_cap_months', 12, 1, 120), guest: n('ref_guest_days', 7, 0, 60), hold: n('ref_hold_days', 7, 0, 60), daily: n('ref_daily_max', 10, 1, 1000) }; };

const SALT = String(process.env.SESSION_SECRET || 'cambiar-este-secreto') + ':vitrina-ref';
const ipHash = (ip) => crypto.createHmac('sha256', SALT).update(String(ip || '')).digest('hex').slice(0, 24);
const normEmail = (e) => require('./trial').normEmail ? require('./trial').normEmail(e) : String(e || '').toLowerCase();
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789'; // sin letras ni números que se confunden
const newCode = () => Array.from(crypto.randomBytes(7), (b) => ALPHA[b % ALPHA.length]).join('');
// Código de la cuenta (se crea la primera vez que se pide).
function codeOf(userId) {
  const u = one('SELECT rf_code FROM users WHERE id=?', userId); if (!u) return null;
  if (u.rf_code) return u.rf_code;
  for (let i = 0; i < 8; i++) { const c = newCode(); try { run('UPDATE users SET rf_code=? WHERE id=? AND rf_code IS NULL', c, userId); const r = one('SELECT rf_code FROM users WHERE id=?', userId); if (r.rf_code) return r.rf_code; } catch { /* choque: otro intento */ } }
  return null;
}
// Quién invita con ese código (solo cuentas activas) o null.
const inviter = (code) => /^[a-z0-9]{6,10}$/.test(String(code || '')) && cfg().on ? one("SELECT id, name, email, rf_months, rf_ip FROM users WHERE rf_code=? AND status='active' AND role='owner'", String(code)) : null;

// Al registrarse con un enlace: devuelve los días extra de prueba y deja el registro del invitado.
function onSignup(code, newUser, ip) {
  const c = cfg(), inv = inviter(code); if (!inv || inv.id === newUser.id) return 0;
  run('UPDATE users SET rf_ip=? WHERE id=?', ipHash(ip), newUser.id);
  let status = 'registered', reason = '';
  const today = one("SELECT COUNT(*) c FROM ref_invites WHERE referrer_id=? AND created_at>? AND status<>'rejected'", inv.id, now() - 86400000).c;
  if (normEmail(inv.email) === normEmail(newUser.email)) { status = 'rejected'; reason = 'mismo correo'; }
  else if (inv.rf_ip && inv.rf_ip === ipHash(ip)) { status = 'rejected'; reason = 'misma red de registro'; }
  else if (today >= c.daily) { status = 'rejected'; reason = 'demasiados registros en un día'; }
  try { run('INSERT INTO ref_invites(referrer_id,referred_id,status,reason,ip_hash,created_at) VALUES (?,?,?,?,?,?)', inv.id, newUser.id, status, reason, ipHash(ip), now()); } catch { return 0; }
  return status === 'rejected' ? 0 : c.guest;
}
// Primer pago real del invitado: el invitador gana meses (hasta el tope). Se llama dentro de la transacción de activar el plan.
function reward(referredId, orderAmount) {
  const row = one("SELECT * FROM ref_invites WHERE referred_id=? AND status='registered'", referredId);
  if (!row || !(Number(orderAmount) > 0)) return null;
  const c = cfg();
  if (c.hold > 0) { run("UPDATE ref_invites SET status='held', reward_at=? WHERE id=?", now() + c.hold * 86400000, row.id); return null; } // periodo de garantía: el mes llega después
  return grant(row);
}
// Entrega el premio de los referidos cuya garantía ya venció (se llama cada pocos minutos).
function releaseDue() {
  let n = 0;
  for (const row of all("SELECT * FROM ref_invites WHERE status='held' AND reward_at<=? ORDER BY reward_at LIMIT 100", now())) {
    const res = tx(() => grant(row)); n++;
    notifyReward(res, (one('SELECT name FROM users WHERE id=?', row.referred_id) || {}).name || 'Tu invitado');
  }
  return n;
}
// El administrador anula un premio (p. ej. porque se reembolsó el pago): si estaba en garantía no se entrega; si ya se entregó, se retira.
function revoke(id) {
  const row = one('SELECT * FROM ref_invites WHERE id=?', id); if (!row || ['revoked', 'rejected'].includes(row.status)) return false;
  if (row.status === 'rewarded' && row.months > 0) {
    const inv = one('SELECT * FROM users WHERE id=?', row.referrer_id);
    if (inv) {
      let rem = row.months; const take = Math.min(inv.rf_credit || 0, rem); rem -= take;
      let until = inv.plan_until; if (rem > 0 && until && until > now()) until = Math.max(now(), Plans.addMonths(until, -rem));
      run('UPDATE users SET rf_credit=rf_credit-?, plan_until=?, rf_months=MAX(0, rf_months-?) WHERE id=?', take, until, row.months, inv.id);
    }
  }
  run("UPDATE ref_invites SET status='revoked', reason='anulado por el administrador', months=0 WHERE id=?", row.id);
  return true;
}
function grant(row) {
  const c = cfg(), inv = one("SELECT * FROM users WHERE id=? AND status='active'", row.referrer_id);
  if (!inv) { run("UPDATE ref_invites SET status='rejected', reason='invitador inactivo' WHERE id=?", row.id); return null; }
  const give = Math.max(0, Math.min(c.per, c.cap - (inv.rf_months || 0)));
  run("UPDATE ref_invites SET status='rewarded', months=?, reason=?, rewarded_at=? WHERE id=?", give, give < c.per ? (give ? 'tope parcial' : 'tope alcanzado') : '', now(), row.id);
  if (!give) return { inv, months: 0 };
  const paid = ['basic', 'pro'].includes(inv.plan) && inv.plan_until && inv.plan_until > now();
  if (paid) run('UPDATE users SET plan_until=?, rf_months=rf_months+? WHERE id=?', Plans.addMonths(inv.plan_until, give), give, inv.id);
  else run('UPDATE users SET rf_credit=rf_credit+?, rf_months=rf_months+? WHERE id=?', give, give, inv.id); // se aplica en su próxima compra
  return { inv, months: give, paid };
}
function notifyReward(res, invitedName) {
  if (!res || !res.months) return;
  const t = res.paid ? 'Ya sumamos el mes a tu plan.' : 'Lo aplicaremos cuando contrates tu plan.';
  mail.send({ to: res.inv.email, subject: `¡Ganaste ${res.months} ${res.months === 1 ? 'mes' : 'meses'} gratis!`, title: '¡Un invitado tuyo ya es cliente!', lines: [`${invitedName} contrató su plan con tu enlace.`, `Ganaste ${res.months} ${res.months === 1 ? 'mes' : 'meses'} gratis. ${t}`] }).catch(() => {});
}
// Compra del propio invitador: se le suman los meses guardados.
function applyCredit(userId, planUntil) {
  const u = one('SELECT rf_credit FROM users WHERE id=?', userId); if (!u || !u.rf_credit) return planUntil;
  run('UPDATE users SET rf_credit=0 WHERE id=?', userId);
  return Plans.addMonths(planUntil, u.rf_credit);
}
function stats(userId) {
  const c = cfg(), rows = all(`SELECT r.status, r.months, r.created_at, r.rewarded_at, r.reward_at, u.name FROM ref_invites r JOIN users u ON u.id=r.referred_id WHERE r.referrer_id=? AND r.status NOT IN ('rejected','revoked') ORDER BY r.id DESC LIMIT 100`, userId);
  const me = one('SELECT rf_months, rf_credit FROM users WHERE id=?', userId) || {};
  return { rows, registered: rows.length, paid: rows.filter((x) => ['held', 'rewarded'].includes(x.status)).length, earned: me.rf_months || 0, credit: me.rf_credit || 0, cap: c.cap, per: c.per, guest: c.guest, left: Math.max(0, c.cap - (me.rf_months || 0)) };
}
const schedule = () => { try { releaseDue(); } catch (e) { console.error('[Vitrina] Referidos (arranque):', e.message); } return setInterval(() => { try { releaseDue(); } catch (e) { console.error('[Vitrina] Referidos:', e.message); } }, Number(process.env.REF_MS) || 10 * 60 * 1000).unref(); };
module.exports = { cfg, codeOf, inviter, onSignup, reward, grant, releaseDue, revoke, schedule, notifyReward, applyCredit, stats, ipHash };
