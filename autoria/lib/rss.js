// Registro automático desde un feed RSS (SoundCloud, podcasts...): cada audio nuevo del feed se descarga UNA vez para calcular su huella
// SHA-256 y se registra a nombre del usuario. El archivo no se guarda. Es una función de plan (columna plans.rss).
const crypto = require('crypto');
const db = require('./db');
const net = require('./safenet');
const { planFor } = require('./plans');
const { createRegistration } = require('./register');
const { DECL_VER } = require('./util');
const settings = require('./settings');
const mail = require('./mail');
const AVISO_MIN = Number(process.env.RSS_AVISO_MIN || 20);   // importaciones de al menos tantos archivos avisan por correo al terminar
const MAX_MB = Number(process.env.RSS_MAX_MB || 250);          // tope por archivo
const PER_TICK = Number(process.env.RSS_PER_TICK || 6);        // archivos por pasada (cuida CPU y ancho de banda)
const FEEDS_MAX = 5, ITEMS_MAX = Number(process.env.RSS_ITEMS_MAX || 5000);   // archivos que se leen por feed
const sha1 = (s) => crypto.createHash('sha1').update(String(s)).digest('hex');
const txt = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
const tag = (x, n) => { const m = x.match(new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>', 'i')); return m ? m[1] : ''; };

// Lee un feed: { title, items: [{ guid, title, desc, media }] }. Solo cuentan los elementos con archivo adjunto (enclosure).
function parseFeed(xml, max = ITEMS_MAX) {
  const head = xml.split(/<item[\s>]/i)[0]; const title = txt(tag(head, 'title')).slice(0, 200);
  const items = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const it = m[0]; const enc = it.match(/<enclosure\b[^>]*>/i); if (!enc) continue;
    const url = (enc[0].match(/\burl\s*=\s*["']([^"']+)["']/i) || [])[1]; if (!url) continue;
    const type = (enc[0].match(/\btype\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
    if (type && !/^(audio|video)\//i.test(type)) continue;
    const media = txt(url).replace(/&amp;/g, '&');
    items.push({ guid: txt(tag(it, 'guid')) || media, title: txt(tag(it, 'title')).slice(0, 300) || 'Sin título', desc: txt(tag(it, 'description') || tag(it, 'itunes:summary')).slice(0, 2000), media });
    if (items.length >= max) break;
  }
  return { title, items };
}
// Enlace a la página siguiente (<atom:link rel="next">). SoundCloud entrega 500 elementos por página y el resto se pide con ese enlace
function nextLink(xml, actual) {
  const head = xml.split(/<item[\s>]/i)[0];
  for (const m of head.matchAll(/<(?:atom:)?link\b[^>]*>/gi)) {
    if (!/\brel\s*=\s*["']next["']/i.test(m[0])) continue;
    const h = (m[0].match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1]; if (!h) continue;
    try { const u = new URL(txt(h).replace(/&amp;/g, '&'), actual); if (/^https?:$/.test(u.protocol) && u.host === new URL(actual).host) return u.href; } catch { /* enlace inválido */ }
  }
  return null;
}
// Lee el feed completo siguiendo las páginas (rel="next") hasta ITEMS_MAX archivos. Mismo servidor, sin repetir páginas, máximo 50 páginas
async function readFeed(url) {
  let title = ''; const items = []; const vistos = new Set(); const paginas = new Set();
  for (let u = url, n = 0; u && n < 50 && items.length < ITEMS_MAX && !paginas.has(u); n++) {
    paginas.add(u);
    const r = await net.fetchText(u, 30e6);
    if (!/<(rss|feed)\b/i.test(r.text)) { if (n === 0) throw new Error('Esa dirección no es un feed RSS.'); break; }
    let pag;
    try { pag = parseFeed(r.text, ITEMS_MAX - items.length); } catch (e) { if (n === 0) throw e; break; }
    if (n === 0) title = pag.title;
    let nuevos = 0; for (const it of pag.items) if (!vistos.has(it.guid)) { vistos.add(it.guid); items.push(it); nuevos++; }
    if (!nuevos) break;   // una página sin elementos nuevos corta el recorrido
    u = nextLink(r.text, u);
  }
  return { title, items };
}
// Guarda los elementos nuevos como pendientes. En lotes de 200 por consulta: un feed de miles de canciones no hace miles de viajes a la base
async function queueItems(feedId, items, cap = null) {
  let nuevos = 0;
  for (let i = 0; i < items.length; i += 200) {
    const lote = items.slice(i, i + 200);
    // cap: solo las primeras `cap` (las más recientes del feed) quedan pendientes; el resto se guarda como omitido para que no se reintente
    const [r] = await db.query('INSERT IGNORE INTO rss_items (feed_id,guid_hash,title,media_url,descr,status,detail) VALUES ?', [lote.map((it, k) => { const fuera = cap !== null && i + k >= cap; return [feedId, sha1(it.guid), it.title, it.media.slice(0, 900), it.desc || null, fuera ? 'omitido' : 'pendiente', fuera ? 'Catálogo anterior: fuera del límite de tu plan' : null]; })]);
    nuevos += r.affectedRows;
    await new Promise((ok) => setImmediate(ok));   // cede el turno: el sitio sigue respondiendo mientras se procesa
  }
  return nuevos;
}
async function addFeed(userId, { url, type, role, ctx }) {
  const plan = await planFor(userId);
  if (!plan.rss) throw new Error('El registro desde RSS está incluido desde el plan Pro.');
  if (!net.validUrl(url)) throw new Error('Escribe una dirección http o https válida.');
  const [[c]] = await db.query('SELECT COUNT(*) n FROM rss_feeds WHERE user_id=?', [userId]);
  const [[dup]] = await db.query('SELECT id FROM rss_feeds WHERE user_id=? AND url=?', [userId, url]); if (dup) throw new Error('Ya agregaste ese feed.');
  const [[adm]] = await db.query('SELECT is_admin FROM users WHERE id=?', [userId]); const libre = !!adm?.is_admin;   // el administrador no tiene topes
  const maxFeeds = libre ? FEEDS_MAX : (plan.rss_feeds || 1);
  if (c.n >= maxFeeds) throw new Error(`Tu plan permite ${maxFeeds} ${maxFeeds === 1 ? 'feed' : 'feeds'}. Quita uno o cambia de plan.`);
  let feed; try { feed = await readFeed(url); } catch (e) { throw new Error('No pudimos leer el feed: ' + e.message); }
  if (!feed.items.length) throw new Error('El feed no tiene archivos de audio o video adjuntos.');
  const [r] = await db.query('INSERT INTO rss_feeds (user_id,url,title,work_type,author_role,decl_ver,decl_ip,last_status) VALUES (?,?,?,?,?,?,?,?)',
    [userId, url.slice(0, 600), feed.title || null, type, String(role || '').slice(0, 80) || null, DECL_VER, String(ctx.ip || '').slice(0, 45), 'En cola: se empieza a registrar en unos minutos']);
  const cap = libre || plan.rss_catalogo === null || plan.rss_catalogo === undefined ? null : plan.rss_catalogo;
  const n = await queueItems(r.insertId, feed.items, cap);
  return { id: r.insertId, found: feed.items.length, queued: cap === null ? n : Math.min(n, cap), title: feed.title, cap };
}
// Descarga un archivo del feed calculando su huella al vuelo (no se guarda nada en disco)
async function hashMedia(url) {
  const h = crypto.createHash('sha256');
  // Si fpcalc está instalado, el mismo archivo se deja un momento en disco para sacarle la huella acústica; luego se borra
  const tmp = (await require('./acoustic').available()) ? require('path').join(require('os').tmpdir(), 'rss-' + crypto.randomBytes(8).toString('hex')) : null;
  const w = tmp ? require('fs').createWriteStream(tmp) : null;
  try {
    const r = await net.fetchStream(url, { maxBytes: MAX_MB * 1048576, timeoutMs: 10 * 60e3, onData: (c) => { h.update(c); if (w) w.write(c); } });
    if (w) await new Promise((ok) => w.end(ok));
    return { hash: h.digest('hex'), size: r.bytes, mime: r.type, tmp };
  } catch (e) { if (w) w.destroy(); if (tmp) require('fs').unlink(tmp, () => {}); throw e; }
}
const fileName = (it, mime) => { let n = ''; try { n = decodeURIComponent(new URL(it.media_url).pathname.split('/').pop() || ''); } catch { /* sin nombre */ } if (!/\.[a-z0-9]{2,4}$/i.test(n)) n = (it.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 80) || 'obra') + (/mpeg|mp3/.test(mime) ? '.mp3' : /mp4|m4a|aac/.test(mime) ? '.m4a' : /ogg/.test(mime) ? '.ogg' : /wav/.test(mime) ? '.wav' : ''); return n.slice(0, 255); };

// Procesa un elemento pendiente. Devuelve 'ok' | 'cupo' | 'error' | 'omitido'
async function processItem(feed, it, plan) {
  const [[u]] = await db.query("SELECT COUNT(*) n FROM registrations WHERE user_id=? AND registered_at >= DATE_FORMAT(UTC_TIMESTAMP(),'%Y-%m-01')", [feed.user_id]);
  if (plan.registros_mes !== null && u.n >= plan.registros_mes) return 'cupo';
  let f;
  try {
    f = await hashMedia(it.media_url);
    const [[dup]] = await db.query('SELECT 1 x FROM registrations WHERE user_id=? AND file_hash=? LIMIT 1', [feed.user_id, f.hash]);
    if (dup) { if (f.tmp) require('fs').unlink(f.tmp, () => {}); await db.query("UPDATE rss_items SET status='omitido', detail='Ese archivo ya estaba registrado' WHERE id=?", [it.id]); return 'omitido'; }
    const { workId } = await createRegistration({ uid: feed.user_id, fileHash: f.hash, ctx: { ip: feed.decl_ip, ua: 'importacion-rss', declVer: feed.decl_ver },
      file: { filename: fileName(it, f.mime), mime: f.mime, size: f.size, stored: null, tmp: f.tmp },
      work: { title: it.title, type: feed.work_type, description: it.descr, authorRole: feed.author_role } });
    await db.query("UPDATE rss_items SET status='registrado', work_id=?, detail=NULL WHERE id=?", [workId, it.id]);
    return 'ok';
  } catch (e) {
    if (f && f.tmp) require('fs').unlink(f.tmp, () => {});   // sin registro no queda nada en disco
    const tries = it.tries + 1;
    await db.query('UPDATE rss_items SET tries=?, status=?, detail=? WHERE id=?', [tries, tries >= 3 ? 'error' : 'pendiente', String(e.message).slice(0, 190), it.id]);
    return 'error';
  }
}
// Importaciones grandes: al empezar con muchos pendientes se marca el feed; cuando llega a cero se avisa una sola vez por correo
async function avisoFinal(feed, pendientes, cupo) {
  if (pendientes >= AVISO_MIN && !feed.avisar) { await db.query('UPDATE rss_feeds SET avisar=1 WHERE id=?', [feed.id]); return; }
  if (pendientes > 0 || cupo || !feed.avisar) return;
  const [[x]] = await db.query("SELECT u.email, u.name, (SELECT COUNT(*) FROM rss_items i WHERE i.feed_id=?  AND i.status='registrado') ok, (SELECT COUNT(*) FROM rss_items i WHERE i.feed_id=? AND i.status='error') err FROM users u WHERE u.id=?", [feed.id, feed.id, feed.user_id]);
  await db.query('UPDATE rss_feeds SET avisar=0 WHERE id=?', [feed.id]);   // se desmarca aunque el correo no salga: no se reintenta
  if (!x) return;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const base = (process.env.BASE_URL || '').replace(/\/$/, '');
  await mail.send(settings.pub(await settings.all()), x.email, 'Terminamos de registrar tu catálogo', 'Importación terminada',
    `<p>Hola ${esc(String(x.name).split(' ')[0])}, terminamos de registrar los archivos de tu feed${feed.title ? ' <b>' + esc(feed.title) + '</b>' : ''}: <b>${x.ok}</b> obras registradas${x.err ? ` y ${x.err} con error (puedes volver a agregarlas)` : ''}.</p><p>Desde ahora, cada archivo nuevo que publiques ahí se registrará solo.</p>`,
    ['Ver mis obras', base + '/panel']).catch(() => false);
}
// Una pasada: refresca los feeds que toca y procesa pendientes (máximo PER_TICK archivos en total)
async function tick() {
  let left = PER_TICK;
  // Se atiende un feed si toca releerlo (cada 25 min) o si tiene archivos pendientes (en cada pasada): así un catálogo grande avanza sin esperar
  const [feeds] = await db.query("SELECT f.*, (f.last_refresh IS NULL OR f.last_refresh < UTC_TIMESTAMP() - INTERVAL 25 MINUTE) AS toca FROM rss_feeds f WHERE f.active=1 AND (f.last_refresh IS NULL OR f.last_refresh < UTC_TIMESTAMP() - INTERVAL 25 MINUTE OR EXISTS (SELECT 1 FROM rss_items i WHERE i.feed_id=f.id AND i.status='pendiente')) ORDER BY f.last_check IS NULL DESC, f.last_check LIMIT 20");
  for (const feed of feeds) {
    if (left <= 0) break;
    const plan = await planFor(feed.user_id);
    if (!plan.rss) { await db.query("UPDATE rss_feeds SET last_check=UTC_TIMESTAMP(), last_status='Tu plan actual no incluye RSS' WHERE id=?", [feed.id]); continue; }
    // Con el cupo del mes lleno no se descarga ni se lee el feed otra vez: no hay nada que registrar hasta el día 1
    if (plan.registros_mes !== null) {
      const [[cu]] = await db.query("SELECT COUNT(*) n FROM registrations WHERE user_id=? AND registered_at >= DATE_FORMAT(UTC_TIMESTAMP(),'%Y-%m-01')", [feed.user_id]);
      if (cu.n >= plan.registros_mes) {
        const [[pq]] = await db.query("SELECT COUNT(*) n FROM rss_items WHERE feed_id=? AND status='pendiente'", [feed.id]);
        await db.query('UPDATE rss_feeds SET last_check=UTC_TIMESTAMP(), last_status=? WHERE id=?', [`Pausado: llegaste al límite mensual de registros (${pq.n} pendientes)`, feed.id]); continue;
      }
    }
    /* releer el XML solo cada 25 min */ if (feed.toca) try { const f = await readFeed(feed.url); await queueItems(feed.id, f.items); await db.query('UPDATE rss_feeds SET last_refresh=UTC_TIMESTAMP() WHERE id=?', [feed.id]); } catch (e) { await db.query('UPDATE rss_feeds SET last_check=UTC_TIMESTAMP(), last_refresh=UTC_TIMESTAMP(), last_status=? WHERE id=?', ['No se pudo leer: ' + String(e.message).slice(0, 150), feed.id]); continue; }
    let ok = 0, cupo = false;
    // Reparto justo: cada feed con trabajo pendiente recibe su parte de la pasada (mínimo 3 archivos), así un catálogo grande no deja esperando a los demás
    const parte = Math.max(3, Math.ceil(PER_TICK / Math.max(1, feeds.length)));
    const [pend] = await db.query("SELECT * FROM rss_items WHERE feed_id=? AND status='pendiente' ORDER BY id LIMIT ?", [feed.id, Math.min(left, parte)]);
    for (const it of pend) { const r = await processItem(feed, it, plan); if (r === 'cupo') { cupo = true; break; } left--; if (r === 'ok') ok++; }
    const [[p]] = await db.query("SELECT COUNT(*) n FROM rss_items WHERE feed_id=? AND status='pendiente'", [feed.id]);
    await avisoFinal(feed, p.n, cupo);
    await db.query('UPDATE rss_feeds SET last_check=UTC_TIMESTAMP(), last_status=? WHERE id=?', [cupo ? `Pausado: llegaste al límite mensual de registros (${p.n} pendientes)` : p.n ? `${ok} registrados, ${p.n} pendientes` : ok ? `${ok} registrados` : 'Al día', feed.id]);
  }
}
let running = false;
async function run() { if (running) return; running = true; try { await tick(); } catch (e) { console.error('rss', e.message); } finally { running = false; } }
function start() {
  if (process.env.RSS_SYNC === 'off') return;
  setTimeout(run, 90e3); setInterval(run, 10 * 60e3).unref();
}
module.exports = { parseFeed, nextLink, readFeed, addFeed, tick, run, start, FEEDS_MAX, MAX_MB };
