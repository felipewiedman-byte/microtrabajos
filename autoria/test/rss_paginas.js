// Feeds paginados (SoundCloud entrega 500 por página y enlaza la siguiente con rel="next"): se leen todas las páginas, sin base de datos
process.env.SESSION_SECRET = 'test'; process.env.R2_ACCOUNT_ID = 'a'; process.env.R2_BUCKET = 'b';
process.env.R2_ACCESS_KEY_ID = 'k'; process.env.R2_SECRET_ACCESS_KEY = 's'; process.env.BASE_URL = 'http://localhost'; process.env.RSS_SYNC = 'off';
process.env.RSS_ALLOW_PRIVATE = '1';
const assert = require('assert'); const http = require('http');
const rss = require('../lib/rss');
const item = (n) => `<item><title>Tema ${n}</title><guid isPermaLink="false">tag:t/${n}</guid><enclosure url="http://x/${n}.mp3" type="audio/mpeg"/></item>`;
const rango = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => item(a + i)).join('');
(async () => {
  let port; let ciclo = false;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://h'); const before = u.searchParams.get('before');
    const base = `http://127.0.0.1:${port}/f.rss`;
    let next = '', body = '';
    if (!before) { body = rango(1, 5); next = `<atom:link href="${base}?before=5&amp;x=1" rel="next" type="application/rss+xml"/>`; }
    else if (before === '5') { body = rango(6, 10); next = ciclo ? `<atom:link href="${base}" rel="next"/>` : `<atom:link href="${base}?before=10" rel="next"/>`; }
    else if (before === '10') { body = rango(11, 12); next = `<atom:link href="http://otro.example/f.rss?before=1" rel="next"/>`; }   // otro servidor: se ignora
    res.setHeader('content-type', 'application/rss+xml');
    res.end(`<rss xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Canal</title><atom:link href="${base}" rel="self"/>${next}${body}</channel></rss>`);
  }).listen(0); port = srv.address().port; const url = `http://127.0.0.1:${port}/f.rss`;
  const f = await rss.readFeed(url);
  assert.strictEqual(f.items.length, 12, 'lee las 3 páginas'); assert.strictEqual(f.title, 'Canal');
  assert.strictEqual(new Set(f.items.map((i) => i.guid)).size, 12, 'sin repetidos');
  ciclo = true; const g = await rss.readFeed(url); assert.strictEqual(g.items.length, 10, 'un enlace circular no cicla');
  assert.strictEqual(rss.nextLink('<rss><channel><title>x</title></channel></rss>', url), null);
  console.log('✔ feed paginado: sigue rel="next", ignora otros servidores y bucles');
  srv.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
