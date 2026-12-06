const webpush = require('web-push');
const nodemailer = require('nodemailer');
const db = require('./db');
const settings = require('./settings');

let vapidReady = false;

async function configureWebPush() {
  const pub = await settings.getSetting('vapid_public_key');
  const priv = await settings.getSetting('vapid_private_key');
  if (pub && priv) {
    webpush.setVapidDetails('mailto:soporte@nexora.app', pub, priv);
    vapidReady = true;
  } else {
    vapidReady = false;
  }
  return vapidReady;
}

async function sendPush(userId, title) {
  if (!vapidReady) return;
  const subs = await db.query('SELECT * FROM push_subscriptions WHERE user_id = ?', [userId]);
  for (const s of subs) {
    const subscription = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
    try {
      await webpush.sendNotification(subscription, JSON.stringify({ title: 'NEXORA', body: title }));
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) {
        await db.query('DELETE FROM push_subscriptions WHERE id = ?', [s.id]);
      }
    }
  }
}

async function sendEmailReminder(userId, title) {
  const [host, port, user, pass, from] = await Promise.all([
    settings.getSetting('smtp_host'),
    settings.getSetting('smtp_port'),
    settings.getSetting('smtp_user'),
    settings.getSetting('smtp_pass'),
    settings.getSetting('smtp_from'),
  ]);
  if (!host || !user || !pass) return;

  const rows = await db.query('SELECT email, name FROM users WHERE id = ?', [userId]);
  if (!rows.length) return;

  const transporter = nodemailer.createTransport({
    host,
    port: Number(port) || 587,
    secure: Number(port) === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: from || user,
    to: rows[0].email,
    subject: `Recordatorio — ${title}`,
    text: `Hola ${rows[0].name || ''},\n\nTienes esto programado: ${title}\n\n— NEXORA`,
  });
}

// Revisa los recordatorios vencidos (remind_at <= ahora, sent = 0) y envía
// el aviso por el canal que les corresponde. Se llama cada minuto.
async function processDueReminders() {
  const due = await db.query('SELECT * FROM reminders WHERE sent = 0 AND remind_at <= NOW() LIMIT 200');
  for (const r of due) {
    try {
      if (r.channel === 'push') await sendPush(r.user_id, r.title);
      if (r.channel === 'email') await sendEmailReminder(r.user_id, r.title);
    } catch (err) {
      console.error('[notify] error enviando recordatorio', r.id, err.message);
    }
    await db.query('UPDATE reminders SET sent = 1 WHERE id = ?', [r.id]);
  }
}

// Avisos de vencimientos: cuando llega el día "vence - N días", un solo aviso por
// fecha de vencimiento (reminded_for evita repetirlo cada minuto). Solo de 7:00 a 21:00.
async function processDueDues() {
  const hour = new Date().getHours();
  if (hour < 7 || hour >= 21) return;
  const rows = await db.query(
    `SELECT id, user_id, title, amount, due_date, notify_email, DATEDIFF(due_date, CURDATE()) AS days
       FROM dues
      WHERE is_paid = 0 AND (reminded_for IS NULL OR reminded_for <> due_date)
        AND DATE_SUB(due_date, INTERVAL remind_days DAY) <= CURDATE()
      LIMIT 200`
  );
  for (const d of rows) {
    const when = d.days < 0 ? `venció hace ${-d.days} día(s)` : d.days === 0 ? 'vence hoy' : d.days === 1 ? 'vence mañana' : `vence en ${d.days} días`;
    const money = d.amount ? ` ($${Number(d.amount).toLocaleString('es-CO')})` : '';
    const msg = `${d.title}${money} ${when}`;
    try {
      await sendPush(d.user_id, msg);
      if (d.notify_email) await sendEmailReminder(d.user_id, msg);
    } catch (err) {
      console.error('[notify] error aviso de vencimiento', d.id, err.message);
    }
    await db.query('UPDATE dues SET reminded_for = due_date WHERE id = ?', [d.id]);
  }
}

function startScheduler() {
  configureWebPush().catch(() => {});
  setInterval(() => {
    processDueReminders().catch((err) => console.error('[notify] scheduler error', err.message));
    processDueDues().catch((err) => console.error('[notify] vencimientos error', err.message));
  }, 60 * 1000);
}

module.exports = { startScheduler, processDueReminders, processDueDues, configureWebPush };
