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

// Envía un correo de texto a un usuario con el SMTP configurado en el panel de administración.
// Devuelve false si no hay SMTP o el usuario no existe (no lanza error).
async function sendEmail(userId, subject, buildText) {
  const [host, port, user, pass, from] = await Promise.all([
    settings.getSetting('smtp_host'), settings.getSetting('smtp_port'), settings.getSetting('smtp_user'),
    settings.getSetting('smtp_pass'), settings.getSetting('smtp_from'),
  ]);
  if (!host || !user || !pass) return false;
  const rows = await db.query('SELECT email, name FROM users WHERE id = ?', [userId]);
  if (!rows.length) return false;
  const transporter = nodemailer.createTransport({ host, port: Number(port) || 587, secure: Number(port) === 465, auth: { user, pass } });
  await transporter.sendMail({ from: from || user, to: rows[0].email, subject, text: await buildText(rows[0]) });
  return true;
}

// Resumen semanal: domingos entre 18:00 y 21:00, una sola vez por semana por usuario
// que lo activó. Si el correo no está configurado, no hace nada ni gasta consultas.
async function processWeeklyDigest() {
  const now = new Date();
  if (now.getDay() !== 0 || now.getHours() < 18 || now.getHours() >= 21) return;
  const host = await settings.getSetting('smtp_host');
  if (!host) return;
  const weekly = require('./weekly');
  const users = await db.query('SELECT user_id FROM user_prefs WHERE weekly_email = 1 AND (last_digest IS NULL OR last_digest < CURDATE()) LIMIT 100');
  for (const u of users) {
    try {
      const s = await weekly.load(db, u.user_id);
      await sendEmail(u.user_id, 'Tu semana en NEXORA', (row) => weekly.toText(row.name, s));
    } catch (err) {
      console.error('[notify] error resumen semanal', u.user_id, err.message);
    }
    await db.query('UPDATE user_prefs SET last_digest = CURDATE() WHERE user_id = ?', [u.user_id]);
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
    processDueDues().catch((err) => console.error('[notify] facturas error', err.message));
    processWeeklyDigest().catch((err) => console.error('[notify] resumen semanal error', err.message));
  }, 60 * 1000);
}

module.exports = { startScheduler, processDueReminders, processDueDues, processWeeklyDigest, sendEmail, configureWebPush };
