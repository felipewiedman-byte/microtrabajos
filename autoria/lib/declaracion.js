// Declaración de autoría sellada: el titular declara por escrito, con fecha, ser el autor de la obra y quiénes participaron.
// El texto completo se registra como un archivo más del libro (con sello de tiempo, Bitcoin y firma) y también se guarda aquí.
// Es una declaración del propio titular: Autoría no comprueba que sea cierta. Sirve como constancia de lo que afirmó y cuándo.
const crypto = require('crypto');
const db = require('./db');
const { createRegistration } = require('./register');
const { AI } = require('./labels');
const { DECL_VER } = require('./util');
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const clean = (s, n) => String(s || '').replace(/\r\n?/g, '\n').trim().slice(0, n);
const FILE = (workId) => `declaracion-obra-${workId}.txt`;
const AUX = /^(bitacora|declaracion|divulgacion)-obra-\d+(-\d+)?\.txt$/;   // archivos de apoyo: no son "la obra"

// Texto canónico: mismo resultado siempre para los mismos datos
function text({ work, user, role, coauthors, first, terceros, at }) {
  const out = ['AUTORÍA · DECLARACIÓN DE AUTORÍA', '',
    'Obra: ' + work.title, 'Tipo: ' + work.type, 'Declarante: ' + user.name + ' <' + user.email + '>',
    'Fecha de la declaración (UTC): ' + at, 'Versión del texto: ' + DECL_VER, ''];
  if (first) out.push('Primer registro de la obra en el libro: ' + first.code + ' · ' + new Date(first.registered_at).toISOString() + ' · huella SHA-256 ' + first.file_hash, '');
  out.push('Declaro, bajo mi responsabilidad, que:',
    '1. Soy autor' + (coauthors.length ? ' (uno de los autores)' : '') + ' de la obra indicada' + (role ? ', en el rol de: ' + role : '') + '.',
    '2. La obra es una creación propia' + (coauthors.length ? ' y de las personas que figuran abajo' : '') + ', salvo el material de terceros que indico en el punto 5.',
    '3. Uso de inteligencia artificial en la obra: ' + (AI[work.ai_use] || AI.ninguno) + (work.ai_note ? ' — ' + work.ai_note : '') + '.');
  if (coauthors.length) { out.push('4. Participaron estas personas, con el porcentaje que declaro:'); for (const c of coauthors) out.push('   - ' + c.name + (c.role ? ' (' + c.role + ')' : '') + ': ' + Number(c.percent) + '%'); }
  else out.push('4. Declaro no haber tenido coautores.');
  out.push('5. Material de terceros, muestras (samples), licencias o colaboraciones: ' + (terceros || 'ninguno que yo declare.'), '',
    'Esta es una declaración hecha por el propio titular. Autoría no verifica que sea cierta: solo conserva, con fecha cierta, lo que el titular afirmó.',
    'No reemplaza el registro oficial ante la Dirección Nacional de Derecho de Autor ni constituye asesoría legal.', '');
  return out.join('\n');
}
const latest = async (workId) => (await db.query('SELECT d.*, r.code FROM author_declarations d JOIN registrations r ON r.id=d.registration_id WHERE d.work_id=? ORDER BY d.id DESC LIMIT 1', [workId]))[0][0] || null;
const all = async (workId) => (await db.query('SELECT d.id, d.signed_at, d.text_hash, r.code FROM author_declarations d JOIN registrations r ON r.id=d.registration_id WHERE d.work_id=? ORDER BY d.id DESC', [workId]))[0];

async function seal(work, uid, ctx, { terceros } = {}) {
  const [[user]] = await db.query('SELECT name, email FROM users WHERE id=?', [uid]);
  const [coauthors] = await db.query('SELECT name, role, percent FROM coauthors WHERE work_id=? ORDER BY percent DESC, id', [work.id]);
  const [[first]] = await db.query('SELECT code, registered_at, file_hash FROM registrations WHERE work_id=? ORDER BY id LIMIT 1', [work.id]);
  const at = new Date().toISOString();
  const body = text({ work, user, role: work.author_role, coauthors, first, terceros: clean(terceros, 1000), at });
  const hash = sha(body);
  const { code } = await createRegistration({ uid, work: { id: work.id }, fileHash: hash, ctx, file: { filename: FILE(work.id), mime: 'text/plain', size: Buffer.byteLength(body, 'utf8') } });
  const [[rg]] = await db.query('SELECT id FROM registrations WHERE code=?', [code]);
  await db.query('INSERT INTO author_declarations (work_id,user_id,registration_id,text_hash,body,decl_ver,ip,ua,signed_at) VALUES (?,?,?,?,?,?,?,?,?)',
    [work.id, uid, rg.id, hash, body, DECL_VER, String(ctx.ip || '').slice(0, 45) || null, String(ctx.ua || '').slice(0, 255) || null, new Date(at)]);
  return code;
}
module.exports = { text, seal, latest, all, FILE, AUX, sha };
