const express = require('express');
const db = require('../lib/db');
const chain = require('../lib/chain');
const r2 = require('../lib/r2');
const { planFor, usage } = require('../lib/plans');
const { TYPES, LICENSES } = require('../lib/labels');
const { wrap, need, audit } = require('../lib/util');
const router = express.Router();
router.use(need);

const MB = 1048576;
const clean = (s, n) => String(s || '').trim().slice(0, n);
const cols = (uid) => db.query('SELECT c.id, c.name, (SELECT COUNT(*) FROM works w WHERE w.collection_id=c.id) n FROM collections c WHERE c.user_id=? ORDER BY c.name', [uid]).then(([r]) => r);
const ownWork = async (req) => (await db.query('SELECT * FROM works WHERE id=? AND user_id=?', [req.params.id, req.session.user.id]))[0][0];

router.get('/panel', wrap(async (req, res) => {
  const uid = req.session.user.id;
  const q = clean(req.query.q, 80); const t = req.query.tipo || ''; const c = req.query.col || '';
  let sql = `SELECT w.id, w.title, w.type, w.tags, r.code, r.registered_at, r.anchor_status, c.name AS col,
              EXISTS(SELECT 1 FROM work_files f WHERE f.work_id=w.id AND f.stored_as IS NOT NULL) AS has_copy
             FROM works w LEFT JOIN registrations r ON r.work_id=w.id LEFT JOIN collections c ON c.id=w.collection_id WHERE w.user_id=?`;
  const p = [uid];
  if (q) { sql += ' AND (w.title LIKE ? OR w.tags LIKE ?)'; p.push(`%${q}%`, `%${q}%`); }
  if (TYPES[t]) { sql += ' AND w.type=?'; p.push(t); }
  if (/^\d+$/.test(c)) { sql += ' AND w.collection_id=?'; p.push(c); } else if (c === 'none') sql += ' AND w.collection_id IS NULL';
  const [works] = await db.query(sql + ' ORDER BY w.id DESC LIMIT 300', p);
  const [[tot]] = await db.query('SELECT COUNT(*) n FROM works WHERE user_id=?', [uid]);
  const [[none]] = await db.query('SELECT COUNT(*) n FROM works WHERE user_id=? AND collection_id IS NULL', [uid]);
  const [[pd]] = await db.query("SELECT COUNT(*) n FROM audit_log WHERE user_id=? AND action='pdf'", [uid]);
  const plan0 = await planFor(uid);
  const steps = [['Crear tu cuenta', true, null], ['Registrar tu primera obra', tot.n > 0, '/registrar'], ['Descargar tu certificado PDF', pd.n > 0, tot.n ? '/panel' : null], ['Elegir un plan con copia de respaldo', plan0.storage_mb > 0, '/planes']];
  res.render('panel', { steps, works, q, tipo: t, col: c, collections: await cols(uid), plan: await planFor(uid), use: await usage(uid), total: tot.n, none: none.n, title: 'Mis obras' });
}));

router.post('/colecciones', wrap(async (req, res) => {
  const name = clean(req.body.name, 80);
  if (name) await db.query('INSERT INTO collections (user_id,name) VALUES (?,?)', [req.session.user.id, name]);
  res.redirect('/panel');
}));
router.post('/colecciones/:id/borrar', wrap(async (req, res) => {
  await db.query('DELETE FROM collections WHERE id=? AND user_id=?', [req.params.id, req.session.user.id]);
  res.redirect('/panel');
}));

router.get('/registrar', wrap(async (req, res) => {
  const uid = req.session.user.id;
  res.render('register', { error: null, collections: await cols(uid), plan: await planFor(uid), use: await usage(uid), title: 'Registrar obra' });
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
  const back = async (m) => res.status(400).render('register', { error: m, collections: await cols(uid), plan, use, title: 'Registrar obra' });
  if (!clean(b.title, 200)) return back('Falta el título.');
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
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [w] = await conn.query('INSERT INTO works (user_id,title,type,description,tags,collection_id) VALUES (?,?,?,?,?,?)',
      [uid, clean(b.title, 200), type, clean(b.description, 5000) || null, clean(b.tags, 255) || null, colId]);
    const [f] = await conn.query('INSERT INTO work_files (work_id,filename,mime,size_bytes,sha256,stored_as) VALUES (?,?,?,?,?,?)',
      [w.insertId, clean(b.filename, 255) || 'archivo', clean(b.mime, 120), Number(b.size) || 0, fileHash, stored]);
    const [[last]] = await conn.query('SELECT entry_hash FROM registrations ORDER BY id DESC LIMIT 1 FOR UPDATE');
    const prev = last ? last.entry_hash : chain.GENESIS; const at = new Date(); const code = chain.newCode();
    await conn.query('INSERT INTO registrations (code,work_id,file_id,user_id,file_hash,prev_hash,entry_hash,registered_at) VALUES (?,?,?,?,?,?,?,?)',
      [code, w.insertId, f.insertId, uid, fileHash, prev, chain.entryHash(prev, fileHash, uid, at), at]);
    await conn.commit(); await audit(req, 'register', code); res.redirect('/obras/' + w.insertId);
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

router.get('/obras/:id', wrap(async (req, res) => {
  const w = await ownWork(req); const uid = req.session.user.id;
  if (!w) return res.status(404).render('msg', { title: 'No encontrado', text: 'Esa obra no existe.' });
  const [[r]] = await db.query('SELECT r.*, f.filename, f.size_bytes, f.stored_as FROM registrations r JOIN work_files f ON f.id=r.file_id WHERE r.work_id=? ORDER BY r.id LIMIT 1', [w.id]);
  const [coauthors] = await db.query('SELECT * FROM coauthors WHERE work_id=? ORDER BY percent DESC', [w.id]);
  const [[lic]] = await db.query('SELECT * FROM licenses WHERE work_id=?', [w.id]);
  res.render('obra', { w, r, coauthors, lic, collections: await cols(uid), plan: await planFor(uid), qrUrl: `${res.locals.BASE_URL}/v/${r.code}`, title: w.title });
}));

router.post('/obras/:id/editar', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  let colId = null;
  if (/^\d+$/.test(req.body.collection_id || '')) { const [[c]] = await db.query('SELECT id FROM collections WHERE id=? AND user_id=?', [req.body.collection_id, w.user_id]); colId = c ? c.id : null; }
  await db.query('UPDATE works SET title=?, tags=?, description=?, collection_id=? WHERE id=?',
    [clean(req.body.title, 200) || w.title, clean(req.body.tags, 255) || null, clean(req.body.description, 5000) || null, colId, w.id]);
  res.redirect('/obras/' + w.id);
}));

router.post('/obras/:id/coautores', wrap(async (req, res) => {
  const w = await ownWork(req); if (!w) return res.sendStatus(404);
  const plan = await planFor(req.session.user.id);
  if (!plan.coautores) return res.status(403).render('msg', { title: 'Mejora tu plan', text: 'Los coautores están disponibles desde el plan Creador.' });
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
  if (!plan.licencias) return res.status(403).render('msg', { title: 'Mejora tu plan', text: 'Las licencias están disponibles desde el plan Creador.' });
  if (!LICENSES[req.body.kind]) return res.sendStatus(400);
  const cents = req.body.kind === 'comercial' ? Math.round(Number(req.body.price || 0) * 100) : null;
  await db.query('INSERT INTO licenses (work_id,kind,price_cents,currency,terms) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE kind=VALUES(kind), price_cents=VALUES(price_cents), currency=VALUES(currency), terms=VALUES(terms)',
    [w.id, req.body.kind, cents, cents ? 'COP' : null, clean(req.body.terms, 2000) || null]);
  res.redirect('/obras/' + w.id);
}));

router.get('/obras/:id/archivo', wrap(async (req, res) => {
  const [[f]] = await db.query(`SELECT f.stored_as, f.filename FROM work_files f JOIN works w ON w.id=f.work_id WHERE w.id=? AND w.user_id=? AND f.stored_as IS NOT NULL`, [req.params.id, req.session.user.id]);
  if (!f) return res.status(404).render('msg', { title: 'No encontrado', text: 'Esa obra no tiene copia guardada.' });
  await audit(req, 'download', req.params.id);
  res.redirect(await r2.presignGet(f.stored_as, f.filename));
}));

router.get('/cuenta', wrap(async (req, res) => {
  const uid = req.session.user.id;
  const [pays] = await db.query('SELECT p.*, pl.name AS plan_name FROM payments p JOIN plans pl ON pl.id=p.plan_id WHERE p.user_id=? ORDER BY p.id DESC LIMIT 20', [uid]);
  const [[u]] = await db.query('SELECT plan_until FROM users WHERE id=?', [uid]);
  res.render('cuenta', { plan: await planFor(uid), use: await usage(uid), pays, until: u.plan_until, title: 'Mi cuenta' });
}));

module.exports = router;
