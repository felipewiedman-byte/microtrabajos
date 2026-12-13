// Descargas hacia direcciones que da el usuario (feeds RSS): solo http/https, nunca hacia la red interna (SSRF).
// La dirección se valida en el momento de conectar (lookup), así que un DNS que cambie de respuesta no sirve para saltarse el filtro.
const http = require('http'); const https = require('https'); const dns = require('dns'); const net = require('net');
const ALLOW_PRIVATE = () => process.env.RSS_ALLOW_PRIVATE === '1';   // solo para pruebas locales
function isPrivate(ip) {
  if (net.isIPv6(ip)) { const l = ip.toLowerCase(); if (l === '::1' || l === '::' || l.startsWith('fe80') || l.startsWith('fc') || l.startsWith('fd')) return true; const m = l.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); if (m) return isPrivate(m[1]);
    const h = l.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/); if (h) { const a = parseInt(h[1], 16), b = parseInt(h[2], 16); return isPrivate([a >> 8, a & 255, b >> 8, b & 255].join('.')); } return false; }
  const p = ip.split('.').map(Number);
  return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224;
}
// Node 20+ pide las direcciones con { all: true } (autoSelectFamily) y espera una lista; con all:false espera una sola. Se respetan ambos modos.
// Si CUALQUIERA de las direcciones es interna, se rechaza el destino.
const lookup = (host, opts, cb) => dns.lookup(host, opts, (err, addr, fam) => {
  if (err) return cb(err);
  const list = Array.isArray(addr) ? addr : [{ address: addr, family: fam }];
  if (!ALLOW_PRIVATE() && list.some((a) => isPrivate(a.address))) return cb(new Error('Dirección no permitida'));
  Array.isArray(addr) ? cb(null, addr) : cb(null, addr, fam);
});
function validUrl(u) {
  let x; try { x = new URL(u); } catch { return null; }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password) return null;
  if (!ALLOW_PRIVATE() && x.port && !['80', '443'].includes(x.port)) return null;
  const h = x.hostname.replace(/^\[|\]$/g, '');
  if (!ALLOW_PRIVATE() && net.isIP(h) && isPrivate(h)) return null;   // una IP escrita directamente no pasa por lookup: se valida aquí
  return x;
}
// Pide la URL siguiendo hasta 4 redirecciones. onData recibe los trozos; devuelve { status, type, bytes }. Corta si supera maxBytes.
function fetchStream(url, { maxBytes = 2e6, timeoutMs = 30000, onData, redirects = 4, ua = 'AutoriaBot/1.0 (importacion RSS)' } = {}) {
  return new Promise((resolve, reject) => {
    const x = validUrl(url); if (!x) return reject(new Error('Dirección no válida'));
    const mod = x.protocol === 'https:' ? https : http; let done = false;
    const end = (e, v) => { if (done) return; done = true; clearTimeout(t); e ? reject(e) : resolve(v); };
    const req = mod.request(x, { method: 'GET', lookup, headers: { 'user-agent': ua, accept: '*/*' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume(); if (redirects <= 0) return end(new Error('Demasiadas redirecciones'));
        let next; try { next = new URL(res.headers.location, x).toString(); } catch { return end(new Error('Redirección inválida')); }
        return fetchStream(next, { maxBytes, timeoutMs, onData, redirects: redirects - 1, ua }).then((v) => end(null, v), (e) => end(e));
      }
      if (res.statusCode !== 200) { res.resume(); return end(new Error('Respuesta ' + res.statusCode)); }
      const len = Number(res.headers['content-length'] || 0); if (len > maxBytes) { res.destroy(); return end(new Error('Archivo demasiado grande')); }
      let bytes = 0;
      res.on('data', (c) => { bytes += c.length; if (bytes > maxBytes) { res.destroy(); return end(new Error('Archivo demasiado grande')); } try { onData(c); } catch (e) { res.destroy(); end(e); } });
      res.on('end', () => end(null, { status: 200, type: String(res.headers['content-type'] || '').split(';')[0], bytes }));
      res.on('error', end);
    });
    const t = setTimeout(() => { req.destroy(); end(new Error('Tiempo agotado')); }, timeoutMs);
    req.on('error', end); req.end();
  });
}
async function fetchText(url, maxBytes = 2e6) { const ch = []; const r = await fetchStream(url, { maxBytes, onData: (c) => ch.push(c) }); return { ...r, text: Buffer.concat(ch).toString('utf8') }; }
module.exports = { fetchStream, fetchText, validUrl, isPrivate };
