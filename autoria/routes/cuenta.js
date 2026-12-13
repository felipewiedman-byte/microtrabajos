const express = require('express');
const db = require('../lib/db');
const chain = require('../lib/chain');
const r2 = require('../lib/r2');
const { planFor, usage } = require('../lib/plans');
const { TYPES, LICENSES } = require('../lib/labels');
const { wrap, need, audit, evCtx, dropUserState } = require('../lib/util');
const { createRegistration } = require('../lib/register');
const rightsLib = require('../lib/rights');
const { AI } = require('../lib/labels');
const webcap = require('../lib/webcapture');
const rss = require('../lib/rss');
const acoustic = require('../lib/acoustic');
const router = express.Router();
router.use(need);

const MB = 1048576;
const clean = (s, n) => String(s || '').trim().slice(0, n);
const cols = (uid) => db.query('SELECT c.id, c.name, (SELECT COUNT(*) FROM works w WHERE w.collection_id=c.id) n FROM collections c WHERE c.user_id=? ORDER BY c.name', [uid]).then(([r]) => r);
const ownWork = async (req) => (await db.query('SELECT * FROM works WHERE id=? AND user_id=?', [req.params.id, req.session.user.id]))[0][0];

router.get('/panel', wrap(async (req, res) => {
  const uid = req.session.user.id;
  const q = clean(req.query.q, 80); const t = req.query.tipo || ''; const c = req.query.col || '';
  let sql = `SELECT w.id, w.title, w.type, w.tags, w.is_public, r.code, r.registered_at, r.anchor_status, c.name AS col, (SELECT COUNT(*) FROM registrations x WHERE x.work_id=w.id) AS versiones,
              EXISTS(SELECT 1 FROM work_files f WHERE f.work_id=w.id AND f.stored_as IS NOT NULL) AS has_copy
             FROM works w LEFT JOIN registrations r ON r.id=(SELECT MAX(id) FROM registrations WHERE work_id=w.id) LEFT JOIN collections c ON c.id=w.collection_id WHERE w.user_id=?`;
  const p = [uid];
  if (q) { sql += ' AND (w.title LIKE ? OR w.tags LIKE ?)'; p.push(`%${q}%`, `%${q}%`); }
  if (TYPES[t]) { sql += ' AND w.type=?'; p.push(t); }
  if (/^\d+$/.test(c)) { sql += ' AND w.collection_id=?'; p.push(c); } else if (c === 'none') sql += ' AND w.collection_id IS NULL';
  // Páginas de 25 obras: con catálogos grandes (por ejemplo desde RSS) la lista no crece sin fin
  const POR = 25; const pag = Math.max(1, parseInt(req.query.pag, 10) || 1);
  const where = sql.slice(sql.indexOf(' WHERE w.user_id=?'));
  const [[fc]] = await db.query('SELECT COUNT(*) n FROM works w' + where, p);
  const paginas = Math.max(1, Math.ceil(fc.n / POR)); const pg = Math.min(pag, paginas);
  const [[works], [[tot]], [[none]], [[pd]], [[lastReg]], [[uv]], plan, use, collections] = await Promise.all([
    db.query(sql + ' ORDER BY w.id DESC LIMIT ? OFFSET ?', [...p, POR, (pg - 1) * POR]),
    db.query('SELECT COUNT(*) n FROM works WHERE user_id=?', [uid]),
    db.query('SELECT COUNT(*) n FROM works WHERE user_id=? AND collection_id IS NULL', [uid]),
    db.query("SELECT COUNT(*) n FROM audit_log WHERE user_id=? AND action='pdf'", [uid]),
    db.query('SELECT code FROM registrations WHERE user_id=? ORDER BY id DESC LIMIT 1', [uid]),
    db.query('SELECT email_verified_at FROM users WHERE id=?', [uid]),
    planFor(uid), usage(uid), cols(uid)]);
  const steps = [['Crear tu cuenta', true, null], ['Registrar tu primera obra', tot.n > 0, '/registrar'], ['Descargar tu certificado PDF', pd.n > 0, lastReg ? '/v/' + lastReg.code + '/pdf' : null], ['Elegir un plan con copia de respaldo', plan.storage_mb > 0, '/planes']];
  const flash = req.session.flash; delete req.session.flash;
  res.render('panel', { flash, coincPend: (await db.query("SELECT COUNT(*) n FROM audio_matches WHERE other_user_id=? AND owner_status='pendiente'", [uid]))[0][0].n, pg, paginas, filtradas: fc.n, por: POR, unverified: !!(uv && !uv.email_verified_at), steps, works, q, tipo: t, col: c, collections, plan, use, total: tot.n, none: none.n, title: 'Mis obras' });
}));

router.post('/colecciones', wrap(async (req, res) => {
  const name = clean(req.body.name, 80);
  if (!name) req.session.flash = 'Escribe un nombre para la colección.';
  else {
    const [[dup]] = await db.query('SELECT id FROM collections WHERE user_id=? AND name=?', [req.session.user.id, name]);
    if (dup) req.session.flash = 'Ya tienes una colección llamada "' + name + '".';
    else { await db.query('INSERT INTO collections (user_id,name) VALUES (?,?)', [req.session.user.id, name]); req.session.flash = 'Colección "' + name + '" creada. Ahora puedes mover obras a ella marcándolas en la lista.'; }
  }
  res.redirect('/panel');
}));
router.post('/colecciones/mover', wrap(async (req, res) => {
  const uid = req.session.user.id;
  let ids = [].concat(req.body.ids || []).join(',').split(',').filter(x => /^\d+$/.test(x)).slice(0, 500);
  if (!ids.length) { req.session.flash = 'Marca al menos una obra.'; return res.redirect('/panel'); }
  let colId = null;
  if (/^\d+$/.test(req.body.collection_id || '')) { const [[c]] = await db.query('SELECT id FROM collections WHERE id=? AND user_id=?', [req.body.collection_id, uid]); if (!c) { req.session.flash = 'Colección no válida.'; return res.redirect('/panel'); } colId = c.id; }
  const [r] = await db.query('UPDATE works SET collection_id=? WHERE user_id=? AND id IN (' + ids.map(() => '?').join(',') + ')', [colId, uid, ...ids]);
  req.session.flash = r.affectedRows + (r.affectedRows === 1 ? ' obra movida.' : ' obras movidas.');
  res.redirect('/panel');
}));
router.post('/colecciones/:id/borrar', wrap(async (req, res) => {
  await db.query('DELETE FROM collections WHERE id=? AND user_id=?', [req.params.id, req.session.user.id]);
  res.redirect('/panel');
}));

router.get('/registrar', wrap(async (req, res) => {
  const uid = req.session.user.id;
  res.render('register', { me: (await db.query('SELECT author_role, rights_label, rights_distributor, rights_society, rights_society_id FROM users WHERE id=?', [uid]))[0][0] || {}, myRole: '', error: null, collections: await cols(uid), plan: await planFor(uid), use: await usage(uid), title: 'Registrar obra' });
}));

router.post('/api/subida', wrap(async (req, res) => {
  const uid = req.session.user.id; const plan = await planFor(uid); const use = await usage(uid);
  const size = Number(req.body.size);
  if (!plan.storage_mb) return res.status(403).json({ error: 'Tu plan no incluye copias en la nube.' });
  if (!(size > 0) || size > plan.max_file_mb * MB) return res.status(400).json({ error: `Tu plan permite archivos de hasta ${plan.max_file_mb} MB.` });
  if (use.bytes + size > plan.storage_mb * MB) return res.status(400).json({ error: 'No te queda espacio de copias. Mejora tu plan.' });
  const key = r2.newKey(uid);
  res.json({ key, url: await r2.presignPut(key) });
}));

router.post('/registrar', wrap(async (req, res) => {
  const uid = req.session.user.id; const plan = await planFor(uid); const use = await usage(uid);
  const b = req.body; const fileHash = String(b.file_hash || '').toLowerCase();
  const back = async (m) => res.status(400).render('register', { me: { author_role: clean(b.author_role, 80), ...rightsLib.parse(b).v }, myRole: '', error: m, collections: await cols(uid), plan, use, title: 'Registrar obra' });
  if (!clean(b.title, 200)) return back('Falta el título.');
  const rg = rightsLib.parse(b); if (rg.error) return back(rg.error);
  if (b.declara !== '1') return back('Debes marcar la declaración de autoría para registrar.');
  if (!/^[0-9a-f]{64}$/.test(fileHash)) return back('Huella inválida: vuelve a elegir el archivo.');
  if (plan.registros_mes !== null && use.registrosMes >= plan.registros_mes) return back(`Llegaste al límite de ${plan.registros_mes} registros este mes. Mejora tu plan para seguir.`);
  const type = TYPES[b.type] ? b.type : 'otro';
  let colId = null;
  if (/^\d+$/.test(b.collection_id || '')) { const [[c]] = await db.query('SELECT id FROM collections WHERE id=? AND user_id=?', [b.collection_id, uid]); colId = c ? c.id : null; }
  let stored = null;
  if (b.r2_key) {
    if (!plan.storage_mb) return back('Tu plan no incluye copias en la nube.');
    if (!r2.ownsKey(uid, b.r2_key)) return back('No se encontró la copia subida.');
    const h = await r2.head(b.r2_key);
    if (!h) return back('No se encontró la copia subida.');
    if (h.ContentLength > plan.max_file_mb * MB || use.bytes + h.ContentLength > plan.storage_mb * MB) { await r2.remove(b.r2_key); return back('La copia excede los límites de tu plan.'); }
    if ((await r2.hashObject(b.r2_key)) !== fileHash) { await r2.remove(b.r2_key); return back('La copia subida no coincide con la huella calculada.'); }
    stored = b.r2_key;
  }
  const { workId, code } = await createRegistration({ uid, fileHash, ctx: evCtx(req, true), file: { filename: b.filename, mime: b.mime, size: b.size, stored, afp: acoustic.parseClientFp(b.afp) },
    work: { title: b.title, type, description: b.description, tags: b.tags, collectionId: colId, aiUse: b.ai_use, aiNote: b.ai_note, authorRole: b.author_role, authorName: b.author_name, rights: rg.v } });
  await audit(req, 'register', code); res.redirect('/obras/' + workId);
}));


// ---------- Registro de varios archivos a la vez (solo huellas; cada archivo es una obra) ----------
const LOTE_MAX = 50;
router.get('/registrar-lote', wrap(async (req, res) => {
  const uid = req.session.user.id;
  if (!(await planFor(uid)).lote) return res.status(403).render('msg', { title: 'Registro por lote', text: 'Registrar varios archivos a la vez está incluido desde el plan Pro.', link: ['/planes', 'Ver planes'] });
  res.render('lote', { collections: await cols(uid), plan: await planFor(uid), use: await usage(uid), max: LOTE_MAX, title: 'Registrar varios archivos' });
}));
router.post('/api/lote', wrap(async (req, res) => {
  const uid = req.session.user.id; const plan = await planFor(uid); const use = await usage(uid); const b = req.body || {};
  if (!plan.lote) return res.status(403).json({ error: 'El registro por lote está incluido desde el plan Pro.' });
  if (b.declara !== true) return res.status(400).json({ error: 'Debes marcar la declaración de autoría para registrar.' });
  const items = Array.isArray(b.items) ? b.items.slice(0, LOTE_MAX) : [];
  if (!items.length) return res.status(400).json({ error: 'No hay archivos para registrar.' });
  let colId = null;
  if (/^\d+$/.test(String(b.collection_id || ''))) { const [[c]] = await db.query('SELECT id FROM collections WHERE id=? AND user_id=?', [b.collection_id, uid]); colId = c ? c.id : null; }
  let left = plan.registros_mes === null ? Infinity : Math.max(0, plan.registros_mes - use.registrosMes);
  const seen = new Set(); const results = [];
  for (const it of items) {
    const hash = String(it.file_hash || '').toLowerCase(); const title = clean(it.title, 200); const r = { title: title || it.filename || 'Sin título', filename: clean(it.filename, 255) };
    try {
      if (!title) r.error = 'Falta el título.';
      else if (!/^[0-9a-f]{64}$/.test(hash)) r.error = 'Huella inválida.';
      else if (seen.has(hash)) r.error = 'Repetido en esta lista.';
      else if (left <= 0) r.error = 'Sin registros disponibles este mes.';
      else {
        const [[dup]] = await db.query('SELECT code FROM registrations WHERE user_id=? AND file_hash=? LIMIT 1', [uid, hash]);
        if (dup) r.error = 'Ya lo habías registrado (' + dup.code + ').';
        else {
          const { code } = await createRegistration({ uid, fileHash: hash, ctx: evCtx(req, true), file: { filename: it.filename, mime: it.mime, size: it.size, stored: null, afp: acoustic.parseClientFp(it.afp) },
            work: { title, type: TYPES[it.type] && it.type !== 'web' ? it.type : 'otro', description: '', tags: b.tags, collectionId: colId, aiUse: b.ai_use, aiNote: b.ai_note } });
          r.code = code; left--; seen.add(hash); await audit(req, 'register', code);
        }
      }
    } catch (e) { r.error = 'No se pudo registrar.'; }
    results.push(r);
  }
  res.json({ results });
}));

// ---------- Coincidencias de audio (el titular anterior decide si lo pueden contactar) ----------
router.get('/coincidencias', wrap(async (req, res) => {
  const lista = await require('../lib/coincidencias').forOwner(req.session.user.id);
  const flash = req.session.flash; delete req.session.flash;
  res.render('coincidencias', { lista, flash, title: 'Coincidencias de audio' });
}));
router.post('/coincidencias/:id/declarar', wrap(async (req, res) => {
  const [[m]] = await db.query('SELECT work_id FROM audio_matches WHERE id=? AND user_id=?', [Number(req.params.id), req.session.user.id]);
  if (!m) return res.sendStatus(404);
  const ok = await require('../lib/coincidencias').declare(Number(req.params.id), req.session.user.id, req.body.tipo, req.body.nota);
  if (ok) await audit(req, 'coincidencia_declara', String(req.params.id));
  req.session.flash = ok ? 'Listo: quedó registrada tu declaración.' : 'No se pudo guardar la declaración.'; res.redirect('/obras/' + m.work_id);
}));
router.post('/coincidencias/:id/:accion(permitir|ignorar)', wrap(async (req, res) => {
  await require('../lib/coincidencias').decide(Number(req.params.id), req.session.user.id, req.params.accion === 'permitir' ? 'permitido' : 'ignorado');
  req.session.flash = req.params.accion === 'permitir' ? 'Listo. Le avisamos a la otra persona que puede contactarte.' : 'Listo. No compartiremos tus datos.'; res.redirect('/coincidencias');
}));
router.get('/obras/:id', wrap(async (req, res) => {
  const w = await ownWork(req); const uid = req.session.user.id;
  if (!w) return res.status(404).render('msg', { title: 'No encontrado', text: 'Esa obra no existe.' });
  const [[hh]] = await db.query("SELECT COUNT(*) n FROM work_files WHERE work_id=? AND filename='pagina.html' AND stored_as IS NOT NULL", [w.id]); w.has_html = hh.n > 0;
  const [vers] = await db.query('SELECT r.id, r.code, r.file_hash, r.registered_at, r.anchor_status, r.completa, (r.ots IS NOT NULL) AS has_ots, f.filename, f.size_bytes, f.stored_as, wp.kind AS proc_kind FROM registrations r JOIN work_files f ON f.id=r.file_id LEFT JOIN work_process wp ON wp.registration_id=r.id WHERE r.work_id=? ORDER BY r.id', [w.id]);
  const r = vers.slice().reverse().find((v) => !v.proc_kind && !require('../lib/declaracion').AUX.test(v.filename)) || vers[vers.length - 1]; const planO = await planFor(uid); r.full = !!(r.completa || planO.evidencia);
  const [coauthors] = await db.query('SELECT * FROM coauthors WHERE work_id=? ORDER BY percent DESC', [w.id]);
  const [[lic]] = await db.query('SELECT * FROM licenses WHERE work_id=?', [w.id]);
  res.render('obra', { bit: await require('../lib/bitacora').state(w), decl: await require('../lib/declaracion').all(w.id), proc: await require('../lib/proceso').list(w.id), PKINDS: require('../lib/proceso').KINDS, divs: await require('../lib/divulgacion').list(w.id), flashDecl: (() => { const f = req.session.flashDecl; delete req.session.flashDecl; return f; })(), flashProc: (() => { const f = req.session.flashProc; delete req.session.flashProc; return f; })(), flashDiv: (() => { const f = req.session.flashDiv; delete req.session.flashDiv; return f; })(), flash: (() => { const f = req.session.flash; delete req.session.flash; return f; })(), coinc: await require('../lib/coincidencias').forWork(w.id, uid), w, r, vers, plan0: null, AI, coauthors, lic, collections: await cols(uid), plan: await planFor(uid), qrUrl: `${res.locals.BASE_URL}/v/${r.code}`, title: w.title });
}));

router.get('/obras/:id/version', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const uid = req.session.user.id;
  res.render('version', { w, error: null, plan: await planFor(uid), use: await usage(uid), title: 'Nueva versión' });
}));
router.post('/obras/:id/version', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const uid = req.session.user.id; const plan = await planFor(uid); const use = await usage(uid); const b = req.body;
  const back = (m) => res.status(400).render('version', { w, error: m, plan, use, title: 'Nueva versión' });
  const fileHash = String(b.file_hash || '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(fileHash)) return back('Huella inválida: vuelve a elegir el archivo.');
  if (plan.registros_mes !== null && use.registrosMes >= plan.registros_mes) return back(`Llegaste al límite de ${plan.registros_mes} registros este mes. Mejora tu plan para seguir.`);
  if (b.declara !== '1') return back('Debes marcar la declaración de autoría para registrar.');
  const [[dup]] = await db.query('SELECT code FROM registrations WHERE work_id=? AND file_hash=?', [w.id, fileHash]);
  if (dup) return back('Ese archivo ya está registrado como versión de esta obra.');
  const { code } = await createRegistration({ uid, work: { id: w.id }, fileHash, ctx: evCtx(req, true), file: { filename: b.filename, mime: b.mime, size: b.size , afp: acoustic.parseClientFp(b.afp)} });
  await audit(req, 'version', code); res.redirect('/obras/' + w.id);
}));

// ---------- Bitácora de creación ----------
router.post('/obras/:id/bitacora', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  try { await require('../lib/bitacora').add(w.id, req.session.user.id, req.body); req.session.flash = 'Entrada añadida a la bitácora.'; } catch (e) { req.session.flash = e.message; }
  res.redirect('/obras/' + w.id + '#bitacora');
}));
router.post('/obras/:id/bitacora/sellar', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const uid = req.session.user.id; const plan = await planFor(uid); const use = await usage(uid);
  if (plan.registros_mes !== null && use.registrosMes >= plan.registros_mes) { req.session.flash = `Llegaste al límite de ${plan.registros_mes} registros este mes: sellar la bitácora usa uno.`; return res.redirect('/obras/' + w.id + '#bitacora'); }
  try { const code = await require('../lib/bitacora').seal(w, uid, evCtx(req, false)); await audit(req, 'bitacora_sello', code); req.session.flash = 'Bitácora sellada: quedó registrada con fecha en el libro.'; } catch (e) { req.session.flash = e.message; }
  res.redirect('/obras/' + w.id + '#bitacora');
}));
router.get('/obras/:id/bitacora.txt', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const t = await require('../lib/bitacora').sealedText(w); if (!t) return res.status(404).render('msg', { title: 'Sin bitácora sellada', text: 'Todavía no has sellado ninguna entrada de la bitácora.' });
  res.set('Content-Disposition', `attachment; filename="bitacora-obra-${w.id}.txt"`).type('text/plain; charset=utf-8').send(t);
}));
// ---------- Declaración de autoría sellada ----------
router.post('/obras/:id/declaracion', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const back = (m) => { req.session.flashDecl = m; res.redirect('/obras/' + w.id + '#declaracion'); };
  if (req.body.confirmo !== '1') return back('Marca la casilla para confirmar la declaración.');
  const uid = req.session.user.id; const plan = await planFor(uid); const use = await usage(uid);
  if (plan.registros_mes !== null && use.registrosMes >= plan.registros_mes) return back(`Llegaste al límite de ${plan.registros_mes} registros este mes: sellar la declaración usa uno.`);
  try { const code = await require('../lib/declaracion').seal(w, uid, evCtx(req, true), { terceros: req.body.terceros }); await audit(req, 'declaracion', code); back('Declaración sellada: quedó registrada con fecha en el libro.'); } catch (e) { back(e.message); }
}));
router.get('/obras/:id/declaracion.txt', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const d = await require('../lib/declaracion').latest(w.id); if (!d) return res.status(404).render('msg', { title: 'Sin declaración', text: 'Todavía no has sellado una declaración de autoría para esta obra.' });
  res.set('Content-Disposition', `attachment; filename="declaracion-obra-${w.id}.txt"`).type('text/plain; charset=utf-8').send(d.body);
}));
// ---------- Evidencia de proceso (bocetos, stems, sesiones) ----------
router.get('/obras/:id/proceso', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const uid = req.session.user.id;
  res.render('proceso', { w, error: null, KINDS: require('../lib/proceso').KINDS, plan: await planFor(uid), use: await usage(uid), title: 'Evidencia de proceso' });
}));
router.post('/obras/:id/proceso', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const uid = req.session.user.id; const plan = await planFor(uid); const use = await usage(uid); const b = req.body;
  const back = (m) => res.status(400).render('proceso', { w, error: m, KINDS: require('../lib/proceso').KINDS, plan, use, title: 'Evidencia de proceso' });
  if (plan.registros_mes !== null && use.registrosMes >= plan.registros_mes) return back(`Llegaste al límite de ${plan.registros_mes} registros este mes. Mejora tu plan para seguir.`);
  if (b.declara !== '1') return back('Debes marcar la declaración de autoría para registrar.');
  try { const code = await require('../lib/proceso').add(w, uid, evCtx(req, true), { fileHash: String(b.file_hash || '').toLowerCase(), filename: b.filename, mime: b.mime, size: b.size, kind: b.kind, note: b.note }); await audit(req, 'proceso', code); }
  catch (e) { return back(e.message); }
  req.session.flashProc = 'Archivo de proceso registrado con fecha en el libro.'; res.redirect('/obras/' + w.id + '#proceso');
}));
// ---------- Registro de divulgación ----------
router.post('/obras/:id/divulgacion', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const back = (m) => { req.session.flashDiv = m; res.redirect('/obras/' + w.id + '#divulgacion'); };
  const uid = req.session.user.id; const plan = await planFor(uid); const use = await usage(uid);
  if (plan.registros_mes !== null && use.registrosMes >= plan.registros_mes) return back(`Llegaste al límite de ${plan.registros_mes} registros este mes: sellar la divulgación usa uno.`);
  try { const code = await require('../lib/divulgacion').seal(w, uid, evCtx(req, true), req.body); await audit(req, 'divulgacion', code); back('Divulgación sellada: quedó registrada con fecha en el libro.'); } catch (e) { back(e.message); }
}));
router.post('/obras/:id/editar', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  let colId = null;
  if (/^\d+$/.test(req.body.collection_id || '')) { const [[c]] = await db.query('SELECT id FROM collections WHERE id=? AND user_id=?', [req.body.collection_id, w.user_id]); colId = c ? c.id : null; }
  const rg = rightsLib.parse(req.body); if (rg.error) return res.status(400).render('msg', { title: 'Datos de derechos', text: rg.error, link: ['/obras/' + w.id, 'Volver a la obra'] });
  await db.query('UPDATE works SET title=?, tags=?, description=?, collection_id=?, ai_use=?, ai_note=?, author_role=?, rights_label=?, rights_distributor=?, rights_society=?, rights_society_id=?, isrc=?, iswc=?, upc=? WHERE id=?',
    [clean(req.body.title, 200) || w.title, clean(req.body.tags, 255) || null, clean(req.body.description, 5000) || null, colId, AI[req.body.ai_use] ? req.body.ai_use : w.ai_use, clean(req.body.ai_note, 500) || null, clean(req.body.author_role, 80) || null, rg.v.rights_label, rg.v.rights_distributor, rg.v.rights_society, rg.v.rights_society_id, rg.v.isrc, rg.v.iswc, rg.v.upc, w.id]);
  res.redirect('/obras/' + w.id);
}));

router.post('/obras/:id/coautores', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const plan = await planFor(req.session.user.id);
  if (!plan.coautores) return res.status(403).render('msg', { title: 'Mejora tu plan', text: 'Los coautores están incluidos desde el plan Pro.' });
  const pct = Number(req.body.percent); const name = clean(req.body.name, 120);
  const [[s]] = await db.query('SELECT COALESCE(SUM(percent),0) t FROM coauthors WHERE work_id=?', [w.id]);
  if (name && pct > 0 && Number(s.t) + pct <= 100)
    await db.query('INSERT INTO coauthors (work_id,name,role,percent) VALUES (?,?,?,?)', [w.id, name, clean(req.body.role, 60) || null, pct]);
  res.redirect('/obras/' + w.id);
}));
router.post('/obras/:id/coautores/:cid/borrar', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  await db.query('DELETE FROM coauthors WHERE id=? AND work_id=?', [req.params.cid, w.id]);
  res.redirect('/obras/' + w.id);
}));

router.post('/obras/:id/licencia', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const plan = await planFor(req.session.user.id);
  if (!plan.licencias) return res.status(403).render('msg', { title: 'Mejora tu plan', text: 'Las licencias están incluidas desde el plan Pro.' });
  if (!LICENSES[req.body.kind]) return res.sendStatus(400);
  const cents = req.body.kind === 'comercial' ? Math.round(Number(req.body.price || 0) * 100) : null;
  await db.query('INSERT INTO licenses (work_id,kind,price_cents,currency,terms) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE kind=VALUES(kind), price_cents=VALUES(price_cents), currency=VALUES(currency), terms=VALUES(terms)',
    [w.id, req.body.kind, cents, cents ? 'COP' : null, clean(req.body.terms, 2000) || null]);
  res.redirect('/obras/' + w.id);
}));

router.get('/capturar', wrap(async (req, res) => {
  const uid = req.session.user.id;
  const [[cm]] = await db.query("SELECT COUNT(*) n FROM audit_log WHERE user_id=? AND action='capture' AND created_at >= DATE_FORMAT(UTC_TIMESTAMP(),'%Y-%m-01')", [uid]);
  res.render('capturar', { error: null, plan: await planFor(uid), on: webcap.available(), usadas: cm.n, title: 'Capturar página web', modal: req.query.modal === '1' });
}));
router.post('/capturar', wrap(async (req, res) => {
  const uid = req.session.user.id; const plan = await planFor(uid); const use = await usage(uid);
  const [[cm]] = await db.query("SELECT COUNT(*) n FROM audit_log WHERE user_id=? AND action='capture' AND created_at >= DATE_FORMAT(UTC_TIMESTAMP(),'%Y-%m-01')", [uid]);
  // desde el popup (?modal=1) el error se muestra dentro del mismo popup, no en una página aparte
  const back = (m) => res.status(400).render('capturar', { error: m, plan, on: webcap.available(), usadas: cm.n, title: 'Capturar página web', modal: req.query.modal === '1' });
  if (!webcap.available()) return back('La captura de páginas no está activada en este servidor.');
  if (!plan.storage_mb || !plan.captura_mes) return back('La captura de páginas está incluida en los planes de pago.');
  if (cm.n >= plan.captura_mes) return back(`Usaste las ${plan.captura_mes} capturas de este mes. Se renuevan el día 1, o mejora tu plan.`);
  if (plan.registros_mes !== null && use.registrosMes >= plan.registros_mes) return back('Llegaste al límite de registros de este mes.');
  let cap;
  try { cap = await webcap.capture(clean(req.body.url, 2000)); } catch (e) { return back(e.message.length < 140 ? e.message : 'No se pudo capturar esa página.'); }
  if (use.bytes + cap.png.length + cap.html.length > plan.storage_mb * MB) return back('No te queda espacio de copias. Mejora tu plan.');
  const key = r2.newKey(uid); await r2.putBuffer(key, cap.png, 'image/png');
  let hkey = null;
  try {
  const fileHash = require('../lib/chain').sha256Buf(cap.png);
  const desc = `Captura de ${cap.finalUrl}\nFecha de captura (UTC): ${cap.capturedAt.toISOString()}\nSHA-256 del HTML: ${cap.htmlSha256}`;
  const { workId, code } = await createRegistration({ uid, fileHash, ctx: evCtx(req, false), file: { filename: 'captura.png', mime: 'image/png', size: cap.png.length, stored: key },
    work: { title: clean(cap.title, 200), type: 'web', description: desc, tags: 'web,captura' } });
  // Copia del HTML tal como lo vio el servidor: sin ella la huella del HTML no se podría comprobar
  hkey = r2.newKey(uid); await r2.putBuffer(hkey, cap.html, 'text/html; charset=utf-8');
  await db.query('INSERT INTO work_files (work_id,filename,mime,size_bytes,sha256,stored_as) VALUES (?,?,?,?,?,?)', [workId, 'pagina.html', 'text/html', cap.html.length, cap.htmlSha256, hkey]);
  await audit(req, 'capture', code); res.redirect('/obras/' + workId);
  } catch (e) { r2.remove(key); if (hkey) r2.remove(hkey); throw e; }   // sin registro no deben quedar archivos huérfanos en R2
}));

router.get('/obras/:id/archivo', wrap(async (req, res) => {
  const [[f]] = await db.query(`SELECT f.stored_as, f.filename FROM work_files f JOIN works w ON w.id=f.work_id WHERE w.id=? AND w.user_id=? AND f.stored_as IS NOT NULL AND f.filename ${req.query.tipo === 'html' ? '=' : '<>'} 'pagina.html' ORDER BY f.id DESC LIMIT 1`, [req.params.id, req.session.user.id]);
  if (!f) return res.status(404).render('msg', { title: 'No encontrado', text: 'Esa obra no tiene copia guardada.' });
  await audit(req, 'download', req.params.id);
  res.redirect(await r2.presignGet(f.stored_as, f.filename));
}));

router.post('/cuenta/api-keys', wrap(async (req, res) => {
  const uid = req.session.user.id;
  if (!(await planFor(uid)).api) return res.status(403).render('msg', { title: 'Mejora tu plan', text: 'El acceso por API está incluido en el plan Estudio.' });
  const [[n]] = await db.query('SELECT COUNT(*) n FROM api_keys WHERE user_id=? AND revoked=0', [uid]);
  if (n.n >= 5) return res.status(400).render('msg', { title: 'Límite', text: 'Máximo 5 claves activas. Revoca una primero.' });
  const key = 'ak_' + require('crypto').randomBytes(20).toString('hex');
  await db.query('INSERT INTO api_keys (user_id,name,prefix,key_hash) VALUES (?,?,?,?)', [uid, clean(req.body.name, 80) || 'Mi clave', key.slice(0, 8), require('crypto').createHash('sha256').update(key).digest('hex')]);
  req.session.newKey = key; await audit(req, 'apikey_new'); res.redirect('/cuenta?s=api');
}));
router.post('/cuenta/api-keys/:id/revocar', wrap(async (req, res) => {
  await db.query('UPDATE api_keys SET revoked=1 WHERE id=? AND user_id=?', [req.params.id, req.session.user.id]); res.redirect('/cuenta?s=api');
}));

router.post('/cuenta/nombre', wrap(async (req, res) => {
  const name = String(req.body.name || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (name.length < 2) return res.status(400).render('msg', { title: 'Nombre no válido', text: 'Escribe tu nombre completo o el de tu marca.', link: ['/cuenta', 'Volver'] });
  const role = String(req.body.author_role || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const old = req.session.user.name;
  const pr = rightsLib.parse(req.body).v;
  await db.query('UPDATE users SET name=?, author_role=?, rights_label=?, rights_distributor=?, rights_society=?, rights_society_id=? WHERE id=?', [name, role || null, pr.rights_label, pr.rights_distributor, pr.rights_society, pr.rights_society_id, req.session.user.id]);
  req.session.user.name = name; if (old !== name) await audit(req, 'name_change', (old + ' -> ' + name).slice(0, 190));   // queda constancia del cambio
  req.session.flash = 'Datos guardados: ' + name + (role ? ' · ' + role : ''); res.redirect('/cuenta?s=datos');
}));
// ---------- Foto de perfil (privada: solo la ve la propia persona y el admin) ----------
const AVATAR_KEY = (id) => 'avatars/' + Number(id) + '.webp';
router.post('/cuenta/foto', require('express').raw({ type: () => true, limit: '3mb' }), wrap(async (req, res) => {
  const uid = req.session.user.id;
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Elige una imagen (JPG, PNG o WebP de hasta 3 MB).' });
  let out;
  try {
    const img = require('sharp')(req.body, { limitInputPixels: 40e6 });
    const meta = await img.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format)) throw new Error('formato');
    out = await img.rotate().resize(256, 256, { fit: 'cover' }).webp({ quality: 82 }).toBuffer();
  } catch { return res.status(400).json({ error: 'Esa imagen no es válida. Usa JPG, PNG o WebP.' }); }
  await r2.putBuffer(AVATAR_KEY(uid), out, 'image/webp');
  await db.query('UPDATE users SET avatar_v=COALESCE(avatar_v,0)+1 WHERE id=?', [uid]);
  const [[u]] = await db.query('SELECT avatar_v FROM users WHERE id=?', [uid]);
  req.session.user.avatar_v = u.avatar_v; dropUserState(uid); await audit(req, 'avatar_set');
  res.json({ ok: true, v: u.avatar_v });
}));
router.post('/cuenta/foto/quitar', wrap(async (req, res) => {
  const uid = req.session.user.id;
  await r2.remove(AVATAR_KEY(uid)); await db.query('UPDATE users SET avatar_v=NULL WHERE id=?', [uid]);
  req.session.user.avatar_v = null; dropUserState(uid); await audit(req, 'avatar_del');
  req.session.flash = 'Foto de perfil eliminada.'; res.redirect('/cuenta?s=datos');
}));
router.get('/cuenta/foto/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!(id > 0) || (id !== req.session.user.id && !req.session.user.is_admin)) return res.sendStatus(404);
  try {
    const o = await r2.getObject(AVATAR_KEY(id));
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    o.Body.pipe(res);
  } catch { res.sendStatus(404); }
}));
// ---------- Registro automático desde RSS ----------
const feedsPage = async (req, res, extra = {}) => {
  const uid = req.session.user.id; const plan = await planFor(uid);
  const [feeds] = await db.query('SELECT f.*, (SELECT COUNT(*) FROM rss_items i WHERE i.feed_id=f.id AND i.status=\'registrado\') ok, (SELECT COUNT(*) FROM rss_items i WHERE i.feed_id=f.id AND i.status=\'pendiente\') pend, (SELECT COUNT(*) FROM rss_items i WHERE i.feed_id=f.id AND i.status=\'error\') err FROM rss_feeds f WHERE f.user_id=? ORDER BY f.id DESC', [uid]);
  const [[me]] = await db.query('SELECT author_role FROM users WHERE id=?', [uid]);
  const flash = req.session.flash; delete req.session.flash;
  res.status(extra.error ? 400 : 200).render('feeds', { flash, plan, feeds, myRole: me.author_role || '', error: null, ok: null, max: (req.session.user.is_admin ? rss.FEEDS_MAX : plan.rss_feeds || 1), maxMb: rss.MAX_MB, title: 'Registro desde RSS', ...extra });
};
router.get('/feeds', wrap((req, res) => feedsPage(req, res)));
router.post('/feeds', wrap(async (req, res) => {
  const b = req.body;
  if (b.declara !== '1') return feedsPage(req, res, { error: 'Debes marcar la declaración: confirmas que eres autor o titular de todo lo que publica ese feed.' });
  try {
    const r = await rss.addFeed(req.session.user.id, { url: clean(b.url, 600), type: TYPES[b.type] ? b.type : 'musica', role: b.author_role, ctx: evCtx(req, true) });
    await audit(req, 'rss_add', String(r.id)); rss.run().catch(() => {});
    req.session.flash = `Feed agregado${r.title ? ': ' + r.title : ''}. Encontramos ${r.found} archivos; ` + (r.cap !== null && r.found > r.cap ? `tu plan importa los ${r.cap} más recientes y todo lo nuevo que publiques desde hoy. ` : '') + 'se van registrando poco a poco.'; res.redirect('/feeds');
  } catch (e) { feedsPage(req, res, { error: e.message }); }
}));
router.post('/feeds/:id/borrar', wrap(async (req, res) => {
  const [[f]] = await db.query('SELECT id FROM rss_feeds WHERE id=? AND user_id=?', [req.params.id, req.session.user.id]);
  if (f) { await db.query('DELETE FROM rss_items WHERE feed_id=?', [f.id]); await db.query('DELETE FROM rss_feeds WHERE id=?', [f.id]); await audit(req, 'rss_del', String(f.id)); }
  res.redirect('/feeds');
}));
// ---------- Marca del sello (solo planes con esa función): nombre y logo que salen en los certificados nuevos ----------
const BRAND_KEY = (id) => 'brands/' + Number(id) + '.png';
const necesitaMarca = async (req, res) => { const pl = await planFor(req.session.user.id); if (!pl.marca) { res.status(403).json({ error: 'Tu plan no incluye la marca del sello.' }); return null; } return pl; };
router.post('/cuenta/marca', require('express').raw({ type: () => true, limit: '2mb' }), wrap(async (req, res) => {
  const uid = req.session.user.id; if (!(await necesitaMarca(req, res))) return;
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Elige una imagen (JPG, PNG o WebP de hasta 2 MB).' });
  let out;
  try {
    const img = require('sharp')(req.body, { limitInputPixels: 40e6 }); const meta = await img.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format)) throw new Error('formato');
    out = await img.rotate().resize(600, 240, { fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer();
  } catch { return res.status(400).json({ error: 'Esa imagen no es válida. Usa JPG, PNG o WebP.' }); }
  await r2.putBuffer(BRAND_KEY(uid), out, 'image/png');
  await db.query('UPDATE users SET brand_v=COALESCE(brand_v,0)+1 WHERE id=?', [uid]); await audit(req, 'marca_logo');
  res.json({ ok: true });
}));
router.post('/cuenta/marca/nombre', wrap(async (req, res) => {
  const uid = req.session.user.id; const pl = await planFor(uid);
  if (!pl.marca) { req.session.flash = 'Tu plan no incluye la marca del sello.'; return res.redirect('/cuenta?s=datos'); }
  const name = clean(req.body.brand_name, 120) || null;
  await db.query('UPDATE users SET brand_name=? WHERE id=?', [name, uid]); await audit(req, 'marca_nombre');
  req.session.flash = name ? 'Marca guardada. Saldrá en los certificados que registres desde ahora.' : 'Marca quitada.'; res.redirect('/cuenta?s=datos');
}));
router.post('/cuenta/marca/quitar', wrap(async (req, res) => {
  const uid = req.session.user.id;
  await r2.remove(BRAND_KEY(uid)); await db.query('UPDATE users SET brand_v=NULL WHERE id=?', [uid]); await audit(req, 'marca_logo_del');
  req.session.flash = 'Logo del sello eliminado.'; res.redirect('/cuenta?s=datos');
}));
router.get('/cuenta/marca/logo', wrap(async (req, res) => {
  try { const o = await r2.getObject(BRAND_KEY(req.session.user.id)); res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=60', 'X-Content-Type-Options': 'nosniff' }); o.Body.pipe(res); } catch { res.status(404).end(); }
}));

// ---------- Reporte exportable del catálogo (CSV) ----------
const csvCell = (v) => { let t = v === null || v === undefined ? '' : String(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };   // evita que Excel ejecute fórmulas
// Visibilidad en Google: cada obra decide si su certificado se puede encontrar en buscadores
router.post('/obras/:id/publico', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.status(404).render('msg', { title: 'No encontrado', text: 'Esa obra no existe.' });
  const v = req.body.publico === '1' ? 1 : 0;
  await db.query('UPDATE works SET is_public=? WHERE id=?', [v, w.id]); await audit(req, v ? 'obra_publica' : 'obra_privada', w.id);
  req.session.flash = v ? 'Listo: el certificado de «' + w.title + '» ya puede aparecer en Google.' : 'Listo: «' + w.title + '» volvió a ser privada (solo con el enlace).';
  res.redirect(/^\/panel/.test(String(req.body.volver || '')) ? req.body.volver : '/obras/' + w.id);
}));
router.post('/cuenta/publico', wrap(async (req, res) => {
  const uid = req.session.user.id; const v = req.body.nuevas === '1' ? 1 : 0;
  await db.query('UPDATE users SET pub_default=? WHERE id=?', [v, uid]); await audit(req, 'pub_default', v);
  req.session.flash = v ? 'Tus registros nuevos serán públicos.' : 'Tus registros nuevos serán privados.'; res.redirect('/cuenta?s=datos');
}));
router.post('/cuenta/publico/todas', wrap(async (req, res) => {
  const uid = req.session.user.id; const v = req.body.todas === '1' ? 1 : 0;
  const [r] = await db.query('UPDATE works SET is_public=? WHERE user_id=?', [v, uid]); await audit(req, v ? 'obras_publicas_todas' : 'obras_privadas_todas', r.affectedRows);
  req.session.flash = (v ? 'Hiciste públicas ' : 'Hiciste privadas ') + r.affectedRows + ' obras.'; res.redirect('/cuenta?s=datos');
}));

router.get('/panel/reporte.csv', wrap(async (req, res) => {
  const uid = req.session.user.id; const pl = await planFor(uid);
  if (!pl.reporte) return res.status(403).render('msg', { title: 'Reporte', text: 'Tu plan no incluye el reporte exportable. Está en los planes Pro y Estudio.' });
  const [rows] = await db.query(`SELECT r.code, w.title, w.type, COALESCE(NULLIF(w.author_name,''), u.name) AS autor, w.author_name IS NOT NULL AND w.author_name<>'' AS a_nombre_de, c.name AS coleccion, r.registered_at, r.anchor_status, r.file_hash, w.isrc, w.iswc, w.upc
      FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id LEFT JOIN collections c ON c.id=w.collection_id WHERE r.user_id=? ORDER BY r.id DESC LIMIT 50000`, [uid]);
  const base = res.locals.BASE_URL || ''; const head = ['Código', 'Obra', 'Tipo', 'Autor / Titular', 'Registrado a nombre de otra persona', 'Colección', 'Fecha de registro (UTC)', 'Estado', 'Huella SHA-256', 'ISRC', 'ISWC', 'UPC', 'Enlace de verificación'];
  const lines = [head.map(csvCell).join(',')].concat(rows.map((r) => [r.code, r.title, (TYPES[r.type] || TYPES.otro)[0], r.autor, r.a_nombre_de ? 'Sí' : 'No', r.coleccion, new Date(r.registered_at).toISOString().replace('T', ' ').slice(0, 19), r.anchor_status === 'anclado' ? 'Registrado' : 'En proceso', r.file_hash, r.isrc, r.iswc, r.upc, base + '/v/' + r.code].map(csvCell).join(',')));
  await audit(req, 'reporte_csv');
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="catalogo-autoria.csv"', 'Cache-Control': 'private, no-store' }); res.send('\ufeff' + lines.join('\r\n') + '\r\n');
}));

router.get('/cuenta', wrap(async (req, res) => {
  const uid = req.session.user.id; const sec = ['resumen', 'datos', 'plan', 'pagos', 'api'].includes(req.query.s) ? req.query.s : 'resumen';
  const [pays] = await db.query('SELECT p.*, pl.name AS plan_name FROM payments p JOIN plans pl ON pl.id=p.plan_id WHERE p.user_id=? ORDER BY p.id DESC LIMIT 20', [uid]);
  const [[u]] = await db.query('SELECT pub_default, brand_name, brand_v, plan_until, author_role, rights_label, rights_distributor, rights_society, rights_society_id, created_at, email_verified_at FROM users WHERE id=?', [uid]);
  const newKey = req.session.newKey; delete req.session.newKey;
  const [keys] = await db.query('SELECT id, name, prefix, created_at, last_used FROM api_keys WHERE user_id=? AND revoked=0 ORDER BY id DESC', [uid]);
  const flash = req.session.flash; delete req.session.flash;
  const [[tot]] = await db.query("SELECT (SELECT COUNT(*) FROM works WHERE user_id=?) obras, (SELECT COUNT(*) FROM registrations WHERE user_id=?) registros, (SELECT COUNT(*) FROM registrations WHERE user_id=? AND anchor_status='anclado') confirmados", [uid, uid, uid]);
  const [ultimas] = sec === 'resumen' ? await db.query('SELECT w.id, w.title, w.type, r.registered_at, r.anchor_status FROM works w LEFT JOIN registrations r ON r.id=(SELECT MAX(id) FROM registrations WHERE work_id=w.id) WHERE w.user_id=? ORDER BY w.id DESC LIMIT 5', [uid]) : [[]];
  const [[pubn]] = await db.query('SELECT COUNT(*) n, COALESCE(SUM(is_public),0) p FROM works WHERE user_id=?', [uid]);
  res.render('cuenta', { pubn, pubDefault: !!u.pub_default, flash, sec, tot, ultimas, miembro: u.created_at, verificado: !!u.email_verified_at, myRole: u.author_role || '', myRights: u, brand: { name: u.brand_name || '', v: u.brand_v || 0 }, newKey, keys, plan: await planFor(uid), use: await usage(uid), pays, until: u.plan_until, title: 'Mi cuenta' });
}));


module.exports = router;
