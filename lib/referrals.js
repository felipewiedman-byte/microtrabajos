// Programa de referidos: cada negocio tiene un enlace. Cuando la persona invitada paga su PRIMER plan,
// los dos reciben meses gratis (el pago real evita cuentas falsas para cobrar el premio).
const crypto = require('crypto');
const { one, all, run, now, tx, settings } = require('./db');
const Plans = require('./plans');
const { normEmail } = require('./trial');

const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
const CAP_MONTHS = 12; // máximo de meses que un negocio puede ganar invitando
const on = () => settings().ref_on === '1';
const months = () => Math.max(1, Math.min(3, parseInt(settings().ref_months, 10) || 1));
const newCode = () => Array.from(crypto.randomBytes(7), (b) => ALPHA[b % ALPHA.length]).join('');
function ensureCode(userId) {
  const u = one('SELECT ref_code FROM users WHERE id=?', userId);
  if (!u) return '';
  if (u.ref_code) return u.ref_code;
  for (let i = 0; i < 8; i++) {
    const c = newCode();
    try { run('UPDATE users SET ref_code=? WHERE id=? AND ref_code IS NULL', c, userId); return one('SELECT ref_code FROM users WHERE id=?', userId).ref_code; } catch { /* código repetido: se intenta otro */ }
  }
  return '';
}
// Cuentas que ya existían reciben su código al arrancar.
for (const u of all("SELECT id FROM users WHERE role='owner' AND ref_code IS NULL")) ensureCode(u.id);

const clean = (c) => { const t = String(c || '').toLowerCase(); return /^[a-z0-9]{4,12}$/.test(t) ? t : ''; };
const find = (code) => { const c = clean(code); return c ? one("SELECT u.id, u.email, u.name, s.name AS shop FROM users u LEFT JOIN shops s ON s.user_id=u.id WHERE u.ref_code=? AND u.role='owner' AND u.status='active'", c) : null; };
const link = (base, code) => `${base}/r/${code}`;

// Registra quién invitó a la cuenta nueva (ignora códigos falsos y la auto‑invitación).
function attach(newUserId, newEmail, code) {
  if (!on()) return false;
  const ref = find(code);
  if (!ref || ref.id === newUserId || normEmail(ref.email) === normEmail(newEmail)) return false;
  run('UPDATE users SET referred_by=? WHERE id=? AND referred_by IS NULL', ref.id, newUserId);
  run('INSERT OR IGNORE INTO referrals(referrer_id, referred_id, created_at) VALUES (?,?,?)', ref.id, newUserId, now());
  return true;
}
const earned = (referrerId) => one('SELECT COALESCE(SUM(months),0) m FROM referrals WHERE referrer_id=? AND rewarded_at IS NOT NULL', referrerId).m;

// Se llama al activarse un plan pagado. Premia solo la primera compra real de la persona invitada.
function reward(referredId) {
  if (!on()) return null;
  const done = tx(() => {
    const r = one('SELECT * FROM referrals WHERE referred_id=? AND rewarded_at IS NULL', referredId);
    if (!r) return null;
    if (one("SELECT COUNT(*) c FROM plan_orders WHERE user_id=? AND status='paid'", referredId).c !== 1) return null; // solo la primera compra
    const referrer = one("SELECT * FROM users WHERE id=? AND role='owner' AND status='active'", r.referrer_id), referred = one('SELECT * FROM users WHERE id=?', referredId);
    const m = Math.max(0, Math.min(months(), CAP_MONTHS - earned(r.referrer_id)));
    run('UPDATE referrals SET rewarded_at=?, months=? WHERE id=?', now(), m, r.id);
    if (!referrer || !referred || m <= 0) return null;
    const t = now(), paid = ['basic', 'pro'].includes(referrer.plan) && referrer.plan_until && referrer.plan_until > t;
    // El que invitó: suma meses a su plan vigente, o recibe el plan Básico si no tenía uno de pago.
    if (paid) run('UPDATE users SET plan_until=? WHERE id=?', Plans.addMonths(referrer.plan_until, m), referrer.id);
    else run("UPDATE users SET plan='basic', plan_until=? WHERE id=?", Plans.addMonths(t, m), referrer.id);
    // La persona invitada: meses extra sobre el plan que acaba de pagar.
    run('UPDATE users SET plan_until=? WHERE id=?', Plans.addMonths(referred.plan_until || t, m), referred.id);
    return { referrer, referred, m };
  });
  if (done) {
    require('./pagecache').bustAll();
    const mail = require('./mail'), site = settings().site_name, txt = `${done.m} ${done.m === 1 ? 'mes' : 'meses'}`;
    mail.send({ to: done.referrer.email, subject: `¡Ganaste ${txt} gratis en ${site}!`, title: `¡Ganaste ${txt} gratis!`, lines: [`${done.referred.name.split(' ')[0]} contrató su plan con tu invitación.`, `Ya sumamos ${txt} a tu cuenta. Gracias por recomendarnos.`] }).catch(() => {});
    mail.send({ to: done.referred.email, subject: `Tienes ${txt} extra en ${site}`, title: `¡${txt[0].toUpperCase() + txt.slice(1)} extra para ti!`, lines: [`Por llegar con una invitación, sumamos ${txt} gratis a tu plan.`] }).catch(() => {});
  }
  return done;
}
function stats(userId) {
  const rows = all('SELECT r.*, u.name, s.name AS shop FROM referrals r JOIN users u ON u.id=r.referred_id LEFT JOIN shops s ON s.user_id=u.id WHERE r.referrer_id=? ORDER BY r.id DESC LIMIT 50', userId);
  return { invited: rows.length, paid: rows.filter((r) => r.rewarded_at).length, months: earned(userId), cap: CAP_MONTHS, rows };
}
const totals = () => one('SELECT COUNT(*) invited, COALESCE(SUM(rewarded_at IS NOT NULL),0) paid, COALESCE(SUM(months),0) months FROM referrals');
module.exports = { ensureCode, find, link, attach, reward, stats, totals, on, months, clean, CAP_MONTHS };
