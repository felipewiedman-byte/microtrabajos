const webpush = require('web-push');
const nodemailer = require('nodemailer');
const db = require('./db');
const settings = require('./settings');
const brand = require('./brand');

let vapidReady = false, vapidKey = '';

// Aplica las llaves VAPID guardadas en Ajustes. Se llama antes de cada envío: los ajustes tienen caché de 15 s,
// así que una llave generada o cambiada desde el panel admin (otro proceso) se aplica sin reiniciar la app.
async function configureWebPush() {
  const [pub, priv] = await Promise.all([settings.getSetting('vapid_public_key'), settings.getSetting('vapid_private_key')]);
  if (pub && priv) {
    const key = pub + '|' + priv;
    if (key !== vapidKey) {
      webpush.setVapidDetails(process.env.VAPID_CONTACT || 'mailto:soporte@nexora.app', pub, priv);
      vapidKey = key;
    }
    vapidReady = true;
  } else {
    vapidReady = false; vapidKey = '';
  }
  return vapidReady;
}

// true: entregado (o el usuario no tiene dispositivos suscritos); false: push sin configurar; lanza si todos los envíos fallaron.
async function sendPush(userId, title) {
  if (!(await configureWebPush())) return false;
  const subs = await db.query('SELECT * FROM push_subscriptions WHERE user_id = ? LIMIT 20', [userId]);
  if (!subs.length) return true;
  const payload = JSON.stringify({ title: await brand.getName(), body: title });
  let delivered = 0, lastErr = null;
  for (const s of subs) {
    const subscription = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
    try {
      await webpush.sendNotification(subscription, payload);
      delivered++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await db.query('DELETE FROM push_subscriptions WHERE id = ?', [s.id]);
      else lastErr = err;
    }
  }
  if (!delivered && lastErr) throw lastErr;
  return true;
}

// Remitente con nombre de la marca: "NEXORA" <correo>. Si el remitente ya trae nombre, se respeta.
async function fromHeader(from, user) {
  const addr = (from || user || '').trim();
  if (/</.test(addr)) return addr;
  const name = brand.clean(await settings.getSetting('mail_from_name')) || (await brand.getName());
  return `"${name}" <${addr}>`;
}

// Envía un correo de texto a un usuario con el SMTP configurado en el panel de administración.
// Devuelve false si no hay SMTP o el usuario no existe (no lanza error).
// Un solo transporte SMTP reutilizado (pool de conexiones) mientras no cambie la configuración: antes se creaba uno por correo.
let mailer = null, mailerKey = '';
function getTransporter(host, port, user, pass) {
  const key = [host, port, user, pass].join('|');
  if (mailer && key === mailerKey) return mailer;
  if (mailer) { try { mailer.close(); } catch { /* ya cerrado */ } }
  mailerKey = key;
  mailer = nodemailer.createTransport({ host, port: Number(port) || 587, secure: Number(port) === 465, auth: { user, pass }, pool: true, maxConnections: 2 });
  return mailer;
}

async function sendEmail(userId, subject, buildText, opts = {}) {
  const [host, port, user, pass, from] = await Promise.all([
    settings.getSetting('smtp_host'), settings.getSetting('smtp_port'), settings.getSetting('smtp_user'),
    settings.getSetting('smtp_pass'), settings.getSetting('smtp_from'),
  ]);
  if (!host || !user || !pass) return false;
  const rows = await db.query('SELECT email, name FROM users WHERE id = ?', [userId]);
  if (!rows.length) return false;
  const transporter = getTransporter(host, port, user, pass);
  const bn = await brand.getName();
  const text = brand.apply(await buildText(rows[0]), bn);
  const all = await settings.getAllSettings();
  const html = require('./mailhtml').render({ brand: bn, text, logoUrl: all.logo_wide_url || all.logo_url, color: all.brand_color, siteUrl: all.site_url, cta: opts.cta === undefined ? { label: 'Abrir ' + bn, path: '/dashboard' } : opts.cta });
  await transporter.sendMail({ from: await fromHeader(from, user), to: rows[0].email, subject: brand.apply(subject, bn), text, html });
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

// Life Pro: aviso por correo unos 3 días antes de vencer (una sola vez por vencimiento; si renueva y vuelve a vencer, avisa otra vez).
async function processProExpiry() {
  if (!(await settings.getSetting('smtp_host'))) return;
  const users = await db.query("SELECT id, pro_until FROM users WHERE pro_until > NOW() AND pro_until <= DATE_ADD(NOW(), INTERVAL 3 DAY) AND (pro_notified IS NULL OR pro_notified <> pro_until) AND is_suspended = 0 LIMIT 100");
  const site = String(await settings.getSetting('site_url') || '').replace(/\/$/, '');
  for (const u of users) {
    try {
      const fecha = new Date(u.pro_until).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
      const ok = await sendEmail(u.id, 'Tu Life Pro vence pronto', (row) => `Hola ${row.name || ''},\n\nTu Life Pro vence el ${fecha}. Si renuevas antes, los días que te quedan se suman.\n\nRenovar: ${site ? site + '/pro' : 'entra a Life Pro desde el menú'}\n\nTus datos no se borran, aunque venza: solo vuelven los límites del plan gratis.\n\n— NEXORA`);
      if (ok) await db.query('UPDATE users SET pro_notified = pro_until WHERE id = ?', [u.id]);
    } catch (err) {
      console.error('[notify] error aviso Life Pro', u.id, err.message);
    }
  }
}

// Mismo envío que sendEmail (una sola ruta de código); los errores de envío sí se propagan para poder reintentar.
async function sendEmailReminder(userId, title) {
  return sendEmail(userId, `Recordatorio — ${title}`, (row) => `Hola ${row.name || ''},\n\nTienes esto programado: ${title}\n\n— NEXORA`);
}

// Revisa los recordatorios vencidos (remind_at <= ahora, sent = 0) y envía
// el aviso por el canal que les corresponde. Se llama cada minuto.
async function processDueReminders() {
  const due = await db.query('SELECT * FROM reminders WHERE sent = 0 AND remind_at <= NOW() ORDER BY remind_at, id LIMIT 200');
  for (const r of due) {
    let ok = true;
    try {
      if (r.channel === 'push' && (await sendPush(r.user_id, r.title)) === false) ok = false; // push sin configurar: se reintenta hasta 2 h
      if (r.channel === 'email') await sendEmailReminder(r.user_id, r.title);
    } catch (err) {
      ok = false;
      console.error('[notify] error enviando recordatorio', r.id, err.message);
    }
    // Si falló se reintenta en el siguiente minuto; pasadas 2 horas se descarta para no enviarlo ya fuera de tiempo.
    if (ok) await db.query('UPDATE reminders SET sent = 1 WHERE id = ?', [r.id]);
    else await db.query('UPDATE reminders SET sent = 1 WHERE id = ? AND remind_at < DATE_SUB(NOW(), INTERVAL 2 HOUR)', [r.id]);
  }
}

// Avisos de vencimientos: cuando llega el día "vence - N días", un solo aviso por
// fecha de vencimiento (reminded_for evita repetirlo cada minuto). Solo de 7:00 a 21:00.
async function processDueDues() {
  const hour = new Date().getHours();
  if (hour < 7 || hour >= 21) return;
  const rows = await db.query(
    `SELECT d.id, d.user_id, d.title, d.amount, d.due_date, d.notify_email, COALESCE(p.email_dues, 1) AS email_ok, DATEDIFF(d.due_date, CURDATE()) AS days
       FROM dues d LEFT JOIN user_prefs p ON p.user_id = d.user_id
      WHERE d.is_paid = 0 AND (d.reminded_for IS NULL OR d.reminded_for <> d.due_date)
        AND DATE_SUB(d.due_date, INTERVAL d.remind_days DAY) <= CURDATE()
      LIMIT 200`
  );
  for (const d of rows) {
    const when = d.days < 0 ? `venció hace ${-d.days} día(s)` : d.days === 0 ? 'vence hoy' : d.days === 1 ? 'vence mañana' : `vence en ${d.days} días`;
    const money = d.amount ? ` ($${Number(d.amount).toLocaleString('es-CO')})` : '';
    const msg = `${d.title}${money} ${when}`;
    try {
      await sendPush(d.user_id, msg);
      if (d.notify_email && Number(d.email_ok)) await sendEmailReminder(d.user_id, msg);
    } catch (err) {
      console.error('[notify] error aviso de vencimiento', d.id, err.message);
    }
    await db.query('UPDATE dues SET reminded_for = due_date WHERE id = ?', [d.id]);
  }
}

// Hogar compartido: (1) un solo correo por persona con lo nuevo que agregaron los demás
// (se espera 2 minutos para agrupar), y (2) aviso de facturas del hogar 3 días antes.
async function houseMembers(houseId) {
  return db.query('SELECT u.id, u.name, u.email, COALESCE(p.email_family, 1) AS ok FROM household_members m JOIN users u ON u.id = m.user_id LEFT JOIN user_prefs p ON p.user_id = u.id WHERE m.household_id = ?', [houseId]);
}
const KIND = { tarea: 'Tarea', compra: 'Compra', factura: 'Factura', gasto: 'Gasto' };
async function processFamily() {
  const host = await settings.getSetting('smtp_host');
  if (!host) return;
  const fresh = await db.query("SELECT i.id, i.household_id, i.kind, i.title, i.amount, i.created_by, h.name AS house FROM household_items i JOIN households h ON h.id = i.household_id WHERE i.notified = 0 AND i.created_at <= DATE_SUB(NOW(), INTERVAL 2 MINUTE) ORDER BY i.id LIMIT 200");
  const byHouse = new Map();
  fresh.forEach((i) => { if (!byHouse.has(i.household_id)) byHouse.set(i.household_id, []); byHouse.get(i.household_id).push(i); });
  for (const [houseId, items] of byHouse) {
    try {
      const members = await houseMembers(houseId);
      const nameOf = (id) => ((members.find((m) => m.id === id) || {}).name || 'Alguien').split(' ')[0];
      for (const m of members) {
        const mine = items.filter((i) => i.created_by !== m.id);
        if (!mine.length || !Number(m.ok)) continue;
        const lines = mine.map((i) => `• ${nameOf(i.created_by)} agregó ${KIND[i.kind] || 'algo'}: ${i.title}${i.amount ? ' ($' + Number(i.amount).toLocaleString('es-CO') + ')' : ''}`);
        await sendEmail(m.id, `Novedades en ${items[0].house}`, (row) => `Hola ${row.name || ''},\n\nLo nuevo en tu hogar “${items[0].house}”:\n\n${lines.join('\n')}\n\nRevísalo en NEXORA, menú «Familia». Puedes cambiar estos avisos en el menú «Avisos».\n\n— NEXORA`);
      }
    } catch (err) { console.error('[notify] error aviso de hogar', houseId, err.message); }
    await db.query(`UPDATE household_items SET notified = 1 WHERE id IN (${items.map(() => '?').join(',')})`, items.map((i) => i.id));
  }
  const hour = new Date().getHours();
  if (hour < 7 || hour >= 21) return;
  const dues = await db.query("SELECT id, household_id, title, amount, due_date, DATEDIFF(due_date, CURDATE()) AS days FROM household_items WHERE kind = 'factura' AND is_done = 0 AND due_date IS NOT NULL AND (reminded_for IS NULL OR reminded_for <> due_date) AND DATE_SUB(due_date, INTERVAL 3 DAY) <= CURDATE() LIMIT 100");
  for (const d of dues) {
    try {
      const when = d.days < 0 ? `venció hace ${-d.days} día(s)` : d.days === 0 ? 'vence hoy' : d.days === 1 ? 'vence mañana' : `vence en ${d.days} días`;
      for (const m of await houseMembers(d.household_id)) {
        if (!Number(m.ok)) continue;
        await sendEmail(m.id, `Factura del hogar: ${d.title}`, (row) => `Hola ${row.name || ''},\n\nLa factura del hogar “${d.title}”${d.amount ? ' ($' + Number(d.amount).toLocaleString('es-CO') + ')' : ''} ${when}.\n\nRevísala en NEXORA, menú «Familia».\n\n— NEXORA`);
      }
    } catch (err) { console.error('[notify] error factura del hogar', d.id, err.message); }
    await db.query('UPDATE household_items SET reminded_for = due_date WHERE id = ?', [d.id]);
  }
}

// Presupuestos: un correo al llegar al 80 % y otro al pasar el 100 %, una vez por categoría y mes.
// Cada 10 minutos y de 7:00 a 21:00; budget_alerts evita repetir (INSERT con clave única).
// Recorre una consulta por lotes con clave (id > ?) en vez de un LIMIT fijo que dejaba sin procesar lo que pasaba del tope.
async function inBatches(fetch, size = 500, maxBatches = 20) {
  const all = [];
  let after = 0;
  for (let i = 0; i < maxBatches; i++) {
    const rows = await fetch(after, size);
    all.push(...rows);
    if (rows.length < size) break;
    after = Number(rows[rows.length - 1].id);
  }
  return all;
}

async function processBudgetAlerts() {
  const host = await settings.getSetting('smtp_host');
  if (!host) return;
  const hour = new Date().getHours();
  if (hour < 7 || hour >= 21) return;
  const budget = require('./budget');
  const { localToday } = require('./dues');
  const today = localToday();
  const month = today.slice(0, 7);
  const rows = await inBatches((after, size) => db.query(
    `SELECT b.id, b.user_id, b.category, b.monthly_limit, COALESCE(SUM(t.amount), 0) AS spent, COALESCE(p.email_budget, 1) AS ok
       FROM budgets b
       LEFT JOIN transactions t ON t.user_id = b.user_id AND t.category = b.category AND t.type = 'gasto' AND t.tx_date >= ? AND t.tx_date < DATE_ADD(?, INTERVAL 1 MONTH)
       LEFT JOIN user_prefs p ON p.user_id = b.user_id
      WHERE b.id > ?
      GROUP BY b.id, p.email_budget
     HAVING spent >= 0.8 * b.monthly_limit AND b.monthly_limit > 0
      ORDER BY b.id LIMIT ${size}`, [month + '-01', month + '-01', after]));
  for (const r of rows) {
    const level = budget.levelFor(r.spent, r.monthly_limit);
    if (!level) continue;
    let fresh = 0;
    for (const lv of level === 100 ? [80, 100] : [80]) {
      const res = await db.query('INSERT IGNORE INTO budget_alerts (user_id, category, month, level) VALUES (?, ?, ?, ?)', [r.user_id, r.category, month, lv]);
      if (res.affectedRows === 1) fresh = lv;
    }
    if (!fresh || !Number(r.ok)) continue;
    try {
      const msg = budget.message(r.category, r.spent, r.monthly_limit, fresh, today);
      await sendEmail(r.user_id, msg.subject, (row) => `Hola ${row.name || ''},\n\n${msg.text}\n\nVer tus finanzas: menú «Finanzas». Puedes apagar estos avisos en el menú «Avisos».\n\n— NEXORA`);
    } catch (err) { console.error('[notify] error alerta de presupuesto', r.user_id, err.message); }
  }
}

// Metas de ahorro: correo al llegar al 50 %, otro al cumplirla y, si vas atrasado, uno por mes.
async function processSavingsAlerts() {
  const host = await settings.getSetting('smtp_host');
  if (!host) return;
  const hour = new Date().getHours();
  if (hour < 7 || hour >= 21) return;
  const savings = require('./savings');
  const { localToday } = require('./dues');
  const today = localToday(), month = today.slice(0, 7);
  const rows = await inBatches((after, size) => db.query(
    `SELECT g.id, g.user_id, g.title, g.target, g.deadline, DATE(g.created_at) AS created, g.last_milestone, g.behind_month, COALESCE(p.email_savings, 1) AS ok, COALESCE(SUM(d.amount), 0) AS saved
       FROM savings_goals g LEFT JOIN savings_deposits d ON d.goal_id = g.id LEFT JOIN user_prefs p ON p.user_id = g.user_id
      WHERE g.id > ? GROUP BY g.id, p.email_savings ORDER BY g.id LIMIT ${size}`, [after]));
  for (const g of rows) {
    const pr = savings.progress({ target: g.target, deadline: g.deadline, created: g.created }, g.saved, today);
    let milestone = pr.status === 'done' ? 100 : pr.pct >= 50 ? 50 : 0;
    const bn = Number(g.last_milestone) || 0;
    let subject = null, text = null, set = null;
    if (milestone > bn) {
      set = { last_milestone: milestone };
      if (Number(g.ok)) {
        subject = milestone === 100 ? `¡Cumpliste tu meta “${g.title}”!` : `Vas por la mitad de tu meta “${g.title}”`;
        text = milestone === 100 ? `Tu meta “${g.title}”: llegaste a ${savings.money(g.target)}. ¡Felicitaciones, lo lograste!` : `Tu meta “${g.title}”: ya llevas ${savings.money(pr.saved)} de ${savings.money(g.target)} (${pr.pct} %). ${pr.text}`;
      }
    } else if (pr.status === 'behind' && g.behind_month !== month) {
      set = { behind_month: month };
      if (Number(g.ok)) { subject = `Tu meta “${g.title}” va atrasada`; text = `Tu meta “${g.title}”: llevas ${savings.money(pr.saved)} de ${savings.money(g.target)} (${pr.pct} %). ${pr.text}`; }
    } else if (milestone < bn) {
      set = { last_milestone: milestone }; // retiraste y bajaste del hito: permite avisar de nuevo al volver a subir
    }
    if (!set) continue;
    const col = Object.keys(set)[0];
    await db.query(`UPDATE savings_goals SET ${col} = ? WHERE id = ?`, [set[col], g.id]);
    if (!subject) continue;
    try {
      await sendEmail(g.user_id, subject, (row) => `Hola ${row.name || ''},\n\n${text}\n\nVer tus metas: menú «Ahorro». Puedes apagar estos avisos en el menú «Avisos».\n\n— NEXORA`);
    } catch (err) { console.error('[notify] error aviso de meta', g.id, err.message); }
  }
}

// Cuotas de deudas: un correo por mes, desde 3 días antes del día de pago, si aún no hay pago registrado este mes.
async function processDebtDues() {
  const host = await settings.getSetting('smtp_host');
  if (!host) return;
  const hour = new Date().getHours();
  if (hour < 7 || hour >= 21) return;
  const { localToday } = require('./dues');
  const debts = require('./debts');
  const today = localToday(), month = today.slice(0, 7);
  const [y, m, d] = today.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // Solo las deudas cuyo aviso ya toca (pay_day - 3 <= hoy, con el último día del mes como tope) salen de SQL; antes se traían todas.
  const rows = await inBatches((after, size) => db.query(
    `SELECT t.id, t.user_id, t.title, t.installment, t.pay_day, COALESCE(p.email_dues, 1) AS ok,
            (SELECT COUNT(*) FROM debt_payments x WHERE x.debt_id = t.id AND x.pay_date >= ? AND x.pay_date < DATE_ADD(?, INTERVAL 1 MONTH)) AS paid_now
       FROM debts t LEFT JOIN user_prefs p ON p.user_id = t.user_id
      WHERE t.balance > 0 AND t.pay_day IS NOT NULL AND (t.reminded_month IS NULL OR t.reminded_month <> ?)
        AND LEAST(t.pay_day, ?) - 3 <= ? AND t.id > ? ORDER BY t.id LIMIT ${size}`, [month + '-01', month + '-01', month, last, d, after]));
  for (const r of rows) {
    const dueDay = Math.min(Number(r.pay_day), last);
    if (d < dueDay - 3) continue;
    await db.query('UPDATE debts SET reminded_month = ? WHERE id = ?', [month, r.id]);
    if (Number(r.paid_now) || !Number(r.ok)) continue;
    const left = dueDay - d;
    const when = left < 0 ? `venció hace ${-left} día(s)` : left === 0 ? 'vence hoy' : left === 1 ? 'vence mañana' : `vence en ${left} días`;
    try {
      await sendEmail(r.user_id, `Cuota por pagar: ${r.title}`, (row) => `Hola ${row.name || ''},\n\nLa cuota de “${r.title}”${r.installment ? ' (' + debts.money(r.installment) + ')' : ''} ${when} (día ${dueDay}).\n\nCuando pagues, regístralo en NEXORA, menú «Deudas», para que baje tu saldo. Puedes apagar estos avisos en el menú «Avisos».\n\n— NEXORA`);
    } catch (err) { console.error('[notify] error aviso de cuota', r.id, err.message); }
  }
}

// Plan guiado: un correo por la mañana (7 a 10 h) con lo que toca hoy en cada plan activo.
async function processPlanDigest() {
  if ((await settings.getSetting('nudge_on')) === '0') return;
  const hour = new Date().getHours();
  if (hour < 7 || hour >= 10) return;
  const data = require('./nudge-data');
  const { localToday } = require('./dues');
  const today = localToday();
  const bn = await brand.getName();
  const hasMail = !!(await settings.getSetting('smtp_host'));
  // Quien tiene un plan activo, un dispositivo con avisos o algo propio (hábitos, metas, pendientes, cursos).
  const rows = await db.query(
    `SELECT u.id AS user_id, u.name FROM users u LEFT JOIN user_prefs p ON p.user_id = u.id
      WHERE COALESCE(p.email_plans, 1) = 1 AND (p.last_plan_mail IS NULL OR p.last_plan_mail < ?)
        AND (EXISTS (SELECT 1 FROM user_plans x WHERE x.user_id = u.id AND x.status = 'activo')
          OR EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = u.id)
          OR EXISTS (SELECT 1 FROM savings_goals g WHERE g.user_id = u.id)
          OR EXISTS (SELECT 1 FROM important_dates d WHERE d.user_id = u.id)
          OR EXISTS (SELECT 1 FROM tasks t WHERE t.user_id = u.id AND t.is_done = 0)
          OR EXISTS (SELECT 1 FROM courses c WHERE c.user_id = u.id AND c.status = 'activo')
          OR EXISTS (SELECT 1 FROM module_items m WHERE m.user_id = u.id AND m.module IN ('habitos','fitness') AND m.item_date >= DATE_SUB(?, INTERVAL 14 DAY)))
      LIMIT 300`, [today, today]);
  for (const r of rows) {
    try {
      await db.query('INSERT INTO user_prefs (user_id, last_plan_mail) VALUES (?, ?) ON DUPLICATE KEY UPDATE last_plan_mail = VALUES(last_plan_mail)', [r.user_id, today]);
      const n = await data.compose(r.user_id, today, r.name || '', bn);
      if (!n) continue;
      await sendPush(r.user_id, n.push).catch((e) => console.error('[notify] push asistente', r.user_id, e.message));
      if (hasMail) await sendEmail(r.user_id, n.subject, () => n.text);
    } catch (err) { console.error('[notify] error asistente diario', r.user_id, err.message); }
  }
}

// Sugerencias para ti: una vez por semana (miércoles 10:00-12:00), por correo y notificación, con el plan que mejor
// encaja con lo que el usuario registra. Solo si tiene algo que sugerir; cada usuario se marca aunque no haya nada.
// Envía la sugerencia semanal a un usuario (correo y, si tiene dispositivo, push). Devuelve { recs, mail, push }.
async function sendCoachTo(userId, site, today, { mark = true } = {}) {
  const r = { id: userId };
  const coachData = require('./coach-data');
  const out = { recs: 0, mail: false, push: false };
  if (mark) await db.query('INSERT INTO user_prefs (user_id, last_coach_mail) VALUES (?, ?) ON DUPLICATE KEY UPDATE last_coach_mail = VALUES(last_coach_mail)', [r.id, today]);
  const recs = await coachData.recommendFor(r.id, today);
  out.recs = recs.length;
  if (!recs.length) return out;
  const keys = recs.map((x) => x.key);
  const sent = await sendEmail(r.id, 'Tu siguiente mejor paso en NEXORA', (row) => {
        const list = recs.map((x) => `• ${x.title}${x.free ? ' (gratis)' : ''}\n  ${x.reason}${site ? `\n  Verlo: ${site}/coach/ir/${x.key}` : ''}`).join('\n\n');
        const off = site ? `\n\nNo recibir más sugerencias: ${site}/coach/baja?u=${r.id}&t=${coachData.unsubToken(r.id)}` : ' Puedes apagarlas en el menú «Avisos».';
        return `Hola ${row.name || ''},\n\nEstas son las ideas de esta semana según lo que registras:\n\n${list}\n\n${site ? '' : 'Abre NEXORA → Tienda para activarlo. '}Son sugerencias de organización personal, no asesoría financiera ni médica.${off}\n\n— NEXORA`;
      });
  out.mail = !!sent;
  if (sent && mark) await coachData.log(r.id, keys, 'correo', today); // la prueba no cuenta como envío real
  const hasDevice = (await db.query('SELECT 1 FROM push_subscriptions WHERE user_id = ? LIMIT 1', [r.id])).length > 0;
  if (hasDevice && (await sendPush(r.id, `Tu siguiente mejor paso: ${recs[0].title}`).catch(() => false))) { out.push = true; if (mark) await coachData.log(r.id, [keys[0]], 'push', today); }
  return out;
}


async function processCoachDigest(now = new Date(), onlyUser = null) {
  if (now.getDay() !== 3 || now.getHours() < 10 || now.getHours() >= 12) return;
  const { localToday } = require('./dues');
  const D = require('./dates');
  const coachData = require('./coach-data');
  const today = localToday();
  const site = String(await settings.getSetting('site_url') || '').replace(/\/+$/, '');
  const rows = await db.query(
    `SELECT u.id FROM users u LEFT JOIN user_prefs p ON p.user_id = u.id
      WHERE u.is_suspended = 0 AND COALESCE(p.email_coach, 1) = 1 AND (p.last_coach_mail IS NULL OR p.last_coach_mail < ?)${onlyUser ? ' AND u.id = ?' : ''} LIMIT 200`, onlyUser ? [D.addDays(today, -6), onlyUser] : [D.addDays(today, -6)]);
  for (const r of rows) {
    try {
      await sendCoachTo(r.id, site, today);
    } catch (err) { console.error('[notify] error sugerencias', r.id, err.message); }
  }
}

// Cada trabajo corre de a uno: si el anterior sigue en curso cuando llega el siguiente minuto
// (SMTP lento, muchos usuarios) se omite el turno en vez de solaparse y duplicar correos/avisos.
const running = new Set();
function runJob(name, fn) {
  if (running.has(name)) return;
  running.add(name);
  Promise.resolve().then(fn)
    .catch((err) => console.error(`[notify] ${name} error`, err.message))
    .finally(() => running.delete(name));
}

function startScheduler() {
  configureWebPush().catch(() => {});
  let tick = 0;
  setInterval(() => {
    const n = tick++;
    // Recordatorios: cada minuto (dependen de la hora exacta). Lo demás cambia por día o ya espera minutos: menos consultas en reposo.
    runJob('recordatorios', processDueReminders);
    runJob('aviso de planes', () => require('./plans-extra').processPlanReminders(sendPush, sendEmail));
    if (n % 2 === 0) runJob('hogar', processFamily);
    if (n % 3 === 0) runJob('pagos pendientes', () => require('./reconcile').run());
    if (n % 10 === 0) {
      runJob('presupuestos', processBudgetAlerts);
      runJob('metas', processSavingsAlerts);
      runJob('cuotas', processDebtDues);
      runJob('planes', processPlanDigest);
      runJob('vencimiento Pro', processProExpiry);
      runJob('facturas', processDueDues);
      runJob('resumen semanal', processWeeklyDigest);
      runJob('sugerencias', processCoachDigest);
      runJob('fijos', () => require('./recurring').processRecurring(db, require('./dues').localToday()));
    }
  }, 60 * 1000);
}

module.exports = { processProExpiry, fromHeader, startScheduler, processDueReminders, processDueDues, processWeeklyDigest, processFamily, processBudgetAlerts, processSavingsAlerts, processDebtDues, processPlanDigest, processCoachDigest, sendCoachTo, sendEmail, configureWebPush };
