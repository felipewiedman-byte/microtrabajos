// Registro de divulgación: deja constancia, con fecha cierta, de dónde y cuándo se dio a conocer la obra (plataforma, enlace, fecha).
// Sirve para probar anterioridad. Es una declaración del titular: el sello prueba cuándo la hizo, no que la publicación sea cierta.
// Para guardar lo que realmente mostraba esa página, usa además "Capturar web".
const db = require('./db');
const { createRegistration } = require('./register');
const { DECL_VER } = require('./util');
const sha = require('./declaracion').sha;
const one = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

function text({ work, platform, url, fecha, nota, at, user }) {
  return ['AUTORÍA · REGISTRO DE DIVULGACIÓN', '', 'Obra: ' + work.title, 'Declarante: ' + user.name + ' <' + user.email + '>', 'Fecha del registro (UTC): ' + at, 'Versión del texto: ' + DECL_VER, '',
    'Declaro que la obra se dio a conocer públicamente así:', 'Plataforma o medio: ' + platform, 'Enlace: ' + (url || '(sin enlace)'), 'Fecha de publicación: ' + (fecha || '(no indicada)'), 'Nota: ' + (nota || '(ninguna)'), '',
    'Esta es una declaración del titular: Autoría no verifica que la publicación exista ni su fecha. El sello prueba cuándo se hizo esta declaración.', ''].join('\n');
}
async function seal(work, uid, ctx, b) {
  const platform = one(b.platform, 80); if (!platform) throw new Error('Indica en qué plataforma o medio se publicó.');
  let url = one(b.url, 500); if (url) { try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw 0; url = u.href.slice(0, 500); } catch { throw new Error('Escribe un enlace http o https válido, o déjalo vacío.'); } }
  let fecha = one(b.fecha, 10) || null; if (fecha) { const d = new Date(fecha + 'T00:00:00Z'); if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isNaN(d) || d > new Date(Date.now() + 864e5)) throw new Error('La fecha de publicación no es válida.'); }
  const nota = one(b.nota, 500) || null; const at = new Date().toISOString();
  const [[user]] = await db.query('SELECT name, email FROM users WHERE id=?', [uid]);
  const body = text({ work, platform, url, fecha, nota, at, user }); const hash = sha(body);
  const [[n]] = await db.query('SELECT COUNT(*) n FROM work_disclosures WHERE work_id=?', [work.id]);
  const { code } = await createRegistration({ uid, work: { id: work.id }, fileHash: hash, ctx, file: { filename: `divulgacion-obra-${work.id}-${n.n + 1}.txt`, mime: 'text/plain', size: Buffer.byteLength(body, 'utf8') } });
  const [[rg]] = await db.query('SELECT id FROM registrations WHERE code=?', [code]);
  await db.query('INSERT INTO work_disclosures (work_id,user_id,registration_id,platform,url,published_on,note,body) VALUES (?,?,?,?,?,?,?,?)', [work.id, uid, rg.id, platform, url || null, fecha, nota, body]);
  return code;
}
const list = async (workId) => (await db.query('SELECT d.platform, d.url, d.published_on, d.note, d.body, d.created_at, r.code FROM work_disclosures d JOIN registrations r ON r.id=d.registration_id WHERE d.work_id=? ORDER BY d.id DESC', [workId]))[0];
module.exports = { seal, list, text };
