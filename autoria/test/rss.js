// Registro automático desde RSS: solo planes que lo incluyen, descarga y huella reales, sin duplicados, respeta el cupo y bloquea la red interna
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b';
process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's'; process.env.BASE_URL = 'http://localhost'; process.env.RSS_SYNC = 'off';
const assert = require('assert'); const crypto = require('crypto'); const http = require('http');
process.env.RSS_AVISO_MIN = '2';
const db = require('../lib/db'); const rss = require('../lib/rss'); const net = require('../lib/safenet');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
(async () => {
  // Servidor local con un feed y tres archivos (uno enorme para probar el tope)
  const files = { '/a.mp3': Buffer.from('audio uno ' + 'x'.repeat(5000)), '/b.mp3': Buffer.from('audio dos ' + 'y'.repeat(7000)), '/c.mp3': Buffer.from('audio tres') };
  let hits = 0; let extra = false;
  const srv = http.createServer((req, res) => {
    if (req.url === '/feed.xml') {
      const items = Object.keys(files).concat(extra ? ['/d.mp3'] : []).map((p, i) => `<item><title>Tema ${i + 1}</title><guid>g${i + 1}</guid><description><![CDATA[<p>Letra ${i + 1}</p>]]></description><enclosure url="http://127.0.0.1:${srv.address().port}${p}" type="audio/mpeg" length="1"/></item>`).join('');
      res.setHeader('content-type', 'application/rss+xml'); return res.end(`<rss><channel><title>Canal de prueba</title>${items}</channel></rss>`);
    }
    if (req.url === '/redir') { res.writeHead(302, { location: '/a.mp3' }); return res.end(); }
    if (req.url === '/d.mp3') { files['/d.mp3'] = Buffer.from('audio cuatro'); }
    const f = files[req.url]; if (!f) { res.statusCode = 404; return res.end(); } hits++; res.setHeader('content-type', 'audio/mpeg'); res.end(f);
  }).listen(0); const base = 'http://127.0.0.1:' + srv.address().port;
  // limpia restos de corridas anteriores de esta misma prueba (solo usuarios de prueba rss*@ex.co), para que no consuman el cupo de la pasada
  await db.query("DELETE i FROM rss_items i JOIN rss_feeds f ON f.id=i.feed_id JOIN users u ON u.id=f.user_id WHERE u.email LIKE 'rss%@ex.co'"); await db.query("DELETE f FROM rss_feeds f JOIN users u ON u.id=f.user_id WHERE u.email LIKE 'rss%@ex.co'");
  const mk = async (planId) => { const email = `rss${Date.now()}${Math.random().toString(36).slice(2, 6)}@ex.co`; const [r] = await db.query("INSERT INTO users (email,name,password_hash,plan_id,plan_until) VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY))", [email, 'Rss Test', 'x', planId]); return r.insertId; };
  await db.query("UPDATE plans SET rss=0 WHERE id IN ('gratis','creador')"); await db.query("UPDATE plans SET rss=1, registros_mes=150, rss_feeds=5, rss_catalogo=NULL WHERE id IN ('pro','estudio')");

  // 1) La red interna se bloquea (sin el permiso de pruebas)
  delete process.env.RSS_ALLOW_PRIVATE;
  await assert.rejects(net.fetchText('http://127.0.0.1:9/x'), /no válida|no permitida/);
  await assert.rejects(net.fetchText('http://localhost/x'), /no permitida/);
  assert.strictEqual(net.validUrl('http://169.254.169.254/latest'), null);
  console.log('✔ SSRF: la red interna y los metadatos de la nube no se pueden pedir');
  process.env.RSS_ALLOW_PRIVATE = '1';

  // 2) Un plan sin RSS no puede agregar feeds
  const free = await mk('creador');
  await assert.rejects(rss.addFeed(free, { url: base + '/feed.xml', type: 'musica', ctx: { ip: '1.1.1.1' } }), /plan Pro/);
  console.log('✔ plan sin RSS: rechazado');

  // 3) Plan Pro: agrega el feed, se registran los 3 archivos con su huella real
  const uid = await mk('pro');
  await assert.rejects(rss.addFeed(uid, { url: base + '/nada', type: 'musica', ctx: { ip: '1.1.1.1' } }), /No pudimos leer/);
  const f = await rss.addFeed(uid, { url: base + '/feed.xml', type: 'musica', role: 'Cantautor', ctx: { ip: '9.9.9.9' } });
  assert.strictEqual(f.found, 3); assert.strictEqual(f.queued, 3);
  await assert.rejects(rss.addFeed(uid, { url: base + '/feed.xml', type: 'musica', ctx: { ip: '1' } }), /Ya agregaste/);
  await rss.tick();
  const [regs] = await db.query('SELECT r.file_hash, r.decl_ver, r.decl_ip, w.title, w.author_role, w.description, w.type FROM registrations r JOIN works w ON w.id=r.work_id WHERE r.user_id=? ORDER BY r.id', [uid]);
  assert.strictEqual(regs.length, 3, 'tres registros');
  assert.deepStrictEqual(regs.map((r) => r.file_hash).sort(), Object.values(files).map(sha).sort(), 'huellas = SHA-256 reales de los archivos');
  assert.ok(regs.every((r) => r.decl_ver && r.decl_ip === '9.9.9.9' && r.author_role === 'Cantautor' && r.type === 'musica'), 'declaración, IP y rol guardados');
  assert.ok(regs[0].description.includes('Letra 1') && !regs[0].description.includes('<p>'), 'descripción sin HTML');
  console.log('✔ plan Pro: 3 archivos descargados, huellas reales, declaración guardada');

  // 4) Segunda pasada: no duplica ni vuelve a descargar
  await db.query('UPDATE rss_feeds SET last_check=NULL, last_refresh=NULL'); const h0 = hits; await rss.tick();
  assert.strictEqual(hits, h0, 'no vuelve a descargar lo ya registrado');
  const [[n]] = await db.query('SELECT COUNT(*) n FROM registrations WHERE user_id=?', [uid]); assert.strictEqual(n.n, 3);
  console.log('✔ segunda pasada: sin duplicados ni descargas repetidas');

  // 5) Un archivo nuevo en el feed se registra solo
  extra = true; files['/d.mp3'] = Buffer.from('audio cuatro'); await db.query('UPDATE rss_feeds SET last_check=NULL, last_refresh=NULL'); await rss.tick();
  const [[n2]] = await db.query('SELECT COUNT(*) n FROM registrations WHERE user_id=?', [uid]); assert.strictEqual(n2.n, 4);
  console.log('✔ episodio nuevo: registrado automáticamente');

  // 6) El cupo mensual se respeta y lo pendiente queda esperando
  const uid2 = await mk('pro');
  await db.query("UPDATE plans SET registros_mes=2 WHERE id='pro'");
  await rss.addFeed(uid2, { url: base + '/feed.xml', type: 'musica', ctx: { ip: '2.2.2.2' } }); await db.query('UPDATE rss_feeds SET last_check=NULL, last_refresh=NULL WHERE user_id=?', [uid2]); await rss.tick();
  const [[n3]] = await db.query('SELECT COUNT(*) n FROM registrations WHERE user_id=?', [uid2]); assert.strictEqual(n3.n, 2, 'solo 2 por el cupo');
  const [[pd]] = await db.query("SELECT COUNT(*) n FROM rss_items i JOIN rss_feeds f ON f.id=i.feed_id WHERE f.user_id=? AND i.status='pendiente'", [uid2]); assert.ok(pd.n >= 1, 'el resto queda pendiente');
  const [[st]] = await db.query('SELECT last_status FROM rss_feeds WHERE user_id=?', [uid2]); assert.ok(/límite mensual/.test(st.last_status), st.last_status);
  await db.query("UPDATE plans SET registros_mes=150 WHERE id='pro'");
  console.log('✔ cupo mensual respetado; lo demás queda pendiente');

  // 7) Si el usuario baja de plan, el feed se pausa y no registra
  const uid3 = await mk('pro'); await rss.addFeed(uid3, { url: base + '/feed.xml', type: 'musica', ctx: { ip: '3.3.3.3' } });
  await db.query("UPDATE users SET plan_id='creador' WHERE id=?", [uid3]); await db.query('UPDATE rss_feeds SET last_check=NULL, last_refresh=NULL WHERE user_id=?', [uid3]); await rss.tick();
  const [[n4]] = await db.query('SELECT COUNT(*) n FROM registrations WHERE user_id=?', [uid3]); assert.strictEqual(n4.n, 0);
  console.log('✔ plan sin RSS: el feed se pausa');

  // 7b) Un catálogo grande no espera 25 min entre pasadas: si quedan pendientes, la siguiente pasada sigue aunque el feed se haya leído hace poco
  const uid4 = await mk('pro'); await rss.addFeed(uid4, { url: base + '/feed.xml', type: 'musica', ctx: { ip: '4.4.4.4' } });
  await db.query('UPDATE rss_feeds SET last_check=NULL, last_refresh=NULL WHERE user_id=?', [uid4]); await rss.tick(); await rss.tick(); // con el reparto justo, cada pasada procesa su parte
  const [[fd]] = await db.query('SELECT id, last_refresh FROM rss_feeds WHERE user_id=?', [uid4]); assert.ok(fd.last_refresh, 'se anotó la lectura del feed');
  files['/e.mp3'] = Buffer.from('audio cinco ' + 'z'.repeat(900));
  await db.query("INSERT INTO rss_items (feed_id,guid_hash,title,media_url) VALUES (?,?,?,?)", [fd.id, 'f'.repeat(40), 'Pendiente extra', base + '/e.mp3']);
  const [[a0]] = await db.query('SELECT COUNT(*) n FROM registrations WHERE user_id=?', [uid4]); await rss.tick();
  const [[a1]] = await db.query('SELECT COUNT(*) n FROM registrations WHERE user_id=?', [uid4]); assert.strictEqual(a1.n, a0.n + 1, 'siguió con el pendiente sin esperar 25 min');
  console.log('✔ con pendientes, el feed avanza en cada pasada');

  // 8) Tope de tamaño y redirecciones
  const big = await net.fetchStream(base + '/redir', { onData: () => {} }); assert.strictEqual(big.bytes, files['/a.mp3'].length, 'sigue redirecciones');
  await assert.rejects(net.fetchStream(base + '/b.mp3', { maxBytes: 100, onData: () => {} }), /demasiado grande/);
  console.log('✔ redirecciones y tope de tamaño');

  // 9) Límites por plan: 1 feed en Pro y catálogo de 2 canciones (las más recientes); lo viejo queda omitido y no se reencola al releer
  await db.query("UPDATE plans SET rss_feeds=1, rss_catalogo=2 WHERE id='pro'");
  const lim = await mk('pro');
  const lf = await rss.addFeed(lim, { url: base + '/feed.xml', type: 'musica', ctx: { ip: '1.1.1.1' } });
  assert.strictEqual(lf.cap, 2);
  const [[cnt]] = await db.query("SELECT SUM(status='pendiente') pe, SUM(status='omitido') om FROM rss_items WHERE feed_id=?", [lf.id]);
  assert.strictEqual(Number(cnt.pe), 2, 'solo 2 pendientes'); assert.strictEqual(Number(cnt.om), lf.found - 2, 'el resto omitido');
  await assert.rejects(rss.addFeed(lim, { url: base + '/feed.xml?otro=1', type: 'musica', ctx: { ip: '1.1.1.1' } }), /permite 1 feed/);
  const f2 = await rss.readFeed(base + '/feed.xml'); await db.query("UPDATE rss_feeds SET last_refresh=NULL WHERE id=?", [lf.id]);
  const nuevos = await (async () => { const [r] = await db.query("SELECT COUNT(*) n FROM rss_items WHERE feed_id=?", [lf.id]); return r[0].n; })();
  assert.strictEqual(nuevos, lf.found, 'no se reencolan filas'); assert.ok(f2.items.length === lf.found);
  const [[admRow]] = await db.query("SELECT 1"); const admin = await mk('pro'); await db.query('UPDATE users SET is_admin=1 WHERE id=?', [admin]);
  const ad = await rss.addFeed(admin, { url: base + '/feed.xml', type: 'musica', ctx: { ip: '1.1.1.1' } }); assert.strictEqual(ad.cap, null, 'admin sin tope de catálogo');
  await db.query("UPDATE plans SET rss_feeds=5, rss_catalogo=NULL WHERE id='pro'");
  console.log('✔ límites por plan: feeds, catálogo reciente y administrador sin tope');

  // 10) Importación grande: un solo correo al terminar (con >= RSS_AVISO_MIN pendientes al empezar)
  const correos = []; const mailLib = require('../lib/mail'); const envio = mailLib.send; mailLib.send = async (S, to, subj) => { correos.push([to, subj]); return true; };
  const uid5 = await mk('pro'); const fe = await rss.addFeed(uid5, { url: base + '/feed.xml', type: 'musica', ctx: { ip: '5.5.5.5' } });
  const reiniciar = () => db.query('UPDATE rss_feeds SET last_check=NULL, last_refresh=NULL WHERE id=?', [fe.id]);
  await db.query('UPDATE rss_feeds SET active=1 WHERE id=?', [fe.id]);
  await reiniciar(); await rss.tick();                       // procesa PER_TICK archivos; con 3-4 totales puede quedar listo o con 1 pendiente
  for (let i = 0; i < 5; i++) { await reiniciar(); await rss.tick(); }
  const [[u5]] = await db.query('SELECT email FROM users WHERE id=?', [uid5]); const mios = () => correos.filter((c) => c[0] === u5.email);
  assert.strictEqual(mios().length, 1, 'un solo correo al terminar'); assert.match(mios()[0][1], /Terminamos/);
  await reiniciar(); await rss.tick(); assert.strictEqual(mios().length, 1, 'no repite el aviso');
  mailLib.send = envio;
  console.log('✔ aviso por correo al terminar una importación grande');

  srv.close(); console.log('\nTODO OK (rss)'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
