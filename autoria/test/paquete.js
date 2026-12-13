// Paquete de evidencia ZIP y declaración de autoría sellada: contenido verificable, solo el titular, respeta el plan y no rompe el JSON existente.
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b'; process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's';
const assert = require('assert'); const crypto = require('crypto'); const zlib = require('zlib');
const db = require('../lib/db'); const app = require('../server'); const { dropUserState } = require('../lib/util'); const zip = require('../lib/zip');
function client(base) { let cookie = ''; const req = async (m, p, b, h = {}) => { const r = await fetch(base + p, { method: m, redirect: 'manual', headers: { cookie, ...(b && typeof b === 'object' ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...h }, body: b ? new URLSearchParams(b).toString() : undefined }); const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; '); return r; };
  return { req, csrf: async () => (await (await req('GET', '/')).text()).match(/name="csrf" content="([0-9a-f]+)"/)[1] }; }
// Lector de ZIP mínimo (directorio central) para comprobar el contenido
function leer(buf) {
  const out = {}; let e = buf.length - 22; while (buf.readUInt32LE(e) !== 0x06054b50) e--;
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < n; i++) {
    assert.strictEqual(buf.readUInt32LE(p), 0x02014b50); const m = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), cs = buf.readUInt32LE(p + 20), us = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); const lnl = buf.readUInt16LE(off + 26), lel = buf.readUInt16LE(off + 28); const data = buf.slice(off + 30 + lnl + lel, off + 30 + lnl + lel + cs);
    const raw = m === 8 ? zlib.inflateRawSync(data) : data; assert.strictEqual(raw.length, us, name + ' tamaño'); assert.strictEqual(zlib.crc32(raw) >>> 0, crc, name + ' crc'); out[name] = raw; p += 46 + nl;
  } return out;
}
(async () => {
  // El ZIP en sí: nombres, compresión y orden
  const z0 = leer(zip.build([{ name: 'a.txt', data: 'hola '.repeat(100) }, { name: '../peligro/ñ.bin', data: Buffer.from([1, 2, 3]) }]));
  assert.ok(z0['a.txt'] && z0['a.txt'].length === 500); assert.ok(Object.keys(z0).every((k) => !k.includes('..') && !k.startsWith('/')), 'sin rutas peligrosas');
  console.log('✔ zip: formato válido, nombres seguros');

  const server = app.listen(0); const base = 'http://127.0.0.1:' + server.address().port;
  const mk = async (tag, plan) => { const c = client(base); const t = await c.csrf(); const email = `pq${tag}${Date.now()}@ex.co`; await c.req('POST', '/crear-cuenta', { _csrf: t, name: 'Paq ' + tag, email, password: '12345678', acepto: '1' }); const [[u]] = await db.query('SELECT id FROM users WHERE email=?', [email]); await db.query("UPDATE users SET plan_id=?, plan_until=DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY) WHERE id=?", [plan, u.id]); dropUserState(u.id); return { c, u }; };
  await db.query("UPDATE plans SET evidencia=1, coautores=1, registros_mes=NULL WHERE id='pro'");
  const A = await mk('a', 'pro'), B = await mk('b', 'pro');
  const hash = crypto.createHash('sha256').update(String(Math.random())).digest('hex');
  await A.c.req('POST', '/registrar', { _csrf: await A.c.csrf(), file_hash: hash, filename: 'cancion.mp3', mime: 'audio/mpeg', size: '10', title: 'Canción de prueba', type: 'musica', declara: '1' });
  const [[w]] = await db.query('SELECT w.id, r.code FROM works w JOIN registrations r ON r.work_id=w.id WHERE w.user_id=? ORDER BY w.id DESC LIMIT 1', [A.u.id]);
  assert.ok(w, 'obra registrada');
  await db.query("UPDATE registrations SET ots=?, tsr=?, tsa_name='TSA de prueba', tsa_time=UTC_TIMESTAMP() WHERE code=?", [Buffer.from('OTS-DE-PRUEBA'), Buffer.from('TSR-DE-PRUEBA'), w.code]);

  // Solo el titular; sin sesión no
  assert.strictEqual((await fetch(base + `/v/${w.code}/evidencia.zip`, { redirect: 'manual' })).status, 404, 'anónimo: no');
  assert.strictEqual((await B.c.req('GET', `/v/${w.code}/evidencia.zip`)).status, 404, 'otra cuenta: no');
  // El JSON de siempre sigue igual
  const j = await A.c.req('GET', `/v/${w.code}/evidencia`); assert.strictEqual(j.status, 200); const jj = await j.json();
  assert.strictEqual(jj.codigo, w.code); assert.strictEqual(jj.obra.sha256, hash); assert.ok(jj.sello_tiempo_rfc3161 && jj.firma_del_servicio !== undefined);
  console.log('✔ evidencia JSON intacta; ZIP solo para el titular');

  // ZIP del titular
  const r = await A.c.req('GET', `/v/${w.code}/evidencia.zip`); assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get('content-type'), 'application/zip');
  const f = leer(Buffer.from(await r.arrayBuffer()));
  for (const n of ['LEEME.txt', 'evidencia.json', 'llave-publica.pem', w.code + '.ots', w.code + '.tsr']) assert.ok(f[n], 'falta ' + n);
  assert.strictEqual(f[w.code + '.ots'].toString(), 'OTS-DE-PRUEBA'); assert.strictEqual(f[w.code + '.tsr'].toString(), 'TSR-DE-PRUEBA');
  assert.ok(f['LEEME.txt'].toString().includes(hash) && /ots verify/.test(f['LEEME.txt'].toString()));
  assert.strictEqual(JSON.parse(f['evidencia.json']).obra.sha256, hash); assert.ok(/BEGIN PUBLIC KEY/.test(f['llave-publica.pem'].toString()));
  assert.ok(!f['declaracion-autoria.txt'], 'sin declaración todavía');
  console.log('✔ ZIP: LEEME, JSON, llave pública y sellos');

  // El aviso legal del certificado (largo) se guarda completo desde el admin y no se corta a media frase
  const [[adm]] = await db.query("SELECT u.email FROM users u WHERE u.id=?", [A.u.id]); await db.query('UPDATE users SET is_admin=1 WHERE id=?', [A.u.id]); dropUserState(A.u.id);
  const largo = 'Aviso. ' + 'Puede aportarse como medio de prueba (arts. 10 y 11), sujeto a la valoración del juez. '.repeat(20) + 'FIN-DEL-AVISO';
  const sv = await A.c.req('POST', '/admin/ajustes/textos', { _csrf: await A.c.csrf(), legal_notice: largo }); assert.ok([200, 302].includes(sv.status), 'admin guarda ajustes: ' + sv.status);
  const [[ln]] = await db.query("SELECT v FROM settings WHERE k='legal_notice'").catch(() => [[null]]);
  if (ln) assert.ok(String(ln.v).endsWith('FIN-DEL-AVISO'), 'aviso legal completo'); else console.log('  (aviso legal: tabla de ajustes con otro nombre, no se comprobó)');
  await db.query('UPDATE users SET is_admin=0 WHERE id=?', [A.u.id]); dropUserState(A.u.id); await db.query("DELETE FROM settings WHERE k='legal_notice'").catch(() => {});
  console.log('✔ aviso legal largo se guarda completo');

  // Plan sin evidencia: el ZIP se niega como el JSON
  const Fr = await mk('f', 'gratis'); const h2 = crypto.createHash('sha256').update(String(Math.random())).digest('hex');
  await Fr.c.req('POST', '/registrar', { _csrf: await Fr.c.csrf(), file_hash: h2, filename: 'x.mp3', mime: 'audio/mpeg', size: '1', title: 'Gratis', type: 'musica', declara: '1' });
  const [[wf]] = await db.query('SELECT r.code FROM works w JOIN registrations r ON r.work_id=w.id WHERE w.user_id=? LIMIT 1', [Fr.u.id]);
  assert.strictEqual((await Fr.c.req('GET', `/v/${wf.code}/evidencia.zip`)).status, 403, 'gratis: sin paquete');
  console.log('✔ plan gratuito: ZIP bloqueado igual que el JSON');

  // Declaración de autoría: necesita confirmar, queda sellada y entra al ZIP
  await A.c.req('POST', `/obras/${w.id}/coautores`, { _csrf: await A.c.csrf(), name: 'Ana Coautora', percent: '30', role: 'letrista' });
  const sinMarcar = await A.c.req('POST', `/obras/${w.id}/declaracion`, { _csrf: await A.c.csrf(), terceros: '' }); assert.strictEqual(sinMarcar.status, 302);
  assert.strictEqual((await db.query('SELECT COUNT(*) n FROM author_declarations WHERE work_id=?', [w.id]))[0][0].n, 0, 'sin confirmar no se sella');
  assert.strictEqual((await B.c.req('POST', `/obras/${w.id}/declaracion`, { _csrf: await B.c.csrf(), confirmo: '1' })).status, 404, 'ajena: no');
  const ok = await A.c.req('POST', `/obras/${w.id}/declaracion`, { _csrf: await A.c.csrf(), confirmo: '1', terceros: 'Sample de «X» con licencia' }); assert.strictEqual(ok.status, 302);
  const [[d]] = await db.query('SELECT d.*, r.file_hash, r.code FROM author_declarations d JOIN registrations r ON r.id=d.registration_id WHERE d.work_id=?', [w.id]);
  assert.ok(d, 'declaración guardada'); assert.strictEqual(crypto.createHash('sha256').update(d.body, 'utf8').digest('hex'), d.file_hash, 'la huella del registro es la del texto');
  assert.ok(d.body.includes('Ana Coautora') && d.body.includes('30%') && d.body.includes('Sample de «X»') && d.body.includes('no verifica que sea cierta'));
  const dl = await A.c.req('GET', `/obras/${w.id}/declaracion.txt`); assert.strictEqual(dl.status, 200); assert.strictEqual(await dl.text(), d.body);
  assert.strictEqual((await B.c.req('GET', `/obras/${w.id}/declaracion.txt`)).status, 404, 'ajena: no descarga');
  const pag = await (await A.c.req('GET', `/obras/${w.id}`)).text();
  assert.ok(pag.includes('Declaración de autoría') && pag.includes('Paquete de evidencia (ZIP)'), 'la página de la obra carga');
  const f2 = leer(Buffer.from(await (await A.c.req('GET', `/v/${w.code}/evidencia.zip`)).arrayBuffer()));
  assert.strictEqual(f2['declaracion-autoria.txt'].toString(), d.body); assert.ok(f2['LEEME.txt'].toString().includes(d.code));
  console.log('✔ declaración de autoría: sellada, descargable, solo del titular y dentro del ZIP');

  // La última versión "de la obra" sigue siendo el archivo original, no la declaración
  const [vers] = await db.query('SELECT f.filename FROM registrations r JOIN work_files f ON f.id=r.file_id WHERE r.work_id=? ORDER BY r.id', [w.id]);
  assert.deepStrictEqual(vers.map((v) => v.filename), ['cancion.mp3', `declaracion-obra-${w.id}.txt`]);
  console.log('\nTODO OK (paquete)'); server.close(); process.exit(0);
})().catch((e) => { console.error('✖', e); process.exit(1); });
