// Coincidencias de audio entre usuarios. Principio: no se bloquea ni se revela a nadie. El titular anterior recibe un aviso neutral y decide
// si permite que el otro usuario lo contacte; solo entonces se comparte su nombre y correo con quien registró después.
const db = require('./db');
const settings = require('./settings');
const mail = require('./mail');
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const base = () => (process.env.BASE_URL || '').replace(/\/$/, '');
const label = (s) => (Number(s) >= 0.9 ? 'Muy alta' : Number(s) >= 0.82 ? 'Alta' : 'Probable');

// Aviso por correo a cada titular anterior (uno por titular, aunque haya varias coincidencias en la misma pasada)
async function notify(made) {
  const S = settings.pub(await settings.all()); const seen = new Set();
  for (const m of made) {
    if (seen.has(m.otherUser)) continue; seen.add(m.otherUser);
    const [[u]] = await db.query('SELECT email, name FROM users WHERE id=? AND disabled=0', [m.otherUser]); if (!u) continue;
    await mail.send(S, u.email, 'Se registró una obra muy parecida a una tuya', 'Posible coincidencia',
      `<p>Hola ${esc(String(u.name).split(' ')[0])}, detectamos que alguien registró una obra de audio <b>muy parecida a una que tienes registrada</b>. Tu registro es anterior y conserva su fecha.</p><p>No compartimos datos de nadie sin permiso. Si quieres, puedes permitir que esa persona te contacte para aclararlo entre ustedes.</p>`,
      ['Ver coincidencias', base() + '/coincidencias']).catch(() => false);
  }
}
// Coincidencias que ve el titular anterior (sin datos del otro usuario)
async function forOwner(uid) {
  const [rows] = await db.query(`SELECT m.id, m.similarity, m.seconds, m.owner_status, m.declared, m.declared_note, m.created_at, w.title mine, r.registered_at other_date, r.code other_code
    FROM audio_matches m LEFT JOIN works w ON w.id=m.other_work_id LEFT JOIN audio_fp f ON f.id=m.fp_id LEFT JOIN registrations r ON r.id=f.registration_id
    WHERE m.other_user_id=? ORDER BY m.id DESC LIMIT 100`, [uid]);
  return rows.map((r) => ({ ...r, nivel: label(r.similarity) }));
}
// Lo que ve quien registró después, para una de sus obras
async function forWork(workId, uid) {
  const [rows] = await db.query(`SELECT m.id, m.similarity, m.owner_status, m.declared, m.declared_note, m.declared_at, r.registered_at before_date, u.name owner_name, u.email owner_email
    FROM audio_matches m LEFT JOIN audio_fp f ON f.id=m.other_fp_id LEFT JOIN registrations r ON r.id=f.registration_id JOIN users u ON u.id=m.other_user_id
    WHERE m.work_id=? AND m.user_id=? ORDER BY m.id`, [workId, uid]);
  return rows.map((r) => ({ id: r.id, nivel: label(r.similarity), declared: r.declared, declared_note: r.declared_note, declared_at: r.declared_at, before_date: r.before_date, contacto: r.owner_status === 'permitido' ? { name: r.owner_name, email: r.owner_email } : null }));
}
// Quien registró después deja constancia de que su obra es propia (otra cuenta suya) o una versión/remix autorizado. No cambia el registro ni bloquea nada.
async function declare(id, uid, tipo, note) {
  if (!['propia', 'autorizada'].includes(tipo)) return false;
  const [[m]] = await db.query('SELECT work_id FROM audio_matches WHERE id=? AND user_id=?', [id, uid]); if (!m) return false;
  // una obra puede coincidir con varias: la declaración vale para todas las coincidencias de esa obra
  const [r] = await db.query('UPDATE audio_matches SET declared=?, declared_note=?, declared_at=UTC_TIMESTAMP() WHERE work_id=? AND user_id=? AND declared IS NULL', [tipo, String(note || '').trim().slice(0, 200) || null, m.work_id, uid]);
  return r.affectedRows > 0;
}
async function decide(id, uid, status) {
  const [r] = await db.query("UPDATE audio_matches SET owner_status=? WHERE id=? AND other_user_id=? AND owner_status='pendiente'", [status, id, uid]);
  if (!r.affectedRows || status !== 'permitido') return;
  const [[x]] = await db.query('SELECT m.user_id, u.email, u.name, w.title, o.name oname, o.email oemail FROM audio_matches m JOIN users u ON u.id=m.user_id LEFT JOIN works w ON w.id=m.work_id JOIN users o ON o.id=m.other_user_id WHERE m.id=?', [id]);
  if (!x) return;
  await mail.send(settings.pub(await settings.all()), x.email, 'El titular anterior permitió que lo contactes', 'Contacto permitido',
    `<p>Hola ${esc(String(x.name).split(' ')[0])}, sobre tu obra <b>${esc(x.title)}</b>: el titular de un registro anterior muy parecido permitió que lo contactes.</p><p><b>${esc(x.oname)}</b> · ${esc(x.oemail)}</p><p>Les sugerimos aclararlo entre ustedes. Autoría solo da constancia de fechas y no decide quién es el autor.</p>`,
    ['Ver mis obras', base() + '/panel']).catch(() => false);
}
module.exports = { notify, forOwner, forWork, decide, declare, label };
