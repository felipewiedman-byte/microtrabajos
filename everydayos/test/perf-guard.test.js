// GUARDIA DE OPTIMIZACIÓN: si un cambio deshace una optimización, esta prueba falla.
// Regla del proyecto: el rendimiento y el funcionamiento tienen prioridad sobre cualquier cambio visual o de función.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const files = (dir, ext) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith(ext)).map((f) => path.join(dir, f));
let failed = 0;
const check = (name, fn) => { try { fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };

// ---------- 1. Nada externo que bloquee el render ni compile en el navegador ----------
check('las vistas no cargan scripts de CDNs (Tailwind/Chart.js propios y cacheables)', () => {
  const bad = [...files('views', '.ejs'), ...files('views/partials', '.ejs'), ...files('admin/views', '.ejs'), ...files('admin/views/partials', '.ejs')]
    .filter((f) => /<script[^>]+src="https?:\/\/(?!fonts\.)/i.test(read(f)));
  assert.deepStrictEqual(bad, [], 'scripts externos en: ' + bad.join(', '));
});
check('el botón de ayuda de respaldo sigue a la pantalla: el body no puede animar transform (rompe position:fixed)', () => {
  const css = read('public/css/guide.css') + read('public/css/ui.css');
  assert(/#nx-help-btn\.nx-fab\s*\{[^}]*position:\s*fixed/.test(css), 'el botón de ayuda debe ser position:fixed');
  const kf = /@keyframes\s+nxPageIn\s*\{([^@]*?\})\s*\}/.exec(css);
  assert(!kf || !/transform/.test(kf[1]), 'nxPageIn no debe usar transform: el body se vuelve contenedor de los elementos fijos');
  assert(!/(^|\n)\s*body\s*\{[^}]*(transform|filter|will-change|contain):/.test(css), 'el body no puede tener transform/filter/will-change/contain');
});

check('head carga tw.css y chart desde el servidor, versionados con ?v=', () => {
  const h = read('views/partials/head.ejs');
  assert.ok(/\/css\/tw\.css\?v=/.test(h) && /\/vendor\/chart\.umd\.js\?v=/.test(h));
  assert.ok(!/tailwind\.config\s*=/.test(h), 'quedó un tailwind.config en línea (sin librería lanza error)');
});
check('server.js sirve estáticos con caché larga y comprime si hay paquete', () => {
  const s = read('server.js');
  assert.ok(/express\.static\(.*maxAge/.test(s), 'static sin maxAge');
  assert.ok(/require\('compression'\)/.test(s), 'sin compresión opcional');
});

// ---------- 2. El CSS compilado está al día con las vistas ----------
check('public/css/tw.css está actualizado (si añadiste clases: npm run build:css)', () => {
  const bin = path.join(ROOT, 'node_modules', '.bin', 'tailwindcss');
  if (!fs.existsSync(bin)) { console.log('  (omitida: tailwindcss no instalado; npm install lo trae)'); return; }
  const tmp = path.join(os.tmpdir(), 'tw-check-' + process.pid + '.css');
  execFileSync(bin, ['-c', 'tailwind.config.js', '-i', 'tailwind.in.css', '-o', tmp, '--minify'], { cwd: ROOT, stdio: 'ignore' });
  const fresh = fs.readFileSync(tmp, 'utf8'); fs.unlinkSync(tmp);
  assert.strictEqual(fresh, read('public/css/tw.css'), 'tw.css desactualizado: ejecuta npm run build:css y súbelo');
});

// ---------- 3. Presupuestos de peso ----------
check('presupuesto de peso: tw.css ≤ 80 KB, CSS+JS propios ≤ 140 KB, cada vista ≤ 65 KB', () => {
  const size = (f) => fs.statSync(path.join(ROOT, f)).size;
  assert.ok(size('public/css/tw.css') <= 80 * 1024, 'tw.css demasiado grande');
  const own = [...files('public/css', '.css'), ...files('public/js', '.js')].filter((f) => !f.endsWith('tw.css')).reduce((s, f) => s + size(f), 0);
  assert.ok(own <= 140 * 1024, `CSS+JS propios ${Math.round(own / 1024)} KB`);
  // El editor de escritos vive en public/lazy: solo se descarga al abrir un documento u hoja, no pesa en el resto de la app.
  const lazy = files('public/lazy', '.js').concat(files('public/lazy', '.css')).reduce((s2, f) => s2 + size(f), 0);
  assert.ok(lazy <= 45 * 1024, `editor de escritos (carga diferida) ${Math.round(lazy / 1024)} KB, máximo 45 KB`);
  files('views', '.ejs').forEach((f) => assert.ok(size(f) <= 65 * 1024, f + ' supera 65 KB'));
});

// ---------- 4. Seguridad / bloqueo del servidor ----------
check('sin bcrypt síncrono en el código de peticiones', () => {
  const offenders = ['server.js', ...files('routes', '.js'), ...files('lib', '.js'), 'admin/server.js', ...files('admin/lib', '.js')]
    .filter((f) => /bcrypt\.(hash|compare)Sync/.test(read(f).replace(/DUMMY_HASH = bcrypt\.hashSync[^\n]*/g, '')));
  assert.deepStrictEqual(offenders, [], 'bcrypt síncrono bloquea el servidor: ' + offenders.join(', '));
});
check('las vistas no reciben ajustes con secretos', () => {
  const s = read('server.js');
  assert.ok(!/res\.locals\.siteSettings\s*=\s*await settings\.getAllSettings/.test(s));
  assert.ok(!/res\.locals\.siteSettings\s*=\s*settings\.DEFAULTS/.test(s));
});
check('el planificador no solapa trabajos y la sesión limita sus escrituras', () => {
  assert.ok(/runJob\(/.test(read('lib/notify.js')) && /lastTouch/.test(read('lib/session-store.js')));
});

// ---------- 5. Límite que solo puede bajar: las consultas sin límite no pueden aumentar ----------
check('consultas SELECT * sin LIMIT no superan la línea base (22): al añadir una, pagina o limita', () => {
  let n = 0;
  ['server.js', ...files('routes', '.js'), ...files('lib', '.js')].forEach((f) => {
    for (const m of read(f).matchAll(/db\.query\(\s*([`'"])(SELECT \*[^`'"]*?)\1/gs)) {
      const q = m[2];
      if (!/LIMIT/i.test(q) && !/WHERE (h\.)?id\s*=/.test(q)) n++;
    }
  });
  assert.ok(n <= 22, `hay ${n} consultas sin límite (base 22)`);
});

// ---------- 6. Presupuesto de consultas SQL por página (necesita MySQL; si no hay, se omite) ----------
// tareas y finanzas: varias consultas pequeñas e indexadas (COUNT/SUM/LIMIT) en vez de traer todo el historial.
const BUDGET = { dashboard: 16, resumen: 12, documentos: 11, nutricion: 9, estudios: 9, ahorro: 7, estadisticas: 11, tareas: 8, finanzas: 9 }; const DEFAULT_BUDGET = 6;
const PAGES = ['dashboard', 'tareas', 'calendario', 'facturas', 'finanzas', 'deudas', 'ahorro', 'habitos', 'nutricion', 'estudios', 'documentos', 'familia', 'resumen', 'estadisticas', 'tienda', 'planes', 'perfil', 'fechas'];

async function integration() {
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) presupuesto de consultas: no hay MySQL disponible'); return; }
  await db.migrate();
  const port = 39000 + Math.floor(Math.random() * 900);
  const qfile = path.join(os.tmpdir(), 'q-' + process.pid + '.log');
  fs.writeFileSync(qfile, '');
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), QCOUNT_FILE: qfile, NODE_OPTIONS: '-r ' + path.join(__dirname, 'helpers', 'query-counter.js') }, stdio: 'ignore' });
  const B = 'http://127.0.0.1:' + port;
  const email = `perf${Date.now()}@ej.com`;
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(B + '/login'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    let ck = '';
    const jar = (r) => { const c = r.headers.getSetCookie().map((x) => x.split(';')[0]); if (c.length) ck = c.join('; '); };
    let r = await fetch(B + '/register'); jar(r);
    const tok = (await r.text()).match(/name="_csrf" value="([^"]+)"/)[1];
    r = await fetch(B + '/register', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: ck }, body: new URLSearchParams({ _csrf: tok, name: 'Perf', email, password: 'secreto123' }) });
    jar(r); assert.strictEqual(r.status, 302, 'registro de prueba falló');
    await db.query('UPDATE users SET pro_until = DATE_ADD(NOW(), INTERVAL 1 DAY) WHERE email = ?', [email]);
    const lines = () => fs.readFileSync(qfile, 'utf8').split('\n').filter(Boolean).length;
    for (const p of PAGES) {
      const n0 = lines();
      const x = await fetch(`${B}/${p}`, { headers: { cookie: ck }, redirect: 'manual' });
      const html = await x.text();
      const used = lines() - n0, max = BUDGET[p] || DEFAULT_BUDGET;
      check(`/${p}: 200, ${used} consultas (máx ${max}), sin CDN`, () => {
        assert.strictEqual(x.status, 200, 'estado ' + x.status);
        assert.ok(used <= max, `${used} consultas > presupuesto ${max}`);
        assert.ok(!/cdn\.tailwindcss\.com|cdn\.jsdelivr\.net/.test(html), 'carga un CDN');
      });
    }
  } finally {
    srv.kill();
    try { await db.query('DELETE FROM users WHERE email = ?', [email]); } catch { /* ya borrado */ }
    try { fs.unlinkSync(qfile); } catch { /* nada */ }
  }
}

integration().catch((e) => { failed++; console.log('FAIL - integración: ' + e.message); }).finally(() => {
  console.log(failed ? `\n${failed} comprobación(es) de optimización fallaron` : '\nOptimización protegida: todo en orden');
  process.exit(failed ? 1 : 0);
});
