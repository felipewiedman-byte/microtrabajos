// Bot de Telegram para registrar gastos, ingresos y tareas escribiendo un mensaje corto.
// Usa "long polling" (getUpdates): no necesita dominio ni HTTPS público.
// Solo responde a chats privados que el usuario vinculó con un código de un solo uso.
const db = require('./db');
const settings = require('./settings');
const quick = require('./quick');
const brand = require('./brand');
const { localToday } = require('./dues');

const API = () => process.env.TELEGRAM_API_BASE || 'https://api.telegram.org';
const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
const HELP = [
  'Escríbeme y lo anoto en NEXORA:',
  '• almuerzo 18000  → gasto',
  '• ingreso 500000 salario  → ingreso',
  '• tarea llamar al banco mañana  → tarea',
  '• hoy  → tu resumen del día',
  '• facturas  → lo que vence pronto',
  '• desvincular  → desconectar este chat',
].join('\n');

async function call(token, method, body, signal) {
  const res = await fetch(`${API()}/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(`${method}: ${data.description || res.status}`);
  return data.result;
}

async function userFor(chatId) {
  const r = await db.query('SELECT user_id FROM telegram_links WHERE chat_id = ?', [chatId]);
  return r.length ? r[0].user_id : null;
}

// Código de vinculación: 8 caracteres sin ambiguos, válido 15 minutos, un solo uso.
async function createLinkCode(userId) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = require('crypto').randomBytes(8);
  const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  await db.query(
    `INSERT INTO telegram_links (user_id, link_code, code_expires) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE))
     ON DUPLICATE KEY UPDATE link_code = VALUES(link_code), code_expires = VALUES(code_expires)`, [userId, code]);
  return code;
}

async function redeemCode(code, chatId) {
  const rows = await db.query('SELECT user_id FROM telegram_links WHERE link_code = ? AND code_expires > NOW()', [code]);
  if (!rows.length) return null;
  const userId = rows[0].user_id;
  await db.query('DELETE FROM telegram_links WHERE chat_id = ? AND user_id <> ?', [chatId, userId]);
  await db.query('UPDATE telegram_links SET chat_id = ?, link_code = NULL, code_expires = NULL WHERE user_id = ?', [chatId, userId]);
  return userId;
}

async function handleText(chatId, text) {
  const p = quick.parseMessage(text, localToday());
  if (p.kind === 'vincular') {
    const uid = await redeemCode(p.code, chatId);
    if (!uid) return 'Ese código no es válido o ya venció. Genera uno nuevo en NEXORA → Telegram.';
    const u = await db.query('SELECT name FROM users WHERE id = ?', [uid]);
    return `¡Listo${u[0] && u[0].name ? ', ' + u[0].name.split(' ')[0] : ''}! Este chat quedó conectado a tu NEXORA.\n\n${HELP}`;
  }
  const userId = await userFor(chatId);
  if (!userId) return 'Aún no te conozco. Entra a NEXORA → Telegram, genera tu código y envíamelo aquí: /vincular TUCODIGO';
  if (p.kind === 'ayuda') return HELP;
  if (p.kind === 'desvincular') { await db.query('DELETE FROM telegram_links WHERE chat_id = ?', [chatId]); return 'Chat desconectado. Puedes volver a vincularlo cuando quieras.'; }
  if (p.kind === 'movimiento') {
    await db.query('INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, p.type, p.amount, p.category, p.description, localToday()]);
    return `${p.type === 'gasto' ? '💸 Gasto' : '💰 Ingreso'} anotado: ${money(p.amount)} · ${p.category}${p.description ? ' (' + p.description + ')' : ''}`;
  }
  if (p.kind === 'tarea') {
    await db.query('INSERT INTO tasks (user_id, title, due_date, priority) VALUES (?, ?, ?, ?)', [userId, p.title, p.due, 'media']);
    return `✅ Tarea anotada: ${p.title}${p.due ? ' (para ' + (p.due === localToday() ? 'hoy' : 'mañana') + ')' : ''}`;
  }
  if (p.kind === 'hoy') {
    const today = localToday();
    const [t, g, d] = await Promise.all([
      db.query('SELECT title FROM tasks WHERE user_id = ? AND is_done = 0 AND due_date <= ? ORDER BY due_date LIMIT 5', [userId, today]),
      db.query("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE user_id = ? AND type = 'gasto' AND tx_date = ?", [userId, today]),
      db.query('SELECT COUNT(*) AS n FROM dues WHERE user_id = ? AND is_paid = 0 AND due_date <= DATE_ADD(?, INTERVAL 7 DAY)', [userId, today]),
    ]);
    const lines = ['📅 Tu día:', t.length ? t.map((x) => '• ' + x.title).join('\n') : 'Sin tareas pendientes para hoy.', `Gastado hoy: ${money(g[0].s)}`];
    if (Number(d[0].n)) lines.push(`🧾 Facturas en 7 días o vencidas: ${d[0].n}`);
    return lines.join('\n');
  }
  if (p.kind === 'facturas') {
    const rows = await db.query('SELECT title, amount, due_date FROM dues WHERE user_id = ? AND is_paid = 0 ORDER BY due_date LIMIT 6', [userId]);
    if (!rows.length) return 'No tienes facturas pendientes registradas.';
    return '🧾 Próximas facturas:\n' + rows.map((r) => `• ${r.title}${r.amount ? ' ' + money(r.amount) : ''} — ${String(r.due_date).slice(0, 10)}`).join('\n');
  }
  return p.hint === 'tarea' ? 'Dime qué tarea anoto, por ejemplo: tarea llamar al banco mañana' : 'No te entendí. Prueba con "almuerzo 18000" o escribe /ayuda.';
}

const hits = new Map(); // límite simple por chat: 30 mensajes por minuto
function allowed(chatId) {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 60000) hits.delete(k); // sin esto el mapa crecía sin límite
  const arr = (hits.get(chatId) || []).filter((t) => now - t < 60000);
  if (arr.length >= 30) { hits.set(chatId, arr); return false; }
  arr.push(now); hits.set(chatId, arr); return true;
}

async function processUpdate(token, u) {
  const m = u.message;
  if (!m || !m.chat || m.chat.type !== 'private' || typeof m.text !== 'string') return;
  if (!allowed(m.chat.id)) return;
  let reply;
  try { reply = await handleText(m.chat.id, m.text); }
  catch (err) { console.error('[telegram] error', err.message); reply = 'Tuve un problema anotando eso. Inténtalo de nuevo en un momento.'; }
  await call(token, 'sendMessage', { chat_id: m.chat.id, text: brand.apply(reply, await brand.getName()) }).catch((e) => console.error('[telegram] envío', e.message));
}

let running = false;
async function loop() {
  let offset = Number(await settings.getSetting('telegram_offset')) || 0;
  while (running) {
    const token = (await settings.getSetting('telegram_bot_token')) || '';
    if (!token) { await new Promise((r) => setTimeout(r, 60000)); continue; }
    try {
      const ups = await call(token, 'getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
      for (const u of ups) { await processUpdate(token, u); offset = u.update_id + 1; }
      if (ups.length) await settings.setSetting('telegram_offset', String(offset));
    } catch (err) {
      console.error('[telegram]', err.message);
      await new Promise((r) => setTimeout(r, 15000));
    }
  }
}
function start() { if (running) return; running = true; loop().catch((e) => console.error('[telegram] loop', e.message)); }
function stop() { running = false; }

module.exports = { start, stop, createLinkCode, handleText, processUpdate, redeemCode };
