// Fase 2 de la auditoría: seguridad (sesiones anónimas, límites de intentos, credenciales cifradas, setup del admin, XSS).
// La lógica pura siempre corre; la integración necesita MySQL (si no hay, se omite).
process.env.SETTINGS_KEY = 'llave-de-prueba-fase-2-0123456789';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const secrets = require('../lib/secrets');
const { failLimiter } = require('../lib/security');
const { checkPassword } = require('../lib/auth');

// Cliente HTTP mínimo con su propio jar de cookies.
function client(base) {
  const ck = {}; let tok = '';
  const jar = (r) => r.headers.getSetCookie().forEach((c) => { const kv = c.split(';')[0]; const i = kv.indexOf('='); ck[kv.slice(0, i)] = kv.slice(i + 1); });
  const cookie = () => Object.entries(ck).map(([k, v]) => k + '=' + v).join('; ');
  const self = {
    ck,
    async get(p) { const r = await fetch(base + p, { headers: { cookie: cookie() }, redirect: 'manual' }); jar(r); const t = await r.text(); const m = t.match(/name="csrf-token" content="([^"]+)"/) || t.match(/name="_csrf" value="([^"]+)"/); if (m) tok = m[1]; return { status: r.status, text: t, loc: r.headers.get('location') }; },
    async post(p, body) { const r = await fetch(base + p, { method: 'POST', redirect: 'manual', headers: { cookie: cookie(), 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: tok, ...body }) }); jar(r); const t = await r.text(); return { status: r.status, text: t, loc: r.headers.get('location') }; },
  };
  return self;
}
async function waitUp(base, p = '/login') { for (let i = 0; i < 40; i++) { try { await fetch(base + p); return; } catch { await sleep(250); } } throw new Error('el servidor no arrancó'); }

(async () => {
  // ---------- Lógica pura ----------
  await check('credenciales: cifrar y descifrar, cada cifrado distinto, y un dato alterado no se acepta', () => {
    const a = secrets.encrypt('tok_SECRETO'), b = secrets.encrypt('tok_SECRETO');
    assert.ok(a.startsWith('enc:v1:') && !a.includes('SECRETO') && a !== b);
    assert.strictEqual(secrets.decrypt(a), 'tok_SECRETO');
    assert.strictEqual(secrets.decrypt('texto en claro'), 'texto en claro', 'lo guardado antes en claro sigue leyéndose');
    assert.strictEqual(secrets.decrypt(a.slice(0, -4) + 'AAAA'), '');
    assert.strictEqual(secrets.encrypt(''), '');
  });
  await check('límite de intentos: cuenta solo fallos, bloquea el par atacado y se vacía al acertar', () => {
    const lim = failLimiter({ max: 3, key: (r) => r.k });
    const run = (k) => { let st = 0; const res = { setHeader() {}, status(s) { st = s; return { send() {} }; } }; lim.guard({ k }, res, () => {}); return st; };
    for (let i = 0; i < 3; i++) { assert.strictEqual(run('a'), 0); lim.fail({ k: 'a' }); }
    assert.strictEqual(run('a'), 429, 'al 4.º intento fallido seguido se bloquea');
    assert.strictEqual(run('b'), 0, 'otra cuenta no se ve afectada');
    lim.clear({ k: 'a' }); assert.strictEqual(run('a'), 0, 'acertar vacía el contador');
    for (let i = 0; i < 50; i++) assert.strictEqual(run('c'), 0, 'los intentos correctos no cuentan');
  });
  await check('política de contraseñas: 8 a 72 bytes', () => {
    assert.ok(checkPassword('1234567')); assert.ok(checkPassword('x'.repeat(73)));
    assert.strictEqual(checkPassword('12345678'), null);
  });
  await check('el buscador y las notificaciones escapan todo lo que pintan con innerHTML', () => {
    const t = fs.readFileSync(path.join(ROOT, 'views/partials/topbar.ejs'), 'utf8');
    for (const raw of ["' + r.title + '", "' + n.text + '", "' + r.type + '", "' + r.meta", "' + r.href + '", "' + n.href + '"]) assert.ok(!t.includes(raw), 'sin escapar: ' + raw);
  });

  // ---------- Integración (MySQL) ----------
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) integración fase 2: no hay MySQL disponible'); return finish(); }
  await db.migrate();
  const settings = require('../lib/settings');
  const stamp = Date.now();
  const procs = [];
  const cleanup = [];
  try {
    await check('credenciales en la BD: se guardan cifradas, se leen en claro y las viejas en claro se cifran al arrancar', async () => {
      await db.query("INSERT INTO site_settings (setting_key, setting_value) VALUES ('smtp_pass', 'claro-viejo') ON DUPLICATE KEY UPDATE setting_value = 'claro-viejo'");
      assert.ok((await settings.encryptExisting()) >= 1);
      const raw = (await db.query("SELECT setting_value v FROM site_settings WHERE setting_key = 'smtp_pass'"))[0].v;
      assert.ok(raw.startsWith('enc:v1:') && !raw.includes('claro-viejo'));
      assert.strictEqual(await settings.getSetting('smtp_pass'), 'claro-viejo');
      await settings.setSetting('smtp_pass', 'nueva-clave');
      assert.ok((await db.query("SELECT setting_value v FROM site_settings WHERE setting_key = 'smtp_pass'"))[0].v.startsWith('enc:v1:'));
      assert.strictEqual(await settings.getSetting('smtp_pass'), 'nueva-clave');
      await db.query("DELETE FROM site_settings WHERE setting_key = 'smtp_pass'");
    });

    // --- app de usuarios ---
    const port = 39100 + Math.floor(Math.random() * 400);
    const B = 'http://127.0.0.1:' + port;
    procs.push(spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' }));
    await waitUp(B);
    const count = async () => Number((await db.query('SELECT COUNT(*) n FROM sessions'))[0].n);

    await check('visitas anónimas a páginas sin formulario (404, redirecciones, escáneres) NO crean sesiones', async () => {
      const before = await count();
      for (let i = 0; i < 6; i++) { await fetch(B + '/wp-login.php', { redirect: 'manual' }); await fetch(B + '/no-existe-' + i, { redirect: 'manual' }); await fetch(B + '/dashboard', { redirect: 'manual' }); }
      assert.strictEqual(await count(), before);
    });
    await check('las sesiones sin iniciar caducan en ≤ 12 h (no 30 días)', async () => {
      const c = client(B); await c.get('/login');
      const sid = decodeURIComponent(Object.values(c.ck)[0]).slice(2).split('.')[0]; // cookie firmada: s:<sid>.<firma>
      const r = (await db.query('SELECT TIMESTAMPDIFF(HOUR, NOW(), expires_at) h FROM sessions WHERE sid = ?', [sid]))[0];
      assert.ok(r, 'la sesión del formulario debe existir');
      assert.ok(Number(r.h) <= 12, 'caduca en ' + r.h + ' h');
    });

    const mail = (n) => `f2${stamp}${n}@ej.com`;
    const reg = async (c, email, pw = 'secreto123') => { await c.get('/register'); return c.post('/register', { name: 'F2', email, password: pw }); };
    await check('registro: contraseña corta rechazada y errores internos no se muestran al usuario', async () => {
      const c = client(B); const r = await reg(c, mail('short'), '1234567');
      assert.ok(r.text.includes('al menos 8'), 'debe pedir 8 caracteres');
      const c2 = client(B); await c2.get('/register');
      const r2 = await c2.post('/register', { name: 'x'.repeat(60000), email: mail('big'), password: 'secreto123' });
      assert.ok(!/ER_|sql|Data too long/i.test(r2.text), 'no debe filtrar texto de la base de datos');
    });
    await check('inicio de sesión: 10 aciertos seguidos no bloquean; 8 fallos bloquean SOLO esa cuenta', async () => {
      const email = mail('login'); const c0 = client(B); assert.strictEqual((await reg(c0, email)).status, 302);
      for (let i = 0; i < 10; i++) { const c = client(B); await c.get('/login'); assert.strictEqual((await c.post('/login', { email, password: 'secreto123' })).status, 302, 'acierto ' + i); }
      for (let i = 0; i < 8; i++) { const c = client(B); await c.get('/login'); assert.strictEqual((await c.post('/login', { email, password: 'mala' + i })).status, 200); }
      const c = client(B); await c.get('/login');
      assert.strictEqual((await c.post('/login', { email, password: 'secreto123' })).status, 429, 'la cuenta atacada queda bloqueada');
      const d = client(B); await d.get('/login');
      assert.notStrictEqual((await d.post('/login', { email: mail('otra'), password: 'x' })).status, 429, 'otra cuenta desde la misma IP sigue pudiendo intentar');
    });
    await check('cambiar la contraseña cierra las otras sesiones y la actual sigue', async () => {
      const email = mail('pw'); const a = client(B); await reg(a, email);
      const b = client(B); await b.get('/login'); await b.post('/login', { email, password: 'secreto123' });
      assert.strictEqual((await b.get('/dashboard')).status, 200);
      await a.get('/perfil');
      const r = await a.post('/perfil/clave', { actual: 'secreto123', nueva: 'otra-clave-123' });
      assert.strictEqual(r.status, 302);
      assert.strictEqual((await a.get('/dashboard')).status, 200, 'la sesión que cambió la clave sigue');
      const gone = await b.get('/dashboard');
      assert.strictEqual(gone.status, 302, 'la otra sesión se cerró'); assert.ok(gone.loc.includes('/login'));
    });

    // --- panel admin ---
    const aCount = Number((await db.query('SELECT COUNT(*) n FROM admins'))[0].n);
    if (aCount > 0) { console.log('ok - (omitida) pruebas de /setup del admin: ya existe un administrador en esta BD'); }
    else {
      const aport = 39600 + Math.floor(Math.random() * 300);
      const A = 'http://127.0.0.1:' + aport;
      const spawnAdmin = (env) => { const p = spawn(process.execPath, ['admin/server.js'], { cwd: ROOT, env: { ...process.env, ADMIN_PORT: String(aport), ...env }, stdio: 'ignore' }); procs.push(p); return p; };
      let p = spawnAdmin({ ADMIN_SETUP_TOKEN: '' }); await waitUp(A, '/setup');
      cleanup.push(() => db.query('DELETE FROM admins').catch(() => {}));
      await check('admin: sin ADMIN_SETUP_TOKEN la instalación está cerrada', async () => {
        const c = client(A); const g = await c.get('/setup'); assert.ok(g.text.includes('ADMIN_SETUP_TOKEN'));
        await c.post('/setup', { name: 'Intruso', email: 'x@x.com', password: 'secreto123' });
        assert.strictEqual(Number((await db.query('SELECT COUNT(*) n FROM admins'))[0].n), 0);
      });
      p.kill(); await sleep(400); p = spawnAdmin({ ADMIN_SETUP_TOKEN: 'codigo-de-instalacion-123' }); await waitUp(A, '/setup');
      await check('admin: código incorrecto no crea nada; con el código correcto, 4 peticiones simultáneas crean UN solo administrador', async () => {
        const c = client(A); await c.get('/setup');
        await c.post('/setup', { name: 'Intruso', email: 'x@x.com', password: 'secreto123', setup_token: 'otro' });
        assert.strictEqual(Number((await db.query('SELECT COUNT(*) n FROM admins'))[0].n), 0);
        const cs = [1, 2, 3, 4].map(() => client(A)); await Promise.all(cs.map((x) => x.get('/setup')));
        await Promise.all(cs.map((x, i) => x.post('/setup', { name: 'Admin ' + i, email: `adm${stamp}${i}@ej.com`, password: 'secreto123', setup_token: 'codigo-de-instalacion-123' })));
        assert.strictEqual(Number((await db.query('SELECT COUNT(*) n FROM admins'))[0].n), 1);
      });
      await check('admin: /ajustes no imprime las credenciales y guardar con el campo vacío las conserva', async () => {
        const stored = async () => secrets.decrypt((await db.query("SELECT setting_value v FROM site_settings WHERE setting_key = 'paypal_secret'"))[0].v);
        const email = (await db.query('SELECT email FROM admins LIMIT 1'))[0].email;
        await db.query('UPDATE admins SET password_hash = ? WHERE email = ?', [await require('bcryptjs').hash('secreto123', 4), email]);
        const c = client(A); await c.get('/login'); const l = await c.post('/login', { email, password: 'secreto123' });
        assert.strictEqual(l.status, 302);
        await c.get('/ajustes');
        assert.strictEqual((await c.post('/ajustes', { site_name: 'NEXORA', brand_color: '#246bfd', paypal_secret: 'PP-SECRETO-NO-MOSTRAR' })).status, 302);
        assert.strictEqual(await stored(), 'PP-SECRETO-NO-MOSTRAR');
        assert.ok((await db.query("SELECT setting_value v FROM site_settings WHERE setting_key = 'paypal_secret'"))[0].v.startsWith('enc:v1:'), 'en la BD va cifrada');
        const g = await c.get('/ajustes');
        assert.ok(!g.text.includes('PP-SECRETO-NO-MOSTRAR'), 'la credencial no debe ir en el HTML');
        assert.ok(g.text.includes('guardada'), 'debe indicar que hay una guardada');
        const r = await c.post('/ajustes', { site_name: 'NEXORA', brand_color: '#246bfd', paypal_secret: '' });
        assert.strictEqual(r.status, 302);
        assert.strictEqual(await stored(), 'PP-SECRETO-NO-MOSTRAR', 'vacío = conservar');
        await db.query("DELETE FROM site_settings WHERE setting_key IN ('paypal_secret')");
      });
    }
  } finally {
    procs.forEach((p) => p.kill());
    for (const f of cleanup) await f();
    await db.query('DELETE FROM users WHERE email LIKE ?', [`f2${stamp}%`]).catch(() => {});
  }
  finish();
})().catch((e) => { failed++; console.log('FAIL - fase 2: ' + e.stack); finish(); });

function finish() {
  console.log(failed ? `\n${failed} comprobación(es) de la fase 2 fallaron` : '\nFase 2: todo en orden');
  process.exit(failed ? 1 : 0);
}
