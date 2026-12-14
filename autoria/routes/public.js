const express = require('express');
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const db = require('../lib/db');
const chain = require('../lib/chain');
const r2 = require('../lib/r2');
const { certificatePdf } = require('../lib/pdf');
const { LICENSES, AI, anchorText } = require('../lib/labels');
const { wrap, audit, rate, setUser, killSessions, DECL_VER } = require('../lib/util');
const signer = require('../lib/sign');
const { planFor } = require('../lib/plans');
const mail = require('../lib/mail');
const router = express.Router();

router.get('/', wrap(async (req, res) => {
  const [plans] = await db.query('SELECT * FROM plans WHERE active=1 ORDER BY sort, price');
  res.render('home', { plans });
}));

// Certificado de muestra: ilustrativo, no existe en el libro
router.get('/ejemplo', wrap(async (req, res) => {
  const z = '0'.repeat(64);
  const r = { code: 'EJEMPLO', title: 'Mi primera canción', type: 'musica', author: 'Nombre del autor', registered_at: new Date(), filename: 'mi-cancion.wav', size_bytes: 34567890,
    file_hash: 'a3f1' + 'c9d2'.repeat(15), prev_hash: z, entry_hash: 'b7e4' + '51ac'.repeat(15), anchor_status: 'pendiente' };
  const qr = await QRCode.toDataURL(res.locals.BASE_URL + '/ejemplo', { margin: 1, width: 180 });
  res.render('certificate', { r, coauthors: [], license: null, integrity: { ok: true }, qr, sample: true, embed: req.query.embed === '1', title: 'Certificado de ejemplo' });
}));

router.get('/planes', wrap(async (req, res) => {
  const [plans] = await db.query('SELECT * FROM plans WHERE active=1 ORDER BY sort, price');
  res.render('planes', { plans, title: 'Planes' });
}));

router.post('/verificar', rate('ver', 60), wrap(async (req, res) => {
  const hash = (req.body.hash || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hash)) return res.render('verificacion', { title: 'Verificación', result: { error: 'Elige un archivo o pega un hash SHA-256 válido.' } });
  const [rows] = await db.query(
    `SELECT r.code, r.registered_at, r.anchor_status, w.title, w.type, COALESCE(NULLIF(w.author_name,''), u.name) AS author
       FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id
      WHERE r.file_hash=? ORDER BY r.id`, [hash]);
  res.render('verificacion', { title: 'Verificación', result: { hash, rows } });
}));

async function loadCert(code) {
  const [[r]] = await db.query(
    `SELECT r.id, r.code, r.work_id, r.file_id, r.user_id, r.file_hash, r.prev_hash, r.entry_hash, r.registered_at, r.anchor_status, r.anchor_ref, (r.ots IS NOT NULL) AS has_ots, (r.tsr IS NOT NULL) AS has_tsr, r.tsa_name, r.tsa_time, r.decl_ver, r.sig, r.sig_kid, r.completa, r.registered_at AS _t,
           w.is_public, w.title, w.type, w.description, w.tags, w.ai_use, w.ai_note, w.author_role, w.rights_label, w.rights_distributor, w.rights_society, w.rights_society_id, w.isrc, w.iswc, w.upc, u.email_verified_at AS ev_at, u.created_at AS acct_at, COALESCE(NULLIF(w.author_name,''), u.name) AS author, IF(w.author_name IS NOT NULL AND w.author_name<>'', u.name, NULL) AS issuer, w.brand_name AS brand, u.brand_v AS brand_v, f.filename, f.size_bytes
       FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id
       JOIN work_files f ON f.id=r.file_id WHERE r.code=?`, [String(code).toUpperCase()]);
  if (!r) return null;
  const [coauthors] = await db.query('SELECT name, role, percent FROM coauthors WHERE work_id=? ORDER BY percent DESC', [r.work_id]);
  const [[lic]] = await db.query('SELECT kind FROM licenses WHERE work_id=?', [r.work_id]);
  // Integridad local: el registro se recalcula y enlaza con el anterior (la auditoría completa está en el admin)
  const [[prev]] = await db.query('SELECT entry_hash FROM registrations WHERE id<? ORDER BY id DESC LIMIT 1', [r.id]);
  const okSelf = r.entry_hash === chain.entryHash(r.prev_hash, r.file_hash, r.user_id, r.registered_at);
  const okLink = r.prev_hash === (prev ? prev.entry_hash : chain.GENESIS);
  r.full = !!(r.completa || (await planFor(r.user_id)).evidencia);   // evidencia completa: del registro o del plan vigente del titular
  r.anchor_text = anchorText(r); r.ai_text = r.ai_use !== 'ninguno' ? AI[r.ai_use] + (r.ai_note ? ' — ' + r.ai_note : '') : null;
  return { r, coauthors, license: lic ? LICENSES[lic.kind] : null, integrity: { ok: okSelf && okLink }, proof: await proofRows(r) };
}
// Evidencia vinculada a la obra, para mostrarla en el certificado (web y PDF). Solo fechas y cantidades: el certificado es público,
// así que no salen plataformas, enlaces, notas ni nombres de archivos de proceso.
const utcMin = (t) => new Date(t).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
async function proofRows(r) {
  const rows = [];
  const AUX = "f.filename NOT REGEXP '^(bitacora|declaracion|divulgacion)-obra-[0-9]+(-[0-9]+)?\\\\.txt$' AND r.id NOT IN (SELECT registration_id FROM work_process)";
  const [[v]] = await db.query(`SELECT COUNT(*) n, MIN(r.id) first_id FROM registrations r JOIN work_files f ON f.id=r.file_id WHERE r.work_id=? AND ${AUX}`, [r.work_id]);
  if (v.n > 0) {
    const [[f1]] = await db.query('SELECT code, registered_at FROM registrations WHERE id=?', [v.first_id]);
    if (f1 && (f1.code !== r.code || v.n > 1)) rows.push(['Antigüedad de la obra', `Primer registro: ${utcMin(f1.registered_at)} (${f1.code}) · ${v.n} ${v.n === 1 ? 'versión registrada' : 'versiones registradas'}`]);
  }
  if (r.ev_at) rows.push(['Cuenta que registró', `Correo verificado el ${utcMin(r.ev_at).slice(0, 10)} · cuenta creada el ${utcMin(r.acct_at).slice(0, 10)}`]);
  const bits = [];
  const [[d]] = await db.query('SELECT COUNT(*) n, MAX(x.signed_at) at FROM author_declarations x WHERE x.work_id=?', [r.work_id]);
  if (d.n) bits.push(`declaración de autoría sellada (${utcMin(d.at)})`);
  const [[p]] = await db.query('SELECT COUNT(*) n, MIN(g.registered_at) at FROM work_process w JOIN registrations g ON g.id=w.registration_id WHERE w.work_id=?', [r.work_id]);
  if (p.n) bits.push(`${p.n} ${p.n === 1 ? 'archivo de proceso sellado' : 'archivos de proceso sellados'} (el más antiguo: ${utcMin(p.at)})`);
  const [[dv]] = await db.query('SELECT COUNT(*) n, MIN(g.registered_at) at FROM work_disclosures w JOIN registrations g ON g.id=w.registration_id WHERE w.work_id=?', [r.work_id]);
  if (dv.n) bits.push(`${dv.n} ${dv.n === 1 ? 'registro de divulgación' : 'registros de divulgación'} (el primero: ${utcMin(dv.at)})`);
  if (bits.length) { const t = bits.join(' · '); rows.push(['Evidencia vinculada', t[0].toUpperCase() + t.slice(1) + '. Declarados por el titular; cada uno tiene su propio sello.']); }
  return rows;
}

// Logo del sello que emitió el registro (público, como el certificado): solo si la obra se registró con marca
router.get('/v/:code/marca', wrap(async (req, res) => {
  const [[x]] = await db.query("SELECT r.user_id, w.brand_name, u.brand_v FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id WHERE r.code=?", [String(req.params.code).toUpperCase()]);
  if (!x || !x.brand_name || !x.brand_v) return res.status(404).end();
  try { const o = await r2.getObject('brands/' + Number(x.user_id) + '.png'); res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' }); o.Body.pipe(res); }
  catch { res.status(404).end(); }
}));
router.get('/v/:code', wrap(async (req, res) => {
  const c = await loadCert(req.params.code);
  if (!c) return res.status(404).render('msg', { title: 'No encontrado', text: 'No existe un certificado con ese código.' });
  if (!c.r.is_public) res.setHeader('X-Robots-Tag', 'noindex, nofollow');   // privado: solo con el enlace; público: lo puede indexar Google
  const qr = await QRCode.toDataURL(`${res.locals.BASE_URL}/v/${c.r.code}`, { margin: 1, width: 180 });
  res.render('certificate', { ...c, qr, embed: req.query.embed === '1', title: c.r.is_public ? `${c.r.title} | ${c.r.author}` : 'Certificado ' + c.r.code, ogImage: `/v/${c.r.code}/og.png`,
    ogDesc: c.r.is_public
      ? `${c.r.author} registró «${c.r.title}» en ${res.locals.S.site_name}${c.r.description ? ': ' + String(c.r.description).replace(/\s+/g, ' ').slice(0, 110) : ''}. Registro de autoría con huella digital SHA-256 y sello de tiempo, verificable. Fecha: ${new Date(c.r.registered_at).toISOString().slice(0, 10)}.`.slice(0, 300)
      : `Obra registrada: «${c.r.title}», de ${c.r.author}. Fecha de registro: ${new Date(c.r.registered_at).toISOString().slice(0, 10)}. Verifica este certificado.` });
}));


// Imagen de vista previa para redes (Open Graph)
router.get('/v/:code/og.png', rate('pdf', 60), wrap(async (req, res) => {
  const [[r]] = await db.query('SELECT r.code, r.registered_at, w.title, w.type, COALESCE(NULLIF(w.author_role, ""), NULLIF(u.author_role, "")) AS author_role, COALESCE(NULLIF(w.author_name, ""), u.name) AS author FROM registrations r JOIN works w ON w.id=r.work_id JOIN users u ON u.id=r.user_id WHERE r.code=?', [String(req.params.code).toUpperCase()]);
  if (!r) return res.sendStatus(404);
  try { const buf = await require('../lib/og').certImage(res.locals.S, r); res.set('Cache-Control', 'public, max-age=86400').type('image/png').send(buf); }
  catch (e) { console.warn('og falló:', e.message); res.redirect(302, '/v/' + r.code + '/insignia.svg'); }
}));

// Insignia para incrustar en el sitio del autor: "Registrado en …" con enlace al certificado
router.get('/v/:code/insignia.svg', wrap(async (req, res) => {
  const [[r]] = await db.query('SELECT registered_at FROM registrations WHERE code=?', [String(req.params.code).toUpperCase()]);
  if (!r) return res.sendStatus(404);
  const S = res.locals.S; const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const acc = /^#[0-9a-f]{6}$/i.test(S.accent || '') ? S.accent : '#1ed760';
  const t1 = 'Registrado en ' + (S.site_name || 'Autoría'); const t2 = new Date(r.registered_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const w = Math.max(168, Math.round(46 + Math.max(t1.length * 6.9, t2.length * 5.6) + 12));
  res.set('Cache-Control', 'public, max-age=3600').type('image/svg+xml').send(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="40" viewBox="0 0 ${w} 40" role="img" aria-label="${esc(t1)} · ${esc(t2)}"><rect width="${w}" height="40" rx="6" fill="#000"/><rect x="6" y="6" width="28" height="28" rx="5" fill="${acc}"/><path d="M20 11 L28 14 V21 C28 26 24.5 29.5 20 31 C15.5 29.5 12 26 12 21 V14 Z" fill="none" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/><path d="M16.5 20.5 L19 23 L24 17.5" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><text x="42" y="17" font-family="Arial,Helvetica,sans-serif" font-size="11.5" font-weight="700" fill="#fff">${esc(t1)}</text><text x="42" y="30" font-family="Arial,Helvetica,sans-serif" font-size="10" fill="#9a9a9a">${esc(t2)} · Ver certificado</text></svg>`);
}));

router.get('/v/:code/pdf', rate('pdf', 20), wrap(async (req, res) => {
  const c = await loadCert(req.params.code);
  if (!c) return res.status(404).render('msg', { title: 'No encontrado', text: 'No existe un certificado con ese código.' });
  if (req.session && req.session.user && Number(req.session.user.id) === Number(c.r.user_id)) audit(req, 'pdf', c.r.code).catch(() => {});
  await certificatePdf(res, { ...c, full: c.r.full, papel: ['carta', 'oficio', 'a4'].includes(req.query.tam) ? req.query.tam : 'carta', url: `${res.locals.BASE_URL}/v/${c.r.code}`, S: res.locals.S });
}));

// Prueba OpenTimestamps (.ots) del hash del registro: se verifica con `ots verify -d <entry_hash> archivo.ots`
const needFull = async (code, res) => {
  const [[x]] = await db.query('SELECT user_id, completa FROM registrations WHERE code=?', [String(code).toUpperCase()]);
  if (x && !x.completa && !(await planFor(x.user_id)).evidencia) { res.status(403).render('msg', { title: 'Descarga no disponible', text: 'Este registro se hizo con el plan gratuito: la descarga de sellos externos y el paquete de evidencia son del titular con un plan de pago.' }); return false; }
  return true;
};
router.get('/v/:code/ots', wrap(async (req, res) => {
  if (!(await needFull(req.params.code, res))) return;
  const [[r]] = await db.query('SELECT code, entry_hash, ots FROM registrations WHERE code=?', [String(req.params.code).toUpperCase()]);
  if (!r || !r.ots) return res.status(404).render('msg', { title: 'Aún no disponible', text: 'El sello externo de este registro todavía se está generando. Vuelve en unos minutos.' });
  res.set({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${r.code}.ots"` }).send(r.ots);
}));

// Sello de tiempo RFC 3161 (.tsr): se verifica con `openssl ts -verify -digest <entry_hash> -in archivo.tsr -CAfile <cadena de la TSA>`
router.get('/v/:code/tsr', wrap(async (req, res) => {
  if (!(await needFull(req.params.code, res))) return;
  const [[r]] = await db.query('SELECT code, tsr FROM registrations WHERE code=?', [String(req.params.code).toUpperCase()]);
  if (!r || !r.tsr) return res.status(404).render('msg', { title: 'Aún no disponible', text: 'El sello de tiempo de este registro todavía se está generando. Vuelve en unos minutos.' });
  res.set({ 'Content-Type': 'application/timestamp-reply', 'Content-Disposition': `attachment; filename="${r.code}.tsr"` }).send(r.tsr);
}));

// Paquete de evidencia (solo el titular): datos del registro, declaración y cómo verificar cada sello
// Arma el contenido del paquete (lo usan el JSON y el ZIP) o responde con el error y devuelve null
async function paqueteEvidencia(req, res) {
  const c = await loadCert(req.params.code);
  if (!c || !req.session.user || Number(req.session.user.id) !== Number(c.r.user_id)) { res.status(404).render('msg', { title: 'No encontrado', text: 'No existe ese registro en tu cuenta.' }); return null; }
  const r = c.r; const base = res.locals.BASE_URL;
  if (!r.full) { res.status(403).render('msg', { title: 'Paquete de evidencia', text: 'El paquete de evidencia (con sellos descargables y guía de verificación) está incluido en los planes de pago. Mejora tu plan para descargarlo; lo ya registrado queda disponible al instante.', link: ['/planes', 'Ver planes'] }); return null; }
  const [[x]] = await db.query('SELECT decl_ip, decl_ua FROM registrations WHERE id=?', [r.id]);
  const [log] = await db.query("SELECT action, detail, ip, created_at FROM audit_log WHERE user_id=? AND detail=? ORDER BY id", [r.user_id, r.code]);
  const j = {
    servicio: res.locals.S.site_name, generado_en: new Date().toISOString(), codigo: r.code, verificacion_publica: `${base}/v/${r.code}`,
    obra: { titulo: r.title, tipo: r.type, archivo: r.filename, tamano_bytes: Number(r.size_bytes), sha256: r.file_hash },
    titular: r.author, rol_del_autor: r.author_role || null,
    derechos_declarados: Object.fromEntries(require('../lib/rights').rows(r)), fecha_registro_utc: new Date(r.registered_at).toISOString(),
    libro_encadenado: { hash_anterior: r.prev_hash, hash_registro: r.entry_hash, formula: 'SHA256(hash_anterior|sha256_archivo|id_usuario|fecha_registro_ISO)', integro: c.integrity.ok },
    declaracion_autoria: r.decl_ver ? { version_texto: r.decl_ver, ip: x.decl_ip, navegador: x.decl_ua, fecha_utc: new Date(r.registered_at).toISOString() } : null,
    firma_del_servicio: r.sig ? { algoritmo: 'Ed25519', llave_id: r.sig_kid, llave_publica: `${base}/llave-publica`, mensaje_firmado: signer.regMessage({ code: r.code, entry_hash: r.entry_hash, file_hash: r.file_hash, registered_at: r.registered_at }), firma_base64: r.sig, guia: `${base}/verificacion-tecnica` } : null,
    sello_bitcoin: { estado: r.anchor_status, referencia: r.anchor_ref || null, archivo: r.has_ots ? `${base}/v/${r.code}/ots` : null, verificar: 'ots verify -d <hash_registro> ' + r.code + '.ots' },
    sello_tiempo_rfc3161: r.has_tsr ? { autoridad: r.tsa_name, hora_utc: new Date(r.tsa_time).toISOString(), archivo: `${base}/v/${r.code}/tsr`, verificar: 'openssl ts -verify -digest <hash_registro> -in ' + r.code + '.tsr -CAfile <cadena_de_la_autoridad.pem>' } : null,
    eventos: log.map((e) => ({ accion: e.action, ip: e.ip, fecha_utc: new Date(e.created_at).toISOString() })),
    aviso: 'Constancia técnica de existencia y registro. No reemplaza el registro oficial ante la Dirección Nacional de Derecho de Autor.',
  };
  return { c, j };
}
router.get('/v/:code/evidencia', wrap(async (req, res) => {
  const p = await paqueteEvidencia(req, res); if (!p) return;
  audit(req, 'evidencia', p.c.r.code).catch(() => {});
  res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="evidencia-${p.c.r.code}.json"` }).send(JSON.stringify(p.j, null, 2));
}));
// Mismo paquete en un ZIP con todo lo necesario para verificar sin depender de este sitio: sellos, llave pública, declaración y bitácora selladas, y una guía
router.get('/v/:code/evidencia.zip', rate('pdf', 20), wrap(async (req, res) => {
  const p = await paqueteEvidencia(req, res); if (!p) return;
  const r = p.c.r; const buf = await require('../lib/paquete').zip({ r, j: p.j, base: res.locals.BASE_URL, S: res.locals.S });
  audit(req, 'evidencia_zip', r.code).catch(() => {});
  res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="evidencia-${r.code}.zip"`, 'Cache-Control': 'no-store' }).send(buf);
}));

// Ícono de pestaña: el que sube el administrador, o el escudo de la marca por defecto
router.get('/favicon.ico', wrap(async (req, res) => {
  const v = res.locals.S.favicon || '';
  if (!/^media:[0-9a-f]{32}\.(png|jpe?g|webp|gif|ico)$/.test(v)) return res.redirect('/favicon.svg');
  try {
    const o = await r2.getObject('site/' + v.slice(6));
    res.set({ 'Content-Type': String(o.ContentType || 'image/png'), 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
    o.Body.pipe(res);
  } catch { res.redirect('/favicon.svg'); }
}));
router.get('/favicon.svg', (req, res) => {
  const ac = /^#[0-9a-fA-F]{6}$/.test(res.locals.S.accent) ? res.locals.S.accent : '#1db954';
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=3600').send(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${ac}"/><path d="M32 12l18 7v13c0 11-8 17-18 20-10-3-18-9-18-20V19z" fill="none" stroke="#08331a" stroke-width="4" stroke-linejoin="round"/><path d="M24 32l6 6 11-12" fill="none" stroke="#08331a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
});

// Llave pública con la que el servicio firma cada registro y cada corte del libro
const pubKey = wrap(async (req, res) => { const k = await signer.getKeys(); res.type('text/plain').send(k.pem); });
router.get('/llave-publica', pubKey); router.get('/.well-known/autoria-llave-publica.pem', pubKey);

// Libro público: estado actual y cortes diarios firmados (solo huellas; ningún dato personal)
router.get('/libro', wrap(async (req, res) => {
  const k = await signer.getKeys();
  const [[head]] = await db.query('SELECT entry_hash FROM registrations ORDER BY id DESC LIMIT 1');
  const [[n]] = await db.query('SELECT COUNT(*) c FROM registrations');
  const [cps] = await db.query('SELECT day, entries, head_hash, sig, kid FROM ledger_checkpoints ORDER BY day DESC LIMIT 60');
  res.render('libro', { head: head ? head.entry_hash : null, total: n.c, cps, kid: k.kid, title: 'Libro público de registros' });
}));
router.get('/libro.json', wrap(async (req, res) => {
  const [cps] = await db.query('SELECT day, entries, head_hash, sig, kid FROM ledger_checkpoints ORDER BY day DESC LIMIT 400');
  res.json({ mensaje: 'autoria:corte:v1|<dia>|<registros>|<hash_cabeza>', cortes: cps.map((c) => ({ ...c, day: new Date(c.day).toISOString().slice(0, 10) })) });
}));
router.get('/verificacion-tecnica', wrap(async (req, res) => res.render('tecnica', { title: 'Cómo verificar un registro por tu cuenta' })));

router.get('/api/verificar/:hash', rate('apiver', 60), wrap(async (req, res) => {
  const h = req.params.hash.toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(h)) return res.status(400).json({ error: 'hash inválido' });
  const [rows] = await db.query('SELECT code, registered_at, anchor_status FROM registrations WHERE file_hash=? ORDER BY id', [h]);
  res.json({ hash: h, registrado: rows.length > 0, registros: rows });
}));

// Logo e imagen SEO que sube el administrador (solo claves site/*, solo imágenes)
// SEO de las páginas de wiedmanrecords.com (se edita en Administración → SEO de Wiedman Records). Solo textos e imágenes públicas.
router.get('/api/seo-sitio', wrap(async (req, res) => {
  const S = await require('../lib/settings').all(); const base = res.locals.BASE_URL;
  const abs = (v) => { const u = require('../lib/settings').mediaUrl(String(v || '')); return u.startsWith('/') ? base + u : u; };
  const grupo = (p) => ({ title: S[p + '_title'] || '', description: S[p + '_description'] || '', keywords: S[p + '_keywords'] || '', image: abs(S[p + '_image']) });
  res.set('Cache-Control', 'public, max-age=300'); res.json({ wiedman: grupo('sw'), distribucion: grupo('sd'), radio: grupo('sr') });
}));
router.get(['/media/:name', '/i/:name'], wrap(async (req, res) => {
  if (!/^[0-9a-f]{32}\.(png|jpe?g|webp|gif|ico)$/.test(req.params.name)) return res.sendStatus(404);
  try {
    const o = await r2.getObject('site/' + req.params.name);
    const ct = String(o.ContentType || '');
    if (!/^image\/(png|jpeg|webp|gif|x-icon|vnd\.microsoft\.icon)$/.test(ct)) return res.sendStatus(404);
    res.set({ 'Content-Type': ct, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    o.Body.pipe(res);
  } catch { res.sendStatus(404); }
}));

const SOL = require('../lib/soluciones');
router.get('/para/:slug', wrap(async (req, res) => {
  const s = SOL[req.params.slug]; if (!s) return res.status(404).render('msg', { title: 'No encontrado', text: 'Esa página no existe.' });
  const [plans] = await db.query('SELECT * FROM plans WHERE active=1 ORDER BY sort, price');
  res.render('solucion', { plans, s, SOL, slug: req.params.slug, title: 'Registro para ' + s.name.toLowerCase() });
}));
const PAGS = require('../lib/paginas');
['como-funciona', 'seguridad'].forEach((k) => router.get('/' + k, (req, res) => res.render('info', { pg: PAGS[k], slug: k, title: PAGS[k].title })));
const GUIAS = require('../lib/guias');
router.get('/recursos', (req, res) => res.render('recursos', { GUIAS, title: 'Recursos y guías', ogDesc: 'Guías prácticas para creadores: cómo probar la autoría, qué pruebas guardar y cómo registrar tus obras antes de publicarlas.' }));
router.get('/recursos/:slug', (req, res) => {
  const g = GUIAS[req.params.slug]; if (!g) return res.status(404).render('msg', { title: 'No encontrado', text: 'Esa guía no existe.' });
  res.render('info', { pg: g, slug: req.params.slug, title: g.title, ogDesc: g.desc, mas: Object.entries(GUIAS).filter(([k]) => k !== req.params.slug).slice(0, 4).map(([k, v]) => [k, v.title]) });
});
router.get('/ayuda', wrap(async (req, res) => res.render('ayuda', { title: 'Centro de ayuda' })));
router.get('/api-docs', (req, res) => res.render('apidocs', { title: 'API' }));
const legal = (k, field, ph) => router.get('/' + (k === 'terminos' ? 'terminos' : 'privacidad'), (req, res) => {
  const t = res.locals.S[field] || '';
  if (t && !t.includes('pendiente') && !t.includes('pendientes')) return res.render('texto', { title: PAGS[k].title, body: t });
  let pg = PAGS[k]; const S = res.locals.S;
  if (k === 'privacidad' && S.legal_name) {   // identifica al responsable con los datos del Admin (Ley 1581)
    const datos = [S.legal_name, S.legal_id && 'NIT/CC ' + S.legal_id, S.legal_address, S.support_email && 'correo ' + S.support_email].filter(Boolean).join(' · ');
    pg = { ...pg, sections: pg.sections.map((x) => (x.id === 'responsable' ? { ...x, p: ['El responsable del tratamiento de los datos personales es: ' + datos + '.', 'Puedes contactarlo para cualquier consulta o solicitud sobre tus datos.'] } : x)) };
  }
  res.render('info', { pg, slug: k, title: pg.title });
});
legal('terminos', 'terms_text'); legal('privacidad', 'privacy_text');
router.get('/robots.txt', (req, res) => res.type('text/plain').send(
  `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /panel\nDisallow: /cuenta\nDisallow: /obras/\nDisallow: /registrar\nDisallow: /capturar\nDisallow: /pagar/\nDisallow: /pago/\nDisallow: /api/\nDisallow: /auth/\nDisallow: /webhooks/\n\nSitemap: ${res.locals.BASE_URL}/sitemap.xml\n`));
// Páginas públicas que sí deben aparecer en Google (los certificados individuales /v/... no: son de cada autor)
const lastmod = () => { const fs = require('fs'), path = require('path'); let m = 0;
  for (const d of ['../views', '../lib']) { const dir = path.join(__dirname, d); for (const f of fs.readdirSync(dir)) { try { const t = fs.statSync(path.join(dir, f)).mtimeMs; if (t > m) m = t; } catch { /* ignorar */ } } }
  return new Date(m || Date.now()).toISOString().slice(0, 10); };
// Página pública de un autor o sello: solo lista las obras que su dueño marcó como públicas
const slugOf = (t) => String(t || 'autor').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'autor';
router.get('/autor/:key', wrap(async (req, res) => {
  const id = parseInt(req.params.key, 10);
  const [[u]] = Number.isInteger(id) && id > 0 ? await db.query('SELECT id, name, brand_name, brand_v FROM users WHERE id=? AND disabled=0', [id]) : [[null]];
  const [[c]] = u ? await db.query('SELECT COUNT(*) n FROM works WHERE user_id=? AND is_public=1', [id]) : [[{ n: 0 }]];
  if (!u || !c.n) { res.setHeader('X-Robots-Tag', 'noindex'); return res.status(404).render('msg', { title: 'No encontrado', text: 'Este autor no tiene obras públicas.' }); }
  const nombre = u.brand_name || u.name; const canon = `${id}-${slugOf(nombre)}`;
  if (req.params.key !== canon) return res.redirect(301, '/autor/' + canon);
  const POR = 50; const paginas = Math.max(1, Math.ceil(c.n / POR)); const pg = Math.min(Math.max(1, parseInt(req.query.p, 10) || 1), paginas);
  const [obras] = await db.query(`SELECT r.code, r.registered_at, r.anchor_status, w.title, w.type FROM works w JOIN registrations r ON r.id=(SELECT MIN(id) FROM registrations WHERE work_id=w.id)
      WHERE w.user_id=? AND w.is_public=1 ORDER BY w.id DESC LIMIT ${POR} OFFSET ${(pg - 1) * POR}`, [id]);
  res.render('autor', { nombre, obras, total: c.n, pg, paginas, canon, title: `Obras registradas por ${nombre}`, ogDesc: `${c.n} obras con registro de autoría y sello de tiempo verificable, de ${nombre}.` });
}));

router.get('/sitemap.xml', wrap(async (req, res) => {
  const lm = lastmod();
  const pages = [['/', 1.0, 'weekly'], ['/planes', 0.9, 'weekly'], ['/como-funciona', 0.8, 'monthly'], ['/ejemplo', 0.7, 'monthly'], ['/seguridad', 0.7, 'monthly'],
    ...Object.keys(SOL).map((k) => ['/para/' + k, 0.8, 'monthly']), ['/verificacion-tecnica', 0.6, 'monthly'], ['/libro', 0.5, 'daily'],
    ['/ayuda', 0.6, 'monthly'], ['/recursos', 0.7, 'weekly'], ...Object.keys(GUIAS).map((k) => ['/recursos/' + k, 0.7, 'monthly']), ['/api-docs', 0.5, 'monthly'], ['/terminos', 0.3, 'yearly'], ['/privacidad', 0.3, 'yearly'], ['/crear-cuenta', 0.6, 'monthly']];
  // Obras que sus dueños hicieron públicas (y la página de cada autor): hasta 5.000 certificados, los más recientes primero
  const [pubs] = await db.query('SELECT r.code, r.registered_at FROM works w JOIN registrations r ON r.id=(SELECT MIN(id) FROM registrations WHERE work_id=w.id) WHERE w.is_public=1 ORDER BY w.id DESC LIMIT 5000');
  const [auts] = await db.query('SELECT u.id, COALESCE(u.brand_name, u.name) n FROM users u WHERE u.disabled=0 AND EXISTS (SELECT 1 FROM works w WHERE w.user_id=u.id AND w.is_public=1) LIMIT 2000');
  const day = (d) => new Date(d).toISOString().slice(0, 10);
  const u = pages.map(([p, pr, cf]) => `<url><loc>${res.locals.BASE_URL}${p}</loc><lastmod>${lm}</lastmod><changefreq>${cf}</changefreq><priority>${pr.toFixed(1)}</priority></url>`).join('')
    + auts.map((a) => `<url><loc>${res.locals.BASE_URL}/autor/${a.id}-${slugOf(a.n)}</loc><lastmod>${lm}</lastmod><changefreq>weekly</changefreq><priority>0.6</priority></url>`).join('')
    + pubs.map((x) => `<url><loc>${res.locals.BASE_URL}/v/${x.code}</loc><lastmod>${day(x.registered_at)}</lastmod><changefreq>yearly</changefreq><priority>0.4</priority></url>`).join('');
  res.set('Cache-Control', 'public, max-age=3600').type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${u}</urlset>`);
}));

// ---------- Cuenta ----------
const attempts = new Map();
const limited = (ip) => { const now = Date.now(); const a = (attempts.get(ip) || []).filter((t) => now - t < 60000); if (a.length) attempts.set(ip, a); else attempts.delete(ip); return a.length >= 8; };   // sin entradas vacías: el mapa no crece con cada IP que pasa

router.get('/entrar', (req, res) => res.render('login', { error: null, mode: 'login', title: 'Entrar', modal: req.query.modal === '1' }));
router.get('/crear-cuenta', (req, res) => res.render('login', { error: null, mode: 'signup', title: 'Crear cuenta', modal: req.query.modal === '1' }));

router.post('/entrar', wrap(async (req, res) => {
  if (limited(req.ip)) return res.status(429).render('login', { error: 'Demasiados intentos. Espera un minuto.', mode: 'login' });
  const [[u]] = await db.query('SELECT * FROM users WHERE email=?', [(req.body.email || '').toLowerCase().trim()]);
  if (!u || u.disabled || !(await bcrypt.compare(req.body.password || '', u.password_hash))) {
    attempts.set(req.ip, [...(attempts.get(req.ip) || []), Date.now()]);
    return res.status(401).render('login', { error: u?.disabled ? 'Cuenta desactivada.' : 'Correo o contraseña incorrectos.', mode: 'login' });
  }
  await setUser(req, { id: u.id, name: u.name, email: u.email, is_admin: !!u.is_admin });
  await audit(req, 'login'); res.redirect(u.is_admin && req.query.admin ? '/admin' : '/panel');
}));

router.post('/crear-cuenta', rate('signup', 10), wrap(async (req, res) => {
  const { name = '', email = '', password = '' } = req.body;
  if (req.body.acepto !== '1') return res.status(400).render('login', { error: 'Debes aceptar los Términos y la Política de Privacidad.', mode: 'signup' });
  if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8)
    return res.status(400).render('login', { error: 'Nombre, correo válido y contraseña de 8+ caracteres.', mode: 'signup' });
  try {
    const [r] = await db.query('INSERT INTO users (email,name,password_hash,terms_ver,terms_at,terms_ip) VALUES (?,?,?,?,UTC_TIMESTAMP(),?)',
      [email.toLowerCase().trim(), name.trim().slice(0, 120), await bcrypt.hash(password, 11), DECL_VER, req.ip]);
    await setUser(req, { id: r.insertId, name: name.trim(), email: email.toLowerCase().trim(), is_admin: false });
    await audit(req, 'signup');
    mail.sendVerify(res.locals.S, res.locals.BASE_URL, { id: r.insertId, name: name.trim(), email: email.toLowerCase().trim() }).catch(() => {});
    res.redirect('/panel');
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).render('login', { error: 'Ese correo ya tiene cuenta.', mode: 'signup' });
    throw e;
  }
}));

// ---------- Acceso con Google (OAuth 2.0, flujo de código) ----------
const crypto = require('crypto');
router.get('/auth/google', wrap(async (req, res) => {
  const S = res.locals.S;
  if (S.google_enabled !== '1' || !S.google_client_id || !S.google_client_secret) return res.status(404).render('msg', { title: 'No disponible', text: 'El acceso con Google no está activado.' });
  req.session.gstate = crypto.randomBytes(16).toString('hex');
  const q = new URLSearchParams({ client_id: S.google_client_id, redirect_uri: res.locals.BASE_URL + '/auth/google/callback', response_type: 'code', scope: 'openid email profile', state: req.session.gstate, prompt: 'select_account' });
  res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}));
router.get('/auth/google/callback', wrap(async (req, res) => {
  const S = res.locals.S; const fail = (m) => res.status(400).render('login', { error: m, mode: 'login', title: 'Entrar' });
  if (!req.query.code || !req.query.state || req.query.state !== req.session.gstate) return fail('No se pudo validar el acceso con Google. Inténtalo de nuevo.');
  delete req.session.gstate;
  const tr = await fetch('https://oauth2.googleapis.com/token', { signal: AbortSignal.timeout(15000), method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: req.query.code, client_id: S.google_client_id, client_secret: S.google_client_secret, redirect_uri: res.locals.BASE_URL + '/auth/google/callback', grant_type: 'authorization_code' }) });
  const tok = await tr.json().catch(() => ({}));
  if (!tok.access_token) return fail('Google rechazó el acceso. Revisa la configuración.');
  const ir = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { signal: AbortSignal.timeout(15000), headers: { authorization: 'Bearer ' + tok.access_token } });
  const info = await ir.json().catch(() => ({}));
  if (!info.email || !info.email_verified) return fail('Tu cuenta de Google no tiene un correo verificado.');
  const email = String(info.email).toLowerCase();
  let [[u]] = await db.query('SELECT * FROM users WHERE email=?', [email]);
  if (u && u.disabled) return fail('Cuenta desactivada.');
  if (u && !u.email_verified_at) await db.query('UPDATE users SET email_verified_at=UTC_TIMESTAMP() WHERE id=?', [u.id]);
  if (u) await require('../lib/beneficios').aplicarPendientes(u.id).catch(() => {});
  if (!u) {
    const [r] = await db.query('INSERT INTO users (email,name,password_hash,terms_ver,terms_at,terms_ip) VALUES (?,?,?,?,UTC_TIMESTAMP(),?)', [email, String(info.name || email.split('@')[0]).slice(0, 120), await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 11), DECL_VER + '-google', req.ip]);
    await db.query('UPDATE users SET email_verified_at=UTC_TIMESTAMP() WHERE id=?', [r.insertId]);
    await require('../lib/beneficios').aplicarPendientes(r.insertId).catch(() => {});
    u = { id: r.insertId, name: info.name || email.split('@')[0], email, is_admin: 0 }; await audit(req, 'signup');
  }
  await setUser(req, { id: u.id, name: u.name, email: u.email, is_admin: !!u.is_admin });
  await audit(req, 'login_google'); res.redirect('/panel');
}));

// ---------- Verificación de correo y recuperación de contraseña ----------
router.get('/verificar', wrap(async (req, res) => {
  const uid = await mail.useToken(req.query.t, 'verify');
  if (!uid) return res.status(400).render('msg', { title: 'Enlace no válido', text: 'Este enlace ya se usó o venció. Inicia sesión y pide uno nuevo desde tu panel.', link: ['/panel', 'Ir a mi panel'] });
  await db.query('UPDATE users SET email_verified_at=UTC_TIMESTAMP() WHERE id=? AND email_verified_at IS NULL', [uid]);
  await require('../lib/beneficios').aplicarPendientes(uid).catch(() => {});
  res.render('msg', { title: 'Correo confirmado', text: 'Listo, tu correo quedó verificado.', link: ['/panel', 'Ir a mi panel'] });
}));
router.post('/reenviar-verificacion', wrap(async (req, res) => {
  if (!req.session.user) return res.redirect('/entrar');
  if (limited(req.ip)) return res.status(429).render('msg', { title: 'Espera un momento', text: 'Demasiados intentos. Prueba en un minuto.' });
  attempts.set(req.ip, [...(attempts.get(req.ip) || []), Date.now()]);
  const [[u]] = await db.query('SELECT id,name,email,email_verified_at FROM users WHERE id=?', [req.session.user.id]);
  if (u && !u.email_verified_at) await mail.sendVerify(res.locals.S, res.locals.BASE_URL, u);
  res.render('msg', { title: 'Revisa tu correo', text: mail.enabled() ? 'Te enviamos un enlace para confirmar tu correo. Revisa también la carpeta de spam.' : 'El envío de correos aún no está activado en este sitio.', link: ['/panel', 'Volver al panel'] });
}));
router.get('/recuperar', (req, res) => res.render('recuperar', { mode: 'pedir', sent: false, error: null, title: 'Recuperar contraseña' }));
router.post('/recuperar', wrap(async (req, res) => {
  if (limited(req.ip)) return res.status(429).render('recuperar', { mode: 'pedir', sent: false, error: 'Demasiados intentos. Espera un minuto.', title: 'Recuperar contraseña' });
  attempts.set(req.ip, [...(attempts.get(req.ip) || []), Date.now()]);
  const [[u]] = await db.query('SELECT id,name,email,disabled FROM users WHERE email=?', [(req.body.email || '').toLowerCase().trim()]);
  if (u && !u.disabled) mail.sendReset(res.locals.S, res.locals.BASE_URL, u).catch(() => {});
  res.render('recuperar', { mode: 'pedir', sent: true, error: null, title: 'Recuperar contraseña' }); // misma respuesta exista o no el correo
}));
router.get('/restablecer', wrap(async (req, res) => {
  const h = require('crypto').createHash('sha256').update(String(req.query.t || '')).digest('hex');
  const [[t]] = await db.query("SELECT id FROM auth_tokens WHERE token_hash=? AND kind='reset' AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()", [h]);
  if (!t) return res.status(400).render('msg', { title: 'Enlace no válido', text: 'Este enlace ya se usó o venció. Pide uno nuevo.', link: ['/recuperar', 'Pedir otro enlace'] });
  res.render('recuperar', { mode: 'nueva', token: req.query.t, sent: false, error: null, title: 'Nueva contraseña' });
}));
router.post('/restablecer', wrap(async (req, res) => {
  const pw = req.body.password || '';
  if (pw.length < 8) return res.status(400).render('recuperar', { mode: 'nueva', token: req.body.t, sent: false, error: 'La contraseña debe tener 8 caracteres o más.', title: 'Nueva contraseña' });
  const uid = await mail.useToken(req.body.t, 'reset');
  if (!uid) return res.status(400).render('msg', { title: 'Enlace no válido', text: 'Este enlace ya se usó o venció. Pide uno nuevo.', link: ['/recuperar', 'Pedir otro enlace'] });
  await db.query('UPDATE users SET password_hash=?, email_verified_at=COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id=?', [await bcrypt.hash(pw, 11), uid]);
  req.session.user = null; await killSessions(uid);   // cualquier sesión abierta (por ejemplo una robada) deja de valer
  res.render('msg', { title: 'Contraseña actualizada', text: 'Ya puedes entrar con tu nueva contraseña.', link: ['/entrar', 'Entrar'] });
}));
router.post('/salir', (req, res) => req.session.destroy(() => res.redirect('/')));

module.exports = router;
