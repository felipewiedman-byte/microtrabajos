// Fase 4: validación de entradas. Un dato inválido ya no produce "Algo salió mal" (500): se rechaza con un aviso y se vuelve al formulario.
const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const V = require('../lib/validate');
const throws = (f, re) => assert.throws(f, (e) => e instanceof V.InputError && (!re || re.test(e.message)));

(async () => {
  await check('fechas: reales, entre 1900 y 2100 (rechaza 2026-02-31, 2026-13-01, basura)', () => {
    assert.strictEqual(V.date('2024-02-29'), '2024-02-29');
    assert.strictEqual(V.date(''), null); assert.strictEqual(V.date(undefined, { def: 'x' }), 'x');
    for (const bad of ['2026-02-31', '2026-13-01', '26-1-1', 'hoy', '1800-01-01', '2101-01-01', ['2026-01-01']]) throws(() => V.date(bad));
    throws(() => V.date('', { required: true }));
  });
  await check('horas: HH:MM o HH:MM:SS válidas', () => {
    assert.strictEqual(V.time('08:30'), '08:30:00'); assert.strictEqual(V.time('23:59:59'), '23:59:59'); assert.strictEqual(V.time(''), null);
    for (const bad of ['24:00', '8:30', '12:60', 'x']) throws(() => V.time(bad));
  });
  await check('números: decimales con coma, límites de columna DECIMAL, sin NaN/Infinity/notación científica', () => {
    assert.strictEqual(V.num('1,5'), 1.5); assert.strictEqual(V.num('12.345'), 12.35); assert.strictEqual(V.num(''), null);
    for (const bad of ['abc', '1e9999', 'Infinity', 'NaN', '99999999999', '-1']) throws(() => V.num(bad, { min: 0 }));
    throws(() => V.num('25', { max: 24, digits: 4 }));
    throws(() => V.num('', { required: true }));
  });
  await check('enteros, listas y texto', () => {
    assert.strictEqual(V.int('45', { max: 1440 }), 45);
    for (const bad of ['4.5', 'x', '99999999999999999999']) throws(() => V.int(bad));
    throws(() => V.int('2000', { max: 1440 }));
    assert.strictEqual(V.oneOf('alta', ['baja', 'media', 'alta']), 'alta'); assert.strictEqual(V.oneOf('', ['a'], { def: 'media' }), 'media');
    throws(() => V.oneOf('urgentisima', ['baja', 'media', 'alta']));
    assert.strictEqual(V.text('  hola '), 'hola'); assert.strictEqual(V.text('   '), null);
    throws(() => V.text('x'.repeat(300))); throws(() => V.text(['a', 'b'])); throws(() => V.text({ a: 1 }));
    throws(() => V.text('', { required: true }));
  });

  // ---------- Integración (MySQL): ninguna entrada inválida devuelve 500 ----------
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) integración fase 4: no hay MySQL disponible'); process.exit(failed ? 1 : 0); }
  await db.migrate();
  const port = 39000 + Math.floor(Math.random() * 900), B = 'http://127.0.0.1:' + port;
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  const email = `p4${Date.now()}@ej.com`;
  const ck = {}; let tok = '';
  const jar = (r) => r.headers.getSetCookie().forEach((c) => { const kv = c.split(';')[0], i = kv.indexOf('='); ck[kv.slice(0, i)] = kv.slice(i + 1); });
  const cookie = () => Object.entries(ck).map(([k, v]) => k + '=' + v).join('; ');
  const get = async (p) => { const r = await fetch(B + p, { headers: { cookie: cookie() }, redirect: 'manual' }); jar(r); const t = await r.text(); const m = t.match(/name="csrf-token" content="([^"]+)"/) || t.match(/name="_csrf" value="([^"]+)"/); if (m) tok = m[1]; return { status: r.status, text: t }; };
  const post = async (p, body, from) => { const r = await fetch(B + p, { method: 'POST', redirect: 'manual', headers: { cookie: cookie(), 'content-type': 'application/x-www-form-urlencoded', referer: B + (from || p) }, body: new URLSearchParams({ _csrf: tok, ...body }) }); jar(r); await r.text(); return r; };
  let uid;
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(B + '/login'); break; } catch { await sleep(250); } }
    await get('/register'); let r = await post('/register', { name: 'P4', email, password: 'secreto123' });
    assert.strictEqual(r.status, 302);
    uid = (await db.query('SELECT id FROM users WHERE email = ?', [email]))[0].id;
    await get('/dashboard');
    const count = async (t, extra = '') => Number((await db.query(`SELECT COUNT(*) n FROM ${t} WHERE user_id = ? ${extra}`, [uid]))[0].n);
    const bad = [
      ['/tareas', { title: 'x', priority: 'urgentisima' }, 'tasks'],
      ['/tareas', { title: 'x', dueDate: '2026-02-31' }, 'tasks'],
      ['/tareas', { title: 'x'.repeat(400) }, 'tasks'],
      ['/calendario', { title: 'x', eventDate: '2026-13-45' }, 'events'],
      ['/calendario', { title: 'x', eventDate: '2026-05-01', eventTime: '99:99' }, 'events'],
      ['/finanzas', { type: 'gasto', amount: '1e9999', category: 'c' }, 'transactions'],
      ['/finanzas', { type: 'gasto', amount: '99999999999999', category: 'c' }, 'transactions'],
      ['/finanzas', { type: 'gasto', amount: '5', category: 'c', txDate: 'ayer' }, 'transactions'],
      ['/finanzas/presupuesto', { category: 'c', monthlyLimit: '999999999999999' }, 'budgets'],
      ['/salud/registro', { weightKg: '9999999', logDate: '2026-01-01' }, 'health_logs'],
      ['/salud/registro', { mood: 'furioso' }, 'health_logs'],
      ['/salud/citas', { title: 'x', apptDate: 'x' }, 'medical_appointments'],
      ['/estudios/sesiones', { minutes: '99999999999' }, 'study_sessions'],
      ['/estudios/sesiones', { minutes: '30', sessionDate: '2026-99-99' }, 'study_sessions'],
      ['/estudios/objetivos', { title: 'x', dueDate: 'nunca' }, 'learning_goals'],
      ['/nutricion/registro', { mealType: 'almuerzo', title: 'x', logDate: 'x' }, 'meal_logs'],
      ['/habitos', { title: 'x', itemDate: '2026-02-30' }, 'module_items'],
      ['/fitness', { title: 'x', numberValue: 'mucho' }, 'module_items'],
      ['/trabajo', { title: 'x', itemDate: '31/12/2026' }, 'module_items'],
    ];
    for (const [url, body, table] of bad) {
      await check(`entrada inválida en ${url} (${Object.entries(body).map(([k, v]) => k + '=' + String(v).slice(0, 12)).join(', ')}): redirige con aviso, sin 500 y sin guardar`, async () => {
        const before = await count(table);
        const resp = await post(url, body);
        assert.strictEqual(resp.status, 302, 'estado ' + resp.status);
        assert.ok(String(resp.headers.get('location')).startsWith(url.startsWith('/estudios') ? '/estudios' : url.startsWith('/nutricion') ? '/nutricion' : url.startsWith('/salud') ? '/salud' : url.startsWith('/finanzas') ? '/finanzas' : url), 'redirige a ' + resp.headers.get('location'));
        assert.strictEqual(await count(table), before, 'no debía guardar nada');
      });
    }
    await check('entradas válidas siguen funcionando (tarea, evento, gasto con coma decimal, sesión de estudio)', async () => {
      assert.strictEqual((await post('/tareas', { title: 'Ok', dueDate: '2026-12-31', priority: 'alta', area: 'Casa' })).status, 302);
      assert.strictEqual((await post('/calendario', { title: 'Ok', eventDate: '2026-12-31', eventTime: '08:30' })).status, 302);
      assert.strictEqual((await post('/finanzas', { type: 'gasto', amount: '12,5', category: 'Comida' })).status, 302);
      assert.strictEqual((await post('/estudios/sesiones', { minutes: '45' })).status, 302);
      assert.strictEqual(await count('tasks'), 1); assert.strictEqual(await count('events'), 1);
      assert.strictEqual(Number((await db.query('SELECT amount a FROM transactions WHERE user_id = ?', [uid]))[0].a), 12.5);
      assert.strictEqual(await count('study_sessions'), 1);
    });
    await check('barrido: ninguna ruta POST autenticada responde 500 a campos basura', async () => {
      const fs = require('fs');
      const src = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
      const routes = [...src.matchAll(/^app\.post\('([^']+)'/gm)].map((m) => m[1]).filter((r) => !/login|register|logout|webhooks|tienda|push|asistente|familia\/unirse/.test(r));
      const junk = { title: 'x', name: 'x', category: 'x', amount: 'abc', kcal: 'zz', minutes: 'q', dueDate: 'zz', eventDate: 'zz', itemDate: 'zz', numberValue: 'zz', balance: 'zz', target: 'zz', deadline: 'zz', startDate: 'zz', payDay: '99', installment: 'zz', rate: 'zz', payDate: 'zz', priority: 'zz', status: 'zz', progressPct: 'zz', mood: 'zz', type: 'zz', dayOfWeek: 'zz', mealType: 'zz', recipeId: 'zz', courseId: 'zz', url: 'javascript:alert(1)' };
      const fails = [];
      for (const r0 of routes) { const resp = await post(r0.replace(/:\w+/g, '999999'), junk); if (resp.status >= 500) fails.push(r0 + ' ' + resp.status); }
      assert.deepStrictEqual(fails, [], 'rutas con 500: ' + fails.join(', '));
    });
    await check('un curso ajeno o inexistente no se puede vincular (se guarda sin curso, sin error)', async () => {
      assert.strictEqual((await post('/estudios/sesiones', { minutes: '10', courseId: '999999999' })).status, 302);
      const rows = await db.query('SELECT course_id FROM study_sessions WHERE user_id = ? AND minutes = 10', [uid]);
      assert.strictEqual(rows.length, 1); assert.strictEqual(rows[0].course_id, null);
    });
  } finally {
    srv.kill();
    try { if (uid) await db.query('DELETE FROM users WHERE id = ?', [uid]); } catch { /* ya borrado */ }
  }
  if (failed) { console.log(failed + ' prueba(s) de la fase 4 fallaron'); process.exit(1); }
  console.log('Fase 4: todo en orden');
  process.exit(0);
})();
