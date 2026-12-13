// Lógica de pagos compartida por las rutas, el aviso del proveedor (webhook) y el worker de recuperación.
// Principio: un pago solo se da por bueno si el proveedor lo confirma por su API, y activar el plan
// y marcar el pago como aprobado ocurre en UNA transacción (o ambas cosas, o ninguna).
const db = require('./db');
const settings = require('./settings');
const pay = require('./pay');
const mail = require('./mail');
const { activatePlan } = require('./plans');
const { fmtDate } = require('./util');

const baseUrl = () => (process.env.BASE_URL || '').replace(/\/$/, '');

async function approve(paymentId, ref) {
  const conn = await db.getConnection();
  let p; let until;
  try {
    await conn.beginTransaction();
    const [r] = await conn.query("UPDATE payments SET status='aprobado', paid_at=UTC_TIMESTAMP(), provider_ref=COALESCE(?,provider_ref) WHERE id=? AND status<>'aprobado'", [ref || null, paymentId]);
    if (!r.affectedRows) { await conn.rollback(); return false; }   // ya estaba aprobado: no se activa dos veces
    [[p]] = await conn.query('SELECT user_id, plan_id, amount, currency FROM payments WHERE id=?', [paymentId]);
    until = await activatePlan(p.user_id, p.plan_id, 30, conn);
    await conn.commit();
  } catch (e) { await conn.rollback().catch(() => {}); throw e; } finally { conn.release(); }
  receipt(p, until).catch(() => {});
  return true;
}

async function receipt(p, until) {
  const [[x]] = await db.query('SELECT u.email, u.name, pl.name plan FROM users u JOIN plans pl ON pl.id=? WHERE u.id=?', [p.plan_id, p.user_id]);
  if (!x) return;
  const S = settings.pub(await settings.all());
  const amt = p.currency === 'USD' ? 'US$' + Number(p.amount).toFixed(2) : '$' + Number(p.amount).toLocaleString('es-CO') + ' COP';
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  await mail.send(S, x.email, 'Recibimos tu pago', 'Pago recibido',
    `<p>Hola ${esc(String(x.name).split(' ')[0])}, recibimos tu pago de <b>${amt}</b>. Tu plan <b>${esc(x.plan)}</b> está activo hasta el <b>${fmtDate(until)}</b>.</p><p>No hay cobros automáticos: cuando venza, tú decides si renuevas.</p>`,
    ['Ir a mi cuenta', baseUrl() + '/cuenta'], { facts: [['Plan', x.plan], ['Valor pagado', amt], ['Activo hasta', fmtDate(until)]] });
}

// Firma del aviso de Mercado Pago (x-signature): HMAC-SHA256 de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" con la clave secreta de Webhooks.
// Devuelve true/false, o null si no hay clave configurada o el aviso no trae firma.
function mpSignature(secret, req) {
  const h = req.get('x-signature'); if (!secret || !h) return null;
  const parts = Object.fromEntries(h.split(',').map((x) => x.trim().split('=')).filter((x) => x.length === 2));
  const id = String(req.query['data.id'] || req.body?.data?.id || '').toLowerCase();
  const manifest = `id:${id};request-id:${req.get('x-request-id') || ''};ts:${parts.ts};`;
  const mine = require('crypto').createHmac('sha256', secret).update(manifest).digest('hex');
  const a = Buffer.from(mine); const b = Buffer.from(String(parts.v1 || ''));
  return a.length === b.length && require('crypto').timingSafeEqual(a, b);
}

// Mercado Pago: nunca se confía en lo que llega del navegador ni en el cuerpo del aviso; se consulta el pago
async function mpCheck(mpPaymentId) {
  const S = await settings.forPay(); if (!S.mp_access_token) return false;
  const d = await pay.mpPayment(S, mpPaymentId); if (!d) return false;
  const m = /^AUT-(\d+)$/.exec(String(d.external_reference || ''));
  if (!m) return false;   // pago de otro sitio que usa la misma cuenta de Mercado Pago: se ignora
  const [[p]] = await db.query("SELECT * FROM payments WHERE id=? AND provider='mercadopago'", [m[1]]);
  if (!p) return false;
  if (d.status === 'approved') {
    if (d.currency_id !== 'COP' || Number(d.transaction_amount) < Number(p.amount)) return false;
    return approve(p.id, String(mpPaymentId)).then(() => true);
  }
  if (['rejected', 'cancelled'].includes(d.status)) await db.query("UPDATE payments SET status='rechazado' WHERE id=? AND status='pendiente'", [p.id]);
  return false;
}

// PayPal: captura la orden aprobada (o reconoce una ya capturada) y activa el plan
async function ppFinish(S, p) {
  const order = p.provider_ref;
  let j = await pay.ppCapture(S, order);
  if (j.status !== 'COMPLETED') { const o = await pay.ppGetOrder(S, order); if (o && o.status === 'COMPLETED') j = o; }   // p. ej. ya capturada al recargar la página
  const cap = j.purchase_units?.[0]?.payments?.captures?.[0];
  if (j.status === 'COMPLETED' && cap && cap.status === 'COMPLETED' && cap.amount.currency_code === 'USD' && Number(cap.amount.value) >= Number(p.amount)) {
    await approve(p.id, order); return 'ok';
  }
  return 'pendiente';
}

// Recuperación automática: cubre avisos que se perdieron y compradores que cerraron la ventana a mitad del pago
let busy = false;
async function reconcile(log = console) {
  if (busy) return 0; busy = true; let n = 0;
  try {
    const S = await settings.forPay();
    const [pend] = await db.query("SELECT * FROM payments WHERE status='pendiente' AND created_at < (UTC_TIMESTAMP() - INTERVAL 2 MINUTE) AND created_at > (UTC_TIMESTAMP() - INTERVAL 3 DAY) ORDER BY id LIMIT 50");
    for (const p of pend) {
      try {
        if (p.provider === 'mercadopago' && S.mp_access_token) {
          const found = (await pay.mpSearch(S, 'AUT-' + p.id)).find((x) => x.status === 'approved');
          if (found && await mpCheck(found.id)) n++;
        } else if (p.provider === 'paypal' && p.provider_ref && S.paypal_client_id && S.paypal_secret) {
          const o = await pay.ppGetOrder(S, p.provider_ref);
          if (o && ['APPROVED', 'COMPLETED'].includes(o.status) && await ppFinish(S, p) === 'ok') n++;
        }
      } catch (e) { log.warn('pago pendiente', p.id, e.message); }
    }
    // Un checkout abandonado no se queda pendiente para siempre: pasados 3 días (lo que alcanza a revisar la recuperación) se marca vencido
    await db.query("UPDATE payments SET status='vencido' WHERE status='pendiente' AND created_at < (UTC_TIMESTAMP() - INTERVAL 3 DAY)");
    await renewalNotices(S, log);
  } catch (e) { log.warn('recuperación de pagos:', e.message); } finally { busy = false; }
  return n;
}

// Aviso único 3 días antes de vencer el plan (sin cobro automático, el usuario decide)
async function renewalNotices(S, log) {
  const [rows] = await db.query("SELECT u.id, u.name, u.email, u.plan_until, p.name plan FROM users u JOIN plans p ON p.id=u.plan_id WHERE u.plan_id<>'gratis' AND u.disabled=0 AND u.plan_until BETWEEN UTC_TIMESTAMP() AND (UTC_TIMESTAMP() + INTERVAL 3 DAY) AND (u.renew_notice_for IS NULL OR u.renew_notice_for<>u.plan_until) LIMIT 50");
  const pubS = settings.pub(S);
  for (const u of rows) {
    const ok = await mail.send(pubS, u.email, 'Tu plan vence pronto', 'Tu plan vence pronto',
      `<p>Hola ${String(u.name).split(' ')[0].replace(/[<>&"]/g, '')}, tu plan <b>${String(u.plan).replace(/[<>&"]/g, '')}</b> vence el <b>${fmtDate(u.plan_until)}</b>. Tus registros y certificados no se pierden; para seguir con copias de respaldo y límites del plan, renuévalo cuando quieras.</p>`,
      ['Ver planes', baseUrl() + '/planes']).catch(() => false);
    // Se marca aunque el correo no esté activado, para no reintentar cada 5 minutos
    await db.query('UPDATE users SET renew_notice_for=? WHERE id=?', [u.plan_until, u.id]);
    if (!ok) log.warn('aviso de vencimiento no enviado a', u.id);
  }
}

function start() {
  if (process.env.PAGOS_SYNC === 'off') return;
  setTimeout(() => reconcile(), 30e3); setInterval(() => reconcile(), 5 * 60e3).unref();
}
module.exports = { mpSignature, approve, mpCheck, ppFinish, reconcile, start };
