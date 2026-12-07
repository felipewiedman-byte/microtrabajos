// Fase 6: limpieza. Administradores y contraseña, tope de planes activos, módulos de rutas, dependencias y archivos sobrantes.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await check('repositorio: sin srv.log versionado ni node-cron sin usar; los logs se ignoran', () => {
    const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT }).toString().split('\n');
    assert.ok(!tracked.some((f) => /\.log$/.test(f)), 'hay .log versionado');
    assert.ok(/^\*\.log$/m.test(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')));
    assert.ok(!('node-cron' in (require('../package.json').dependencies || {})));
  });
  await check('server.js ya no concentra todo: las secciones viven en routes/ y el orden de rutas se conserva (el comodín /:mod va al final)', () => {
    const files = fs.readdirSync(path.join(ROOT, 'routes')).filter((f) => f.endsWith('.js'));
    assert.ok(files.length >= 6);
    const main = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
    assert.ok(main.split('\n').length < 1300, 'server.js sigue enorme');
    for (const f of files) assert.ok(main.includes(`require('./routes/${f.replace(/\.js$/, '')}')(app, routeCtx)`), f + ' sin registrar');
    assert.ok(main.indexOf("app.get('/:mod'") > main.indexOf("require('./routes/salud')"), '/:mod debe ir después de las rutas específicas');
  });
  await check('fechas: un solo conjunto de helpers (plans, weekly e insights usan lib/dates)', () => {
    for (const f of ['plans', 'weekly', 'insights']) assert.ok(/require\('\.\/dates'\)/.test(fs.readFileSync(path.join(ROOT, 'lib', f + '.js'), 'utf8')), f);
  });

  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) integración fase 6: no hay MySQL disponible'); process.exit(failed ? 1 : 0); }
  await db.migrate();
  const bcrypt = require('bcryptjs');
  const plans = require('../lib/plans');
  const packs = require('../lib/packs');
  const stamp = Date.now();
  const uids = [], adminIds = [], prods = [], procs = [];
  try {
    await check('plan comprado con 8 activos: se entrega igual, pero queda en "cerrados" y se puede iniciar al reiniciar', async () => {
      const u = (await db.query('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', ['P6', `p6${stamp}@ej.com`, 'x'])).insertId; uids.push(u);
      const key = packs.PACKS[0].key;
      assert.ok(key, 'hay al menos un plan en el catálogo');
      const mk = async (i) => { const r = await db.query("INSERT INTO products (type, title, price_cents, currency, status, pack_key) VALUES ('otro', ?, 0, 'COP', 'activo', ?)", [`P6 plan ${i} ${stamp}`, key]); prods.push(r.insertId); return { id: r.insertId, title: 'P6 plan ' + i, pack_key: key }; };
      for (let i = 0; i < plans.MAX_ACTIVE; i++) assert.ok(await plans.activate(u, await mk(i), '2026-12-07'), 'activa el plan ' + i);
      const extra = await mk(99);
      const id = await plans.activate(u, extra, '2026-12-07');
      assert.ok(id, 'el cliente pagó: el plan se crea siempre');
      assert.strictEqual((await db.query('SELECT status s FROM user_plans WHERE id = ?', [id]))[0].s, 'abandonado');
      assert.strictEqual(Number((await db.query("SELECT COUNT(*) n FROM user_plans WHERE user_id = ? AND status = 'activo'", [u]))[0].n), plans.MAX_ACTIVE);
      const r = await plans.restart(u, id, '2026-12-07');
      assert.ok(r.error, 'con el tope lleno no se puede reiniciar');
      await db.query("UPDATE user_plans SET status = 'abandonado' WHERE user_id = ? AND id <> ? LIMIT 1", [u, id]);
      assert.ok((await plans.restart(u, id, '2026-12-07')).ok, 'al cerrar uno, sí');
    });

    // ----- Administradores -----
    const bcryptHash = await bcrypt.hash('secreto123', 4);
    const adm = (await db.query('INSERT INTO admins (email, password_hash, name) VALUES (?, ?, ?)', [`p6a${stamp}@ej.com`, bcryptHash, 'A1'])).insertId; adminIds.push(adm);
    const port = 39600 + Math.floor(Math.random() * 300), A = 'http://127.0.0.1:' + port;
    procs.push(spawn(process.execPath, ['admin/server.js'], { cwd: ROOT, env: { ...process.env, ADMIN_PORT: String(port) }, stdio: 'ignore' }));
    for (let i = 0; i < 40; i++) { try { await fetch(A + '/login'); break; } catch { await sleep(250); } }
    const mkClient = () => {
      const ck = {}; let tok = '';
      const jar = (r) => r.headers.getSetCookie().forEach((c) => { const kv = c.split(';')[0], i = kv.indexOf('='); ck[kv.slice(0, i)] = kv.slice(i + 1); });
      const cookie = () => Object.entries(ck).map(([k, v]) => k + '=' + v).join('; ');
      return {
        async get(p) { const r = await fetch(A + p, { headers: { cookie: cookie() }, redirect: 'manual' }); jar(r); const t = await r.text(); const m = t.match(/name="csrf-token" content="([^"]+)"/) || t.match(/name="_csrf" value="([^"]+)"/); if (m) tok = m[1]; return { status: r.status, text: t, loc: r.headers.get('location') }; },
        async post(p, body) { const r = await fetch(A + p, { method: 'POST', redirect: 'manual', headers: { cookie: cookie(), 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: tok, ...body }) }); jar(r); await r.text(); return { status: r.status, loc: r.headers.get('location') }; },
      };
    };
    const c1 = mkClient(), c2 = mkClient();
    await c1.get('/login'); assert.strictEqual((await c1.post('/login', { email: `p6a${stamp}@ej.com`, password: 'secreto123' })).status, 302);
    await c2.get('/login'); await c2.post('/login', { email: `p6a${stamp}@ej.com`, password: 'secreto123' });
    await check('admin: crear otro administrador (correo repetido y clave corta se rechazan con aviso)', async () => {
      await c1.get('/administradores');
      await c1.post('/administradores', { name: 'A2', email: `p6b${stamp}@ej.com`, password: 'otraclave123' });
      const b = (await db.query('SELECT id FROM admins WHERE email = ?', [`p6b${stamp}@ej.com`]))[0]; assert.ok(b); adminIds.push(b.id);
      await c1.post('/administradores', { name: 'A2', email: `p6b${stamp}@ej.com`, password: 'otraclave123' });
      await c1.post('/administradores', { name: 'A3', email: `p6c${stamp}@ej.com`, password: '123' });
      assert.strictEqual(Number((await db.query('SELECT COUNT(*) n FROM admins WHERE email IN (?, ?)', [`p6b${stamp}@ej.com`, `p6c${stamp}@ej.com`]))[0].n), 1);
    });
    await check('admin: cambiar mi contraseña exige la actual, valida la nueva y cierra mis otras sesiones', async () => {
      await c1.get('/administradores');
      await c1.post('/administradores/clave', { actual: 'incorrecta', nueva: 'nuevaclave123', repetir: 'nuevaclave123' });
      assert.ok(await bcrypt.compare('secreto123', (await db.query('SELECT password_hash h FROM admins WHERE id = ?', [adm]))[0].h), 'con la actual mal no cambia');
      await c1.post('/administradores/clave', { actual: 'secreto123', nueva: 'corta', repetir: 'corta' });
      await c1.post('/administradores/clave', { actual: 'secreto123', nueva: 'nuevaclave123', repetir: 'distinta12345' });
      assert.ok(await bcrypt.compare('secreto123', (await db.query('SELECT password_hash h FROM admins WHERE id = ?', [adm]))[0].h), 'clave corta o distinta no cambia');
      await c1.post('/administradores/clave', { actual: 'secreto123', nueva: 'nuevaclave123', repetir: 'nuevaclave123' });
      assert.ok(await bcrypt.compare('nuevaclave123', (await db.query('SELECT password_hash h FROM admins WHERE id = ?', [adm]))[0].h));
      assert.strictEqual((await c1.get('/administradores')).status, 200, 'esta sesión sigue activa');
      const other = await c2.get('/administradores');
      assert.strictEqual(other.status, 302, 'la otra sesión se cerró'); assert.ok(/login/.test(other.loc));
    });
    await check('admin: no puede eliminarse a sí mismo y nunca queda el panel sin administradores', async () => {
      await c1.get('/administradores');
      await c1.post(`/administradores/${adm}/eliminar`, {});
      assert.strictEqual((await db.query('SELECT id FROM admins WHERE id = ?', [adm])).length, 1);
      const [b] = await db.query('SELECT id FROM admins WHERE email = ?', [`p6b${stamp}@ej.com`]);
      await c1.post(`/administradores/${b.id}/eliminar`, {});
      assert.strictEqual((await db.query('SELECT id FROM admins WHERE id = ?', [b.id])).length, 0, 'se puede eliminar a otro');
    });
  } finally {
    procs.forEach((p) => p.kill());
    try {
      if (uids.length) await db.query(`DELETE FROM users WHERE id IN (${uids.map(() => '?').join(',')})`, uids);
      if (prods.length) await db.query(`DELETE FROM products WHERE id IN (${prods.map(() => '?').join(',')})`, prods);
      await db.query('DELETE FROM admins WHERE email LIKE ?', [`p6%${stamp}@ej.com`]);
      await db.query('DELETE FROM admin_audit WHERE target LIKE ?', [`%p6%${stamp}%`]);
    } catch { /* limpieza */ }
  }
  if (failed) { console.log(failed + ' prueba(s) de la fase 6 fallaron'); process.exit(1); }
  console.log('Fase 6: todo en orden');
  process.exit(0);
})();
