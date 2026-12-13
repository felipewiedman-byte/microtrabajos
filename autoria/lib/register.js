// Alta de un registro en el libro encadenado (la usan la web, las versiones, la API y las capturas web)
const db = require('./db');
const chain = require('./chain');
const { planFor } = require('./plans');
const rightsLib = require('./rights');
const AIV = ['ninguno', 'asistido', 'generado'];
const clean = (s, n) => String(s || '').trim().slice(0, n);

// work: { id } para una nueva versión, o { title, type, description, tags, collectionId, aiUse, aiNote } para una obra nueva
async function createRegistration({ uid, work, file, fileHash, ctx = {} }) {
  const plan0 = await planFor(uid); const completa = plan0.evidencia ? 1 : 0;   // se recuerda en cada registro: no se degrada si el plan vence
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    let workId = work.id;
    if (!workId) {
      let role = clean(work.authorRole, 80);
      if (!role) { const [[u]] = await conn.query('SELECT author_role FROM users WHERE id=?', [uid]); role = u && u.author_role || ''; }   // sin rol en la obra: el de su perfil
      const [[pu]] = await conn.query('SELECT rights_label, rights_distributor, rights_society, rights_society_id, brand_name, pub_default FROM users WHERE id=?', [uid]);
      const authorName = plan0.terceros ? clean(work.authorName, 200) || null : null;   // registrar a nombre de otra persona (solo planes con esa función)
      const brandName = plan0.marca && pu && pu.brand_name ? pu.brand_name : null;       // marca del sello: queda fija en la obra al registrarla
      const rg = rightsLib.parse(work.rights || {}).v;
      for (const [k] of rightsLib.TEXT) if (!rg[k] && pu) rg[k] = pu[k] || null;   // lo que no se indica en la obra se toma del perfil
      const [w] = await conn.query('INSERT INTO works (user_id,title,type,description,tags,collection_id,ai_use,ai_note,author_role,rights_label,rights_distributor,rights_society,rights_society_id,isrc,iswc,upc,author_name,brand_name,is_public) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [uid, clean(work.title, 200), work.type, clean(work.description, 5000) || null, clean(work.tags, 255) || null, work.collectionId || null,
          AIV.includes(work.aiUse) ? work.aiUse : 'ninguno', clean(work.aiNote, 500) || null, role || null, rg.rights_label, rg.rights_distributor, rg.rights_society, rg.rights_society_id, rg.isrc, rg.iswc, rg.upc, authorName, brandName, pu && pu.pub_default ? 1 : 0]);
      workId = w.insertId;
    }
    const [f] = await conn.query('INSERT INTO work_files (work_id,filename,mime,size_bytes,sha256,stored_as) VALUES (?,?,?,?,?,?)',
      [workId, clean(file.filename, 255) || 'archivo', clean(file.mime, 120), Number(file.size) || 0, fileHash, file.stored || null]);
    const [[last]] = await conn.query('SELECT entry_hash FROM registrations ORDER BY id DESC LIMIT 1 FOR UPDATE');
    const prev = last ? last.entry_hash : chain.GENESIS; const at = new Date(); const code = chain.newCode();
    await conn.query('INSERT INTO registrations (code,work_id,file_id,user_id,file_hash,prev_hash,entry_hash,registered_at,decl_ver,decl_ip,decl_ua,completa) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      [code, workId, f.insertId, uid, fileHash, prev, chain.entryHash(prev, fileHash, uid, at), at, ctx.declVer || null, clean(ctx.ip, 45) || null, clean(ctx.ua, 255) || null, completa]);
    await conn.commit();
    require('./sign').signPending(1, code).catch(() => {});
    // Huella acústica en segundo plano (solo si hay audio en el servidor: copia en la nube o archivo temporal del RSS)
    if (file.stored || file.tmp || file.afp) db.query('SELECT id FROM registrations WHERE code=?', [code]).then(([[rg]]) => rg && require('./acoustic').analyze({ registrationId: rg.id, workId, userId: uid, mime: file.mime, filename: file.filename, key: file.stored, file: file.tmp, fp: file.afp, seconds: file.afpSeconds })).catch(() => {}).finally(() => { if (file.tmp) require('fs').unlink(file.tmp, () => {}); });
    return { workId, code };
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}
module.exports = { createRegistration, AIV };
