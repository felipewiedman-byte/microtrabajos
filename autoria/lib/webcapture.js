// Captura de una página web como evidencia: imagen completa + huella del HTML. Requiere Playwright y Chromium (opcional).
const dns = require('dns').promises;
const net = require('net');
const crypto = require('crypto');

let pw = null;
try { pw = require('playwright'); } catch { /* no instalado */ }
const available = () => !!pw && process.env.CAPTURA !== 'off';

// Chromium corre con la prioridad más baja (nice 19): si el servidor está ocupado (streaming, otras apps),
// el sistema atiende primero a los demás y la captura simplemente tarda un poco más.
// Se aplica a los procesos ya lanzados, sin cambiar cómo se inicia el navegador.
const os = require('os'); const { execSync } = require('child_process');
function bajarPrioridad() {
  if (process.platform !== 'linux' || process.env.CAPTURA_NICE === 'off') return;
  try {
    const t = execSync('ps -eo pid=,ppid=', { encoding: 'utf8', timeout: 3000 }).trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
    const set = new Set([process.pid]); let grew = true;
    while (grew) { grew = false; for (const [p, pp] of t) if (set.has(pp) && !set.has(p)) { set.add(p); grew = true; } }
    for (const p of set) { if (p === process.pid) continue; try { os.setPriority(p, 19); } catch { /* ya terminó */ } }
  } catch { /* sin ps: se sigue sin bajar la prioridad */ }
}

const isPrivate = (ip) => {
  if (net.isIPv6(ip)) return /^(::1?$|fc|fd|fe80|::ffff:(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.))/i.test(ip);
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224;
};
async function assertPublic(urlStr) {
  const u = new URL(urlStr);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Solo se aceptan direcciones http o https.');
  if (process.env.ALLOW_PRIVATE_CAPTURE === '1') return u;
  const addrs = net.isIP(u.hostname) ? [{ address: u.hostname }] : await dns.lookup(u.hostname, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error('Esa dirección no es pública.');
  return u;
}

// Una captura a la vez (cada Chromium usa cientos de MB): las demás esperan su turno, con un máximo de 3 en cola
let turno = Promise.resolve(); let enCola = 0;
function capture(urlStr) {
  if (enCola >= 3) return Promise.reject(new Error('Hay muchas capturas en curso. Inténtalo en un minuto.'));
  enCola++;
  const r = turno.then(() => hacer(urlStr)); turno = r.catch(() => {}).then(() => { enCola--; });
  return r;
}
async function hacer(urlStr) {
  if (!pw) throw new Error('La captura de páginas no está instalada en este servidor.');
  const u = await assertPublic(urlStr);
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  try {
    bajarPrioridad(); // todo lo que cuelga de este proceso es el navegador; la app no se toca
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, userAgent: 'Mozilla/5.0 (compatible; AutoriaCaptura/1.0)' });
    // Cada petición de la página se revisa también: nada hacia la red interna
    await ctx.route('**/*', async (route) => {
      try { await assertPublic(route.request().url()); route.continue(); } catch { route.abort(); }
    });
    const page = await ctx.newPage(); bajarPrioridad();
    await page.goto(u.href, { waitUntil: 'networkidle', timeout: 30000 }).catch(async () => { if (!page.url() || page.url() === 'about:blank') throw new Error('No se pudo abrir la página.'); });
    bajarPrioridad();
    const html = await page.content();
    const png = await page.screenshot({ fullPage: true, type: 'png', timeout: 20000 }).catch(() => page.screenshot({ type: 'png' }));
    return { png, html: Buffer.from(html, 'utf8'), title: (await page.title()) || u.hostname, finalUrl: page.url(), htmlSha256: crypto.createHash('sha256').update(html).digest('hex'), capturedAt: new Date() };
  } finally { await browser.close(); }
}
module.exports = { capture, available, assertPublic };
