'use strict';
// Borrado completo de una cuenta: datos en la BD, hogar compartido, sesiones y archivos subidos.
// Antes `DELETE FROM users` dejaba en disco uploads/documents/<id> y uploads/profile/<id> (datos personales sin dueño).
const fs = require('fs/promises');
const path = require('path');
const db = require('./db');
const { MysqlSessionStore } = require('./session-store');

const UPLOADS = path.join(__dirname, '..', 'uploads');
const USER_DIRS = ['documents', 'profile'];

// Quita al usuario de su hogar: si era el único miembro se borra el hogar (items e invitaciones caen por FK),
// si era el dueño, el hogar pasa al miembro más antiguo.
async function leaveHousehold(q, userId) {
  const [m] = await q('SELECT household_id FROM household_members WHERE user_id = ?', [userId]);
  if (!m) return;
  const rest = await q('SELECT user_id FROM household_members WHERE household_id = ? AND user_id <> ? ORDER BY joined_at, user_id', [m.household_id, userId]);
  if (!rest.length) await q('DELETE FROM households WHERE id = ?', [m.household_id]);
  else await q('UPDATE households SET owner_id = ? WHERE id = ? AND owner_id = ?', [rest[0].user_id, m.household_id, userId]);
}

async function deleteUserAccount(userId) {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return false;
  const done = await db.transaction(async (q) => {
    const [u] = await q('SELECT id FROM users WHERE id = ? FOR UPDATE', [id]);
    if (!u) return false;
    await leaveHousehold(q, id);
    await q('DELETE FROM users WHERE id = ?', [id]);
    return true;
  });
  if (!done) return false;
  try { await MysqlSessionStore.destroyForUser(id); } catch { /* las sesiones expiran solas */ }
  // Archivos: fuera de la transacción (no se pueden revertir). Un fallo aquí no deshace el borrado de la cuenta.
  await Promise.all(USER_DIRS.map((d) => fs.rm(path.join(UPLOADS, d, String(id)), { recursive: true, force: true }).catch((e) => console.error('[cuenta] no se pudo borrar', d, id, e.message))));
  return true;
}

module.exports = { deleteUserAccount, leaveHousehold };
