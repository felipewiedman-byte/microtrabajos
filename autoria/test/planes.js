// Cada beneficio de pago debe estar bloqueado en el plan que no lo incluye, y disponible en el que sí.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b';
process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's'; process.env.BASE_URL = 'http://localhost';
const assert = require('assert'); const crypto = require('crypto'); const zlib = require('zlib');
const db = require('../lib/db'); const app = require('../server'); const webcap = require('../lib/webcapture');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
function client(base) {
  let cookie = '';
  const req = async (method, path, body, headers = {}) => {
    const r = await fetch(base + path, { method, redirect: 'manual', headers: { cookie, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...headers }, body: body ? new URLSearchParams(body).toString() : undefined });
    const sc = r.headers.getSetCookie?.() || []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; '); return r;
  };
  return { req, csrf: async () => (await (await req('GET', '/')).text()).match(/name="csrf" content="([0-9a-f]+)"/)[1] };
}
// Texto de las páginas del PDF: los flujos vienen comprimidos y el texto en hexadecimal, partido por ajustes de espaciado
const pdfText = (buf) => { let raw = ''; const s = buf.toString('latin1'); const re = /stream\r?\n/g; let m;
  while ((m = re.exec(s))) { const end = s.indexOf('endstream', re.lastIndex); try { raw += zlib.inflateSync(Buffer.from(s.slice(re.lastIndex, end), 'latin1')).toString('latin1'); } catch { /* no comprimido */ } }
  return [...raw.matchAll(/\[([^\]]*)\]\s*TJ/g)].map((x) => [...x[1].matchAll(/<([0-9a-f]*)>/g)].map((h) => Buffer.from(h[1], 'hex').toString('latin1')).join('')).join('\n'); };
(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port; const st = Date.now();
  // Estado de planes conocido (los otros tests editan precios y límites)
  await db.query("UPDATE plans SET registros_mes=2, storage_mb=0, max_file_mb=0, coautores=0, licencias=0, api=0, evidencia=0, captura_mes=0, lote=0, active=1 WHERE id='gratis'");
  await db.query("UPDATE plans SET registros_mes=30, storage_mb=2048, max_file_mb=100, coautores=0, licencias=0, api=0, evidencia=1, captura_mes=5, lote=0, active=1 WHERE id='creador'");
  await db.query("UPDATE plans SET registros_mes=150, storage_mb=20480, max_file_mb=250, coautores=1, licencias=1, api=0, evidencia=1, captura_mes=30, lote=1, active=1 WHERE id='pro'");
  await db.query("UPDATE plans SET registros_mes=600, storage_mb=102400, max_file_mb=500, coautores=1, licencias=1, api=1, evidencia=1, captura_mes=150, lote=1, active=1 WHERE id='estudio'");
  const c = client(base); let t = await c.csrf(); const email = `pl${st}@ex.co`;
  await c.req('POST', '/crear-cuenta', { _csrf: t, name: 'Plan Test', email, password: '12345678', acepto: '1' }); t = await c.csrf();
  const [[me]] = await db.query('SELECT id FROM users WHERE email=?', [email]);
  const setPlan = (id, until = 'DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY)') => db.query(`UPDATE users SET plan_id=?, plan_until=${until} WHERE id=?`, [id, me.id]);
  const reg = async (n) => { const r = await c.req('POST', '/registrar', { _csrf: t, title: 'Obra ' + n, type: 'musica', file_hash: sha('pl' + st + n), filename: 'a.wav', size: 10, mime: 'audio/wav', declara: '1' }); assert.strictEqual(r.status, 302, 'registro ' + n);
    const [[x]] = await db.query('SELECT code FROM registrations WHERE user_id=? ORDER BY id DESC LIMIT 1', [me.id]); return x.code; };
  const get = async (path) => c.req('GET', path);

  // ---- GRATIS ----
  const c1 = await reg(1);
  await db.query("UPDATE registrations SET ots='x', tsr='x', tsa_name='T', tsa_time=UTC_TIMESTAMP() WHERE code=?", [c1]);   // simula que los sellos ya existen
  assert.strictEqual((await get(`/v/${c1}/ots`)).status, 403, 'gratis: no descarga .ots');
  assert.strictEqual((await get(`/v/${c1}/tsr`)).status, 403, 'gratis: no descarga .tsr');
  assert.strictEqual((await get(`/v/${c1}/evidencia`)).status, 403, 'gratis: sin paquete de evidencia');
  const html1 = await (await get('/v/' + c1)).text(); assert.ok(!html1.includes('/ots"') && !html1.includes('/tsr"'), 'gratis: el certificado no ofrece los sellos');
  assert.ok(pdfText(Buffer.from(await (await get(`/v/${c1}/pdf`)).arrayBuffer())).includes('PLAN GRATUITO'), 'gratis: PDF con marca de agua');
  assert.strictEqual((await get('/registrar-lote')).status, 403, 'gratis: sin lote');
  assert.strictEqual((await c.req('POST', '/api/lote', null, { 'x-csrf': t, 'content-type': 'application/json' })).status, 403, 'gratis: API de lote cerrada');
  console.log('✔ gratis: PDF con marca de agua, sin sellos descargables, sin evidencia, sin lote');

  // ---- CREADOR: evidencia completa, sin coautores/licencias/lote/API ----
  await setPlan('creador');
  assert.strictEqual((await get(`/v/${c1}/ots`)).status, 200, 'creador: descarga .ots (también de registros anteriores)');
  assert.strictEqual((await get(`/v/${c1}/evidencia`)).status, 200, 'creador: paquete de evidencia');
  assert.ok(!pdfText(Buffer.from(await (await get(`/v/${c1}/pdf`)).arrayBuffer())).includes('PLAN GRATUITO'), 'creador: PDF limpio');
  const c2 = await reg(2); await db.query("UPDATE registrations SET ots='x' WHERE code=?", [c2]); const [[r2]] = await db.query('SELECT completa FROM registrations WHERE code=?', [c2]); assert.strictEqual(r2.completa, 1, 'se registra como evidencia completa');
  const [[w]] = await db.query('SELECT work_id FROM registrations WHERE code=?', [c2]);
  assert.strictEqual((await c.req('POST', `/obras/${w.work_id}/coautores`, { _csrf: t, name: 'X', percent: '10' })).status, 403, 'creador: sin coautores');
  assert.strictEqual((await c.req('POST', `/obras/${w.work_id}/licencia`, { _csrf: t, kind: 'cc-by' })).status, 403, 'creador: sin licencias');
  assert.strictEqual((await get('/registrar-lote')).status, 403, 'creador: sin lote');
  assert.strictEqual((await c.req('POST', '/cuenta/api-keys', { _csrf: t, name: 'k' })).status, 403, 'creador: sin API');
  console.log('✔ creador: evidencia completa; sin coautores, licencias, lote ni API');

  // ---- Captura web: cupo mensual ----
  webcap.available = () => true;
  const cap = async () => (await (await c.req('POST', '/capturar', { _csrf: t, url: 'https://example.com' })).text());
  for (let i = 0; i < 5; i++) await db.query("INSERT INTO audit_log (user_id, action) VALUES (?, 'capture')", [me.id]);
  assert.ok((await cap()).includes('Usaste las 5 capturas'), 'creador: cupo de 5 capturas al mes');
  await setPlan('gratis'); assert.ok((await cap()).includes('incluida en los planes de pago'), 'gratis: sin captura');
  await db.query("DELETE FROM audit_log WHERE user_id=? AND action='capture'", [me.id]);
  console.log('✔ captura web: sin plan no hay; con plan, cupo mensual');

  // ---- PRO: coautores, licencias, lote; sin API ----
  await setPlan('pro');
  assert.strictEqual((await c.req('POST', `/obras/${w.work_id}/coautores`, { _csrf: t, name: 'X', percent: '10' })).status, 302, 'pro: coautores');
  assert.strictEqual((await c.req('POST', `/obras/${w.work_id}/licencia`, { _csrf: t, kind: 'cc-by' })).status, 302, 'pro: licencias');
  assert.strictEqual((await get('/registrar-lote')).status, 200, 'pro: lote');
  assert.strictEqual((await c.req('POST', '/cuenta/api-keys', { _csrf: t, name: 'k' })).status, 403, 'pro: sin API');
  await setPlan('estudio'); assert.strictEqual((await c.req('POST', '/cuenta/api-keys', { _csrf: t, name: 'k' })).status, 302, 'estudio: API');
  console.log('✔ pro: coautores, licencias y lote; API solo en estudio');

  // ---- Plan vencido: lo registrado con evidencia completa no se degrada; lo hecho en gratis vuelve a marca de agua ----
  await setPlan('estudio', "UTC_TIMESTAMP() - INTERVAL 1 DAY");
  assert.strictEqual((await get(`/v/${c2}/ots`)).status, 200, 'registro hecho con plan de pago sigue completo al vencer');
  assert.ok(!pdfText(Buffer.from(await (await get(`/v/${c2}/pdf`)).arrayBuffer())).includes('PLAN GRATUITO'));
  assert.strictEqual((await get(`/v/${c1}/ots`)).status, 403, 'registro hecho en gratis vuelve a limitado');
  console.log('✔ plan vencido: lo pagado no se degrada');
  server.close(); await db.end(); console.log('\nTODO OK (planes)');
})().catch((e) => { console.error('✖', e); process.exit(1); });
