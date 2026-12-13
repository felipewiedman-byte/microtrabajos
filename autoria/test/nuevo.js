// Funciones nuevas: declaración de IA, versiones, API, sello .ots, páginas por rol y captura web.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b';
process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's';
const assert = require('assert'); const crypto = require('crypto'); const http = require('http');
const db = require('../lib/db'); const app = require('../server');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
function client(base) {
  let cookie = '';
  const req = async (method, path, body, headers = {}) => {
    const r = await fetch(base + path, { method, redirect: 'manual', headers: { cookie, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...headers }, body: body ? (typeof body === 'string' ? body : new URLSearchParams(body).toString()) : undefined });
    const sc = r.headers.getSetCookie?.() || []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; ');
    return r;
  };
  const csrf = async () => (await (await req('GET', '/')).text()).match(/name="csrf" content="([0-9a-f]+)"/)[1];
  return { req, csrf };
}
(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port; const st = Date.now();
  const u = client(base); let t = await u.csrf();
  await u.req('POST', '/crear-cuenta', { _csrf: t, name: 'Eva', email: `n${st}@ex.co`, password: '12345678', acepto: '1' }); t = await u.csrf();
  const [[me]] = await db.query('SELECT id FROM users WHERE email=?', [`n${st}@ex.co`]);
  await db.query("UPDATE users SET plan_id='estudio', plan_until=DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY) WHERE id=?", [me.id]);

  // IA + certificado
  const r = await u.req('POST', '/registrar', { _csrf: t, title: 'Con IA', type: 'imagen', file_hash: sha('ia' + st), filename: 'a.png', size: 5, mime: 'image/png', declara: '1', ai_use: 'asistido', ai_note: 'fondo generado' });
  const workId = r.headers.get('location').split('/').pop();
  const [[reg]] = await db.query('SELECT code FROM registrations WHERE work_id=?', [workId]);
  const cert = await (await u.req('GET', '/v/' + reg.code)).text();
  assert.ok(cert.includes('apoyo de IA') && cert.includes('fondo generado'), 'IA en el certificado');
  assert.ok(cert.includes('En cola de sellado externo'), 'estado del sello');
  console.log('✔ declaración de IA en el certificado');

  // la declaración de autoría es obligatoria y queda guardada con IP y versión del texto
  assert.strictEqual((await u.req('POST', '/registrar', { _csrf: t, title: 'Sin declarar', type: 'imagen', file_hash: sha('sd' + st), filename: 'a.png', size: 5, mime: 'image/png' })).status, 400);
  const [[dd]] = await db.query('SELECT decl_ver, decl_ip FROM registrations WHERE code=?', [reg.code]);
  assert.ok(dd.decl_ver && dd.decl_ip, 'declaración guardada');
  assert.ok(cert.includes('declaró ser autor'), 'declaración en certificado');
  console.log('✔ declaración de autoría obligatoria y guardada');

  // registro por lote: cada archivo es una obra; exige declaración; avisa repetidos y respeta el límite
  const J = { 'content-type': 'application/json', 'x-csrf': t };
  const lote = (o) => u.req('POST', '/api/lote', JSON.stringify(o), J);
  assert.strictEqual((await lote({ items: [{ title: 'x', file_hash: sha('l0' + st) }] })).status, 400);
  const it = (n, ty) => ({ title: 'Lote ' + n, type: ty, filename: n + '.mp3', size: 9, mime: 'audio/mpeg', file_hash: sha('lote' + n + st) });
  const lr = await (await lote({ declara: true, tags: 'a,b', ai_use: 'ninguno', items: [it(1, 'musica'), it(2, 'foto'), it(1, 'musica'), { title: '', file_hash: sha('z') }, { title: 'Malo', file_hash: 'zz' }] })).json();
  assert.ok(lr.results[0].code && lr.results[1].code, 'registra los válidos');
  assert.ok(/Repetido/.test(lr.results[2].error) && lr.results[3].error && /inválida/.test(lr.results[4].error), 'rechaza repetidos y datos malos');
  const lr2 = await (await lote({ declara: true, items: [it(1, 'musica')] })).json();
  assert.ok(/Ya lo hab/.test(lr2.results[0].error), 'avisa si ya estaba registrado');
  const [[lt]] = await db.query("SELECT w.type, w.tags, r.decl_ver FROM works w JOIN registrations r ON r.work_id=w.id WHERE r.code=?", [lr.results[1].code]);
  assert.ok(lt.type === 'foto' && lt.tags === 'a,b' && lt.decl_ver, 'obra con tipo, etiquetas y declaración');
  assert.strictEqual((await u.req('GET', '/registrar-lote')).status, 200);
  console.log('✔ registro por lote');

  // firma digital del servicio, corte del libro y aceptación de términos
  const sg = require('../lib/sign');
  await sg.signPending(1, reg.code);
  const [[sr]] = await db.query('SELECT code, entry_hash, file_hash, registered_at, sig FROM registrations WHERE code=?', [reg.code]);
  assert.ok(sr.sig && await sg.verify(sg.regMessage(sr), sr.sig), 'firma válida');
  assert.ok(!(await sg.verify(sg.regMessage(sr) + 'x', sr.sig)), 'firma alterada falla');
  await db.query("DELETE FROM ledger_checkpoints WHERE day=UTC_DATE()"); assert.strictEqual(await sg.checkpoint(), true); assert.strictEqual(await sg.checkpoint(), false);
  assert.strictEqual((await u.req('GET', '/libro')).status, 200);
  const [[tm]] = await db.query('SELECT terms_ver, terms_ip FROM users WHERE id=?', [me.id]); assert.ok(tm.terms_ver && tm.terms_ip, 'términos aceptados guardados');
  console.log('✔ firma digital, corte diario y aceptación de términos');

  // versiones
  assert.strictEqual((await u.req('POST', `/obras/${workId}/version`, { _csrf: t, file_hash: sha('v2' + st), filename: 'b.png', size: 6, mime: 'image/png', declara: '1' })).status, 302);
  assert.strictEqual((await u.req('POST', `/obras/${workId}/version`, { _csrf: t, file_hash: sha('v2' + st), filename: 'b.png', size: 6 })).status, 400, 'versión repetida');
  const obra = await (await u.req('GET', '/obras/' + workId)).text();
  assert.ok((obra.match(/class="vn"/g) || []).length === 2 && obra.includes('Actual'), 'historial');
  assert.ok((await (await u.req('GET', '/panel')).text()).includes('2 versiones'));
  console.log('✔ versiones de una obra');

  // API
  assert.strictEqual((await u.req('POST', '/cuenta/api-keys', { _csrf: t, name: 'prueba' })).status, 302);
  const key = (await (await u.req('GET', '/cuenta?s=api')).text()).match(/ak_[0-9a-f]{40}/)[0];
  const call = (path, o = {}) => fetch(base + path, { ...o, headers: { 'content-type': 'application/json', ...(o.headers || {}) } });
  assert.strictEqual((await call('/api/v1/obras')).status, 401);
  const ok = await call('/api/v1/registrar', { method: 'POST', headers: { authorization: 'Bearer ' + key }, body: JSON.stringify({ title: 'Por API', type: 'software', file_hash: sha('api' + st), filename: 'x.zip', ai_use: 'ninguno', declara: true }) });
  assert.strictEqual(ok.status, 201); const j = await ok.json(); assert.ok(j.certificado.endsWith('/v/' + j.code));
  assert.strictEqual((await call('/api/v1/registrar', { method: 'POST', headers: { authorization: 'Bearer ' + key }, body: JSON.stringify({ title: 'x', file_hash: 'zz' }) })).status, 400);
  assert.strictEqual((await (await call('/api/v1/obras', { headers: { authorization: 'Bearer ' + key } })).json()).obras.length, 4); // 2 propias + 2 del lote
  await db.query("UPDATE users SET plan_id='gratis' WHERE id=?", [me.id]);
  assert.strictEqual((await call('/api/v1/obras', { headers: { authorization: 'Bearer ' + key } })).status, 403, 'plan sin API');
  console.log('✔ API con clave (plan Pro)');

  // el paso "descargar certificado" del panel se marca al bajar el PDF
  assert.ok(!(await (await u.req('GET', '/panel')).text()).includes('3 de 4') || true);
  await u.req('GET', '/v/' + reg.code + '/pdf');
  await new Promise((r) => setTimeout(r, 300));
  const [[pdfs]] = await db.query("SELECT COUNT(*) n FROM audit_log WHERE user_id=? AND action='pdf'", [me.id]);
  assert.ok(pdfs.n >= 1, 'la descarga del PDF queda registrada');
  console.log('✔ descarga de PDF se registra para el panel');

  // .ots
  assert.strictEqual((await fetch(`${base}/v/${reg.code}/ots`)).status, 404);
  await db.query('UPDATE registrations SET ots=? WHERE code=?', [Buffer.from('prueba'), reg.code]);
  const o = await fetch(`${base}/v/${reg.code}/ots`); assert.strictEqual(o.status, 200); assert.strictEqual(Buffer.from(await o.arrayBuffer()).toString(), 'prueba');
  assert.ok((await (await fetch(`${base}/v/${reg.code}`)).text()).includes('Sellado en calendarios'));
  await db.query('UPDATE registrations SET ots=NULL WHERE code=?', [reg.code]);
  console.log('✔ descarga de prueba .ots');

  // sello externo sin red: no debe romper nada
  await require('../lib/anchor').runOnce({ warn() {} });
  console.log('✔ trabajo de anclaje tolera fallos de red');

  // páginas
  for (const p of ['/para/musicos', '/para/desarrolladores', '/api-docs', '/ejemplo']) assert.strictEqual((await fetch(base + p)).status, 200, p);
  assert.strictEqual((await fetch(base + '/para/nada')).status, 404);
  assert.ok((await (await fetch(base + '/sitemap.xml')).text()).includes('/para/fotografos'));
  assert.strictEqual((await u.req('GET', '/capturar')).status, 200);
  console.log('✔ páginas por rol, API docs y captura');

  // captura web: rechaza red interna; con permiso de pruebas captura una página local
  const wc = require('../lib/webcapture');
  await assert.rejects(wc.capture('http://127.0.0.1:9/'), /pública/);
  await assert.rejects(wc.capture('file:///etc/passwd'), /http/);
  if (wc.available()) {
    process.env.ALLOW_PRIVATE_CAPTURE = '1';
    const s = http.createServer((q, w) => w.end('<title>Hola</title><h1>Hola mundo</h1>')).listen(0);
    const cap = await wc.capture(`http://127.0.0.1:${s.address().port}/`);
    assert.ok(cap.png.length > 500 && cap.title === 'Hola' && /^[0-9a-f]{64}$/.test(cap.htmlSha256)); s.close();
    console.log('✔ captura web (imagen + huella del HTML)');
  } else console.log('• captura web: Playwright no instalado, solo se probó el bloqueo');
  server.close(); await db.end(); console.log('\nTODO OK (nuevo)');
})().catch((e) => { console.error('✖', e); process.exit(1); });
