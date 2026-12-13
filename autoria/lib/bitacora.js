// Bitácora de creación: deja constancia, con fecha, del proceso creativo (prompts, respuestas de la IA, ediciones humanas).
// Las entradas no se editan ni se borran. Al "sellar", el texto completo de la bitácora se registra como un archivo en el libro encadenado;
// cualquiera puede descargar ese texto y comprobar que su huella SHA-256 coincide con la del certificado.
const crypto = require('crypto');
const db = require('./db');
const { createRegistration } = require('./register');
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const KINDS = { prompt: 'Prompt', respuesta: 'Respuesta de la IA', edicion: 'Mi edición', nota: 'Nota' };
const MAX_ENTRIES = 500, MAX_BODY = 8000;
const norm = (s) => String(s || '').replace(/\r\n?/g, '\n').trim();

async function add(workId, userId, { kind, tool, body }) {
  if (!KINDS[kind]) throw new Error('Elige qué tipo de entrada es.');
  body = norm(body).slice(0, MAX_BODY); if (!body) throw new Error('Escribe el contenido de la entrada.');
  tool = String(tool || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [[last]] = await conn.query('SELECT seq, entry_hash FROM work_log WHERE work_id=? ORDER BY seq DESC LIMIT 1 FOR UPDATE', [workId]);
    const seq = last ? last.seq + 1 : 1; if (seq > MAX_ENTRIES) throw new Error(`Una bitácora admite hasta ${MAX_ENTRIES} entradas.`);
    const prev = last ? last.entry_hash : '0'.repeat(64); const at = new Date().toISOString();
    const hash = sha([prev, seq, kind, tool, body, at].join('\n'));
    await conn.query('INSERT INTO work_log (work_id,user_id,seq,kind,tool,body,at_iso,prev_hash,entry_hash) VALUES (?,?,?,?,?,?,?,?,?)', [workId, userId, seq, kind, tool || null, body, at, prev, hash]);
    await conn.commit(); return seq;
  } catch (e) { await conn.rollback().catch(() => {}); throw e; } finally { conn.release(); }
}
const list = async (workId) => (await db.query('SELECT * FROM work_log WHERE work_id=? ORDER BY seq', [workId]))[0];
// Texto canónico (mismo resultado siempre para las mismas entradas): es lo que se huella al sellar
function text(work, entries) {
  const out = ['AUTORÍA · BITÁCORA DE CREACIÓN', 'Obra: ' + work.title, 'Entradas: ' + entries.length, ''];
  for (const e of entries) out.push(`#${e.seq} · ${e.at_iso} · ${KINDS[e.kind]}${e.tool ? ' · ' + e.tool : ''}`, e.body, 'huella: ' + e.entry_hash, '');
  return out.join('\n');
}
// Estado: cuántas entradas hay y cuántas faltan por sellar
async function state(work) {
  const entries = await list(work.id); const pend = entries.filter((e) => !e.sealed_reg_id).length;
  return { entries: entries.slice().reverse(), total: entries.length, pend, sealed: entries.length - pend, KINDS };
}
// Texto de lo ya sellado (lo que corresponde a la última huella registrada)
async function sealedText(work) { const e = (await list(work.id)).filter((x) => x.sealed_reg_id); return e.length ? text(work, e) : null; }
async function seal(work, uid, ctx) {
  const entries = await list(work.id); if (!entries.some((e) => !e.sealed_reg_id)) throw new Error('No hay entradas nuevas por sellar.');
  const t = text(work, entries); const hash = sha(t);
  const { code } = await createRegistration({ uid, work: { id: work.id }, fileHash: hash, ctx, file: { filename: `bitacora-obra-${work.id}.txt`, mime: 'text/plain', size: Buffer.byteLength(t, 'utf8') } });
  const [[rg]] = await db.query('SELECT id FROM registrations WHERE code=?', [code]);
  await db.query('UPDATE work_log SET sealed_reg_id=? WHERE work_id=? AND sealed_reg_id IS NULL', [rg.id, work.id]);
  return code;
}
module.exports = { add, list, text, state, sealedText, seal, KINDS, MAX_BODY, MAX_ENTRIES };
