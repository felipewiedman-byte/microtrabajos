// Evidencia de proceso, registro de divulgación y guía: se sellan, no desplazan al archivo original como "actual", entran al ZIP y respetan al titular.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b'; process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's';
const assert = require('assert'); const crypto = require('crypto'); const zlib = require('zlib');
const db = require('../lib/db'); const app = require('../server'); const { dropUserState } = require('../lib/util');
function client(base) { let cookie = ''; const req = async (m, p, b, h = {}) => { const r = await fetch(base + p, { method: m, redirect: 'manual', headers: { cookie, ...(b && typeof b === 'object' ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...h }, body: b ? new URLSearchParams(b).toString() : undefined }); const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; '); return r; };
  return { req, csrf: async () => (await (await req('GET', '/')).text()).match(/name="csrf" content="([0-9a-f]+)"/)[1] }; }
function leer(buf) { const out = {}; let e = buf.length - 22; while (buf.readUInt32LE(e) !== 0x06054b50) e--; const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < n; i++) { const m = buf.readUInt16LE(p + 10), cs = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42); const name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    const lnl = buf.readUInt16LE(off + 26), lel = buf.readUInt16LE(off + 28); const d = buf.slice(off + 30 + lnl + lel, off + 30 + lnl + lel + cs); out[name] = m === 8 ? zlib.inflateRawSync(d) : d; p += 46 + nl; } return out; }
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
(async () => {
  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port;
  const mk = async (tag) => { const c = client(base); const t = await c.csrf(); const email = `pr${tag}${Date.now()}@ex.co`; await c.req('POST', '/crear-cuenta', { _csrf: t, name: 'Proc ' + tag, email, password: '12345678', acepto: '1' }); const [[u]] = await db.query('SELECT id FROM users WHERE email=?', [email]); await db.query("UPDATE users SET plan_id='pro', plan_until=DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY) WHERE id=?", [u.id]); dropUserState(u.id); return { c, u }; };
  await db.query("UPDATE plans SET evidencia=1, coautores=1, registros_mes=NULL WHERE id='pro'");
  const A = await mk('a'), B = await mk('b'); const h0 = sha(Math.random());
  await A.c.req('POST', '/registrar', { _csrf: await A.c.csrf(), file_hash: h0, filename: 'cancion.mp3', mime: 'audio/mpeg', size: '10', title: 'Con proceso', type: 'musica', declara: '1' });
  const [[w]] = await db.query('SELECT w.id, r.code FROM works w JOIN registrations r ON r.work_id=w.id WHERE w.user_id=? ORDER BY w.id DESC LIMIT 1', [A.u.id]);

  // --- Evidencia de proceso ---
  assert.strictEqual((await A.c.req('GET', `/obras/${w.id}/proceso`)).status, 200); assert.strictEqual((await B.c.req('GET', `/obras/${w.id}/proceso`)).status, 404, 'ajena: no');
  const send = async (x, extra) => x.c.req('POST', `/obras/${w.id}/proceso`, { _csrf: await x.c.csrf(), declara: '1', kind: 'stem', ...extra });
  const h1 = sha('stems'); assert.strictEqual((await send(A, { file_hash: 'zz', filename: 's.zip' })).status, 400, 'huella inválida');
  assert.strictEqual((await send(A, { file_hash: h1, filename: 's.zip', kind: 'nada' })).status, 400, 'tipo inválido');
  assert.strictEqual((await send(A, { file_hash: h1, filename: 's.zip', declara: '0' })).status, 400, 'sin declaración');
  assert.strictEqual((await send(B, { file_hash: h1, filename: 's.zip' })).status, 404, 'ajena: no');
  const ok = await send(A, { file_hash: h1, filename: 'stems.zip', mime: 'application/zip', size: '99', note: 'pistas separadas' }); assert.strictEqual(ok.status, 302);
  assert.strictEqual((await send(A, { file_hash: h1, filename: 'stems.zip' })).status, 400, 'repetido');
  const [[pr]] = await db.query('SELECT p.kind, r.file_hash FROM work_process p JOIN registrations r ON r.id=p.registration_id WHERE p.work_id=?', [w.id]); assert.strictEqual(pr.kind, 'stem'); assert.strictEqual(pr.file_hash, h1);
  console.log('✔ proceso: valida, sella una vez por archivo, solo el titular');

  // --- Divulgación ---
  const div = async (extra) => A.c.req('POST', `/obras/${w.id}/divulgacion`, { _csrf: await A.c.csrf(), ...extra });
  await div({ platform: '' }); await div({ platform: 'SoundCloud', url: 'javascript:alert(1)' }); await div({ platform: 'SoundCloud', fecha: '2999-01-01' });
  assert.strictEqual((await db.query('SELECT COUNT(*) n FROM work_disclosures WHERE work_id=?', [w.id]))[0][0].n, 0, 'datos inválidos no se sellan');
  assert.strictEqual((await B.c.req('POST', `/obras/${w.id}/divulgacion`, { _csrf: await B.c.csrf(), platform: 'X' })).status, 404, 'ajena: no');
  assert.strictEqual((await div({ platform: 'SoundCloud', url: 'https://soundcloud.com/x/y', fecha: '2026-03-01', nota: 'lanzamiento' })).status, 302);
  const [[dv]] = await db.query('SELECT d.body, r.file_hash FROM work_disclosures d JOIN registrations r ON r.id=d.registration_id WHERE d.work_id=?', [w.id]);
  assert.strictEqual(sha(dv.body), dv.file_hash, 'la huella del registro es la del texto'); assert.ok(dv.body.includes('soundcloud.com/x/y') && dv.body.includes('no verifica'));
  console.log('✔ divulgación: valida enlace y fecha, queda sellada');

  // --- La obra sigue mostrando su archivo original como actual ---
  const pag = await (await A.c.req('GET', `/obras/${w.id}`)).text();
  assert.ok(pag.includes('Evidencia de proceso') && pag.includes('Registro de divulgación') && pag.includes('stems.zip') && pag.includes('SoundCloud'));
  assert.ok(pag.includes(`/v/${w.code}/pdf`), 'el certificado principal sigue siendo el de la obra');
  assert.ok(pag.includes(h0.slice(0, 20)), 'la prueba de registro muestra la huella de la obra, no la del proceso'); 

  // --- Certificado: muestra la evidencia vinculada (solo fechas y cantidades) y cabe en una hoja ---
  const html0 = await (await fetch(base + `/v/${w.code}`)).text();
  assert.ok(html0.includes('Evidencia vinculada'));
  assert.ok(html0.includes('1 archivo de proceso sellado') && html0.includes('1 registro de divulgación'), 'cuenta proceso y divulgación');
  assert.ok(!html0.includes('soundcloud.com/x/y') && !html0.includes('pistas separadas') && !html0.includes('stems.zip'), 'no filtra enlaces, notas ni nombres de proceso');
  assert.ok(!html0.includes('Antigüedad de la obra'), 'una sola versión: sin fila de antigüedad');
  assert.ok(html0.includes('Cómo verificar'), 'texto de verificación');
  assert.ok(!html0.includes('Correo verificado'), 'cuenta sin verificar: no se afirma nada');
  await db.query('UPDATE users SET email_verified_at=UTC_TIMESTAMP() WHERE id=?', [A.u.id]);
  const htmlV = await (await fetch(base + `/v/${w.code}`)).text(); assert.ok(/Correo verificado el \d{4}-\d{2}-\d{2}/.test(htmlV) && !htmlV.includes('@ex.co'), 'verificada: lo dice, sin mostrar el correo');
  await A.c.req('POST', `/obras/${w.id}/version`, { _csrf: await A.c.csrf(), file_hash: sha('v2'), filename: 'cancion-v2.mp3', mime: 'audio/mpeg', size: '12', declara: '1' });
  const [[v2]] = await db.query("SELECT r.code FROM registrations r JOIN work_files f ON f.id=r.file_id WHERE r.work_id=? AND f.filename='cancion-v2.mp3'", [w.id]);
  const html2 = await (await fetch(base + `/v/${v2.code}`)).text();
  assert.ok(html2.includes('Antigüedad de la obra') && html2.includes(w.code) && html2.includes('2 versiones registradas'), 'la versión nueva muestra el primer registro');
  for (const q of ['', '?tam=oficio', '?tam=a4']) { const pdf = Buffer.from(await (await fetch(base + `/v/${v2.code}/pdf${q}`)).arrayBuffer()); assert.ok(pdf.slice(0, 5).toString() === '%PDF-'); assert.strictEqual((pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length, 1, 'PDF de una sola hoja ' + q); }
  console.log('✔ certificado: evidencia vinculada, antigüedad, verificación y PDF de una hoja');

  // --- ZIP ---
  const f = leer(Buffer.from(await (await A.c.req('GET', `/v/${w.code}/evidencia.zip`)).arrayBuffer()));
  assert.strictEqual(JSON.parse(f['proceso.json'])[0].sha256, h1); assert.ok(f['divulgaciones.txt'].toString().includes('lanzamiento'));
  assert.ok(/proceso\.json/.test(f['LEEME.txt'].toString()) && /divulgaciones\.txt/.test(f['LEEME.txt'].toString()));
  console.log('✔ el ZIP incluye proceso y divulgaciones');

  // --- Guía pública ---
  const g = await fetch(base + '/recursos/llevar-tu-registro-a-un-proceso'); assert.strictEqual(g.status, 200); const gt = await g.text();
  assert.ok(gt.includes('Decisión Andina 351') && gt.includes('no es asesoría legal'));
  assert.ok((await (await fetch(base + '/sitemap.xml')).text()).includes('llevar-tu-registro-a-un-proceso'));
  console.log('✔ guía publicada y en el sitemap');
  console.log('\nTODO OK (proceso)'); server.close(); process.exit(0);
})().catch((e) => { console.error('✖', e); process.exit(1); });
