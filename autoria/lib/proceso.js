// Evidencia de proceso: bocetos, stems, sesiones del DAW, versiones previas. Cada archivo se registra (solo su huella, calculada en el navegador)
// como un registro más de la obra, con fecha y sellos, y queda etiquetado como "proceso" para que no se confunda con la obra misma.
const db = require('./db');
const { createRegistration } = require('./register');
const KINDS = { boceto: 'Boceto o maqueta', stem: 'Stem o pista separada', sesion: 'Sesión del programa (DAW, proyecto)', version: 'Versión anterior', referencia: 'Referencia o inspiración', otro: 'Otro' };
async function add(work, uid, ctx, { fileHash, filename, mime, size, kind, note }) {
  if (!KINDS[kind]) throw new Error('Elige qué tipo de archivo de proceso es.');
  if (!/^[0-9a-f]{64}$/.test(fileHash)) throw new Error('Huella inválida: vuelve a elegir el archivo.');
  const [[dup]] = await db.query('SELECT code FROM registrations WHERE work_id=? AND file_hash=?', [work.id, fileHash]);
  if (dup) throw new Error('Ese archivo ya está registrado en esta obra.');
  const { code } = await createRegistration({ uid, work: { id: work.id }, fileHash, ctx, file: { filename, mime, size } });
  const [[rg]] = await db.query('SELECT id FROM registrations WHERE code=?', [code]);
  await db.query('INSERT INTO work_process (work_id,user_id,registration_id,kind,note) VALUES (?,?,?,?,?)', [work.id, uid, rg.id, kind, String(note || '').trim().slice(0, 500) || null]);
  return code;
}
const list = async (workId) => (await db.query('SELECT p.kind, p.note, r.code, r.file_hash, r.registered_at, f.filename, f.size_bytes FROM work_process p JOIN registrations r ON r.id=p.registration_id JOIN work_files f ON f.id=r.file_id WHERE p.work_id=? ORDER BY r.id DESC', [workId]))[0];
module.exports = { KINDS, add, list };
