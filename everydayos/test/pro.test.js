// Life Pro: topes del plan gratis, secciones solo Pro, y que el pago de una orden suma tiempo UNA sola vez (y se acumula al renovar).
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const finish = () => { console.log(failed ? `\n${failed} comprobación(es) de Life Pro fallaron` : '\nLife Pro: todo en orden'); process.exit(failed ? 1 : 0); };
(async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) Life Pro: no hay MySQL disponible'); return finish(); }
  await db.migrate();
  const pro = require('../lib/pro'), store = require('../lib/store'), orders = require('../lib/orders');
  const email = `pro-test-${Date.now()}@example.com`, pass = 'Prueba-segura-123';
  const { registerUser } = require('../lib/auth');
  await registerUser({ name: 'Prueba Pro', email, password: pass });
  const [u] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
  const uid = u.id;
  const prods = await db.query("SELECT * FROM products WHERE type = 'pro' ORDER BY pro_months");
  const port = 39900 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + port;
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  let cookie = '', uid2 = 0, gid = 0;
  const req = async (p, o = {}) => {
    const r = await fetch(B + p, { redirect: 'manual', ...o, headers: { cookie, ...(o.headers || {}) } });
    const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; ');
    return { status: r.status, loc: r.headers.get('location') || '', body: await r.text() };
  };
  const token = async () => (/name="csrf-token" content="([^"]+)"/.exec((await req('/dashboard')).body) || [])[1];
  const post = async (p, form) => { const t = await token(); return req(p, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-csrf-token': t }, body: new URLSearchParams({ ...form, _csrf: t }) }); };
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + "/login"); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    await req('/login'); const lt = (/name="_csrf" value="([^"]+)"|name="csrf-token" content="([^"]+)"/.exec((await req('/login')).body) || []); const t0 = lt[1] || lt[2];
    const li = await req('/login', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-csrf-token': t0 }, body: new URLSearchParams({ email, password: pass, _csrf: t0 }) });
    assert.ok(li.status === 302 && li.loc.includes('/dashboard'), 'no se pudo iniciar sesión de prueba: ' + li.status + ' ' + li.loc);
    await check('existen los 3 productos Pro (1, 3 y 12 meses)', () => assert.deepStrictEqual(prods.map((p) => p.pro_months), [1, 3, 12]));
    await check('la Tienda no lista los productos Pro (van en /pro)', async () => { const h = (await req('/tienda')).body; assert.ok(!h.includes('Life Pro · 1 mes')); });
    await check('gratis: secciones Pro redirigen a /pro', async () => { for (const s of ['asistente', 'deudas', 'familia', 'documentos']) { const r = await req('/' + s); assert.ok(r.status === 302 && r.loc.startsWith('/pro?need=' + s), s + ' -> ' + r.status + ' ' + r.loc); } });
    await check('gratis: /pro se ve con los 3 precios', async () => { const r = await req('/pro'); assert.strictEqual(r.status, 200); assert.ok(r.body.includes('11.990') && r.body.includes('Plan gratis')); });
    const lim = await pro.limits();
    await check('gratis: las tareas topan en el límite y no se borra nada', async () => {
      for (let i = 0; i < lim.tasks; i++) await post('/tareas', { title: 'tarea ' + i });
      assert.strictEqual(await pro.usage.tasks(uid), lim.tasks);
      const r = await post('/tareas', { title: 'una de más' }); assert.ok(r.loc.startsWith('/pro?limit='), r.loc);
      assert.strictEqual(await pro.usage.tasks(uid), lim.tasks);
    });
    await check('gratis: hábitos topan, pero repetir uno existente sí se puede', async () => {
      for (let i = 0; i < lim.habits; i++) await post('/habitos', { title: 'habito ' + i });
      const r = await post('/habitos', { title: 'habito nuevo' }); assert.ok(r.loc.startsWith('/pro?limit='), r.loc);
      const ok = await post('/habitos', { title: 'HABITO 0' }); assert.ok(!ok.loc.startsWith('/pro'), ok.loc);
    });
    await check('gratis: metas de ahorro topan', async () => {
      for (let i = 0; i < lim.goals; i++) await post('/ahorro', { title: 'meta ' + i, target: '100000' });
      const r = await post('/ahorro', { title: 'meta extra', target: '100000' }); assert.ok(r.loc.startsWith('/pro?limit='), r.loc + ' ' + (await pro.usage.goals(uid)));
    });
    await check('gratis: "ver todo el historial" lleva a /pro; lo reciente sigue abierto', async () => {
      for (const p of ['/habitos?todo=1', '/tareas?todas=1', '/fitness?todo=1']) { const r = await req(p); assert.ok(r.status === 302 && r.loc.startsWith('/pro?limit='), p + ' -> ' + r.status + ' ' + r.loc); }
      assert.strictEqual((await req('/habitos')).status, 200); assert.strictEqual((await req('/tareas')).status, 200);
      assert.strictEqual((await req('/estadisticas')).status, 200);
    });
    // Pago: se cierra una orden de 1 mes dos veces (retorno + webhook) y suma una sola vez.
    const mk = async (p) => (await db.query("INSERT INTO orders (user_id, product_id, provider, amount_cents, currency, status) VALUES (?, ?, 'paypal', ?, ?, 'pendiente')", [uid, p.id, p.price_cents, p.currency])).insertId;
    const o1 = await mk(prods[0]);
    await check('pagar Pro 1 mes: se activa y cerrar la misma orden otra vez NO suma de nuevo', async () => {
      await orders.settleOrder(o1, 'REF-A'); await orders.settleOrder(o1, 'REF-A');
      const [r] = await db.query('SELECT pro_until, plan, TIMESTAMPDIFF(DAY, NOW(), pro_until) d FROM users WHERE id = ?', [uid]);
      assert.strictEqual(r.plan, 'pro'); assert.ok(r.d >= 27 && r.d <= 31, 'dias=' + r.d);
    });
    await check('Pro activo: las secciones Pro abren (usuario nuevo, sin caché del servidor)', async () => {
      const email2 = `pro-test2-${Date.now()}@example.com`; await registerUser({ name: 'Prueba Pro 2', email: email2, password: pass });
      const [u2] = await db.query('SELECT id FROM users WHERE email = ?', [email2]); uid2 = u2.id;
      await pro.extend(uid2, 1);
      cookie = ''; await req('/login'); const l2 = /name="_csrf" value="([^"]+)"|name="csrf-token" content="([^"]+)"/.exec((await req('/login')).body) || []; const t2 = l2[1] || l2[2];
      await req('/login', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-csrf-token': t2 }, body: new URLSearchParams({ email: email2, password: pass, _csrf: t2 }) });
      const r = await req('/asistente'); assert.strictEqual(r.status, 200, r.status + ' ' + r.loc);
      const t = await post('/tareas', { title: 'x' }); assert.ok(!t.loc.startsWith('/pro'), t.loc);
    });
    await check('renovar antes de vencer SUMA los meses (1 + 3 = ~4 meses)', async () => {
      const o2 = await mk(prods[1]); await orders.settleOrder(o2, 'REF-B');
      const [r] = await db.query('SELECT TIMESTAMPDIFF(DAY, NOW(), pro_until) d FROM users WHERE id = ?', [uid]);
      assert.ok(r.d >= 117 && r.d <= 124, 'dias=' + r.d);
    });
    await check('al vencer Pro: isPro es falso y no se borra ningún dato', async () => {
      const before = await pro.usage.tasks(uid);
      assert.strictEqual(pro.isPro({ pro_until: new Date(Date.now() - 86400000) }), false);
      assert.strictEqual(pro.isPro({ pro_until: new Date(Date.now() + 86400000) }), true);
      assert.strictEqual(await pro.usage.tasks(uid), before);
    });
    await check('el admin puede regalar Pro con "Otorgar producto" (orden manual): suma tiempo una vez', async () => {
      const [pm] = prods; const em = `pro-gift-${Date.now()}@example.com`; await registerUser({ name: 'Regalo', email: em, password: pass });
      const [g] = await db.query('SELECT id FROM users WHERE email = ?', [em]); gid = g.id;
      const o = (await db.query("INSERT INTO orders (user_id, product_id, provider, amount_cents, currency, status, paid_at) VALUES (?, ?, 'manual', 0, ?, 'pagado', NOW())", [gid, pm.id, pm.currency])).insertId;
      assert.strictEqual(await store.grantPurchase(gid, pm, o), true); assert.strictEqual(await store.grantPurchase(gid, pm, o), false);
      const [r] = await db.query('SELECT TIMESTAMPDIFF(DAY, NOW(), pro_until) d FROM users WHERE id = ?', [gid]); assert.ok(r.d >= 27 && r.d <= 31, 'dias=' + r.d);
    });
    await check('aviso de vencimiento: llega 1 sola vez por correo a quien vence en menos de 3 días', async () => {
      const net = require('net'), got = [];
      const smtp = net.createServer((c) => { let data = false, buf = ''; c.write('220 x ESMTP\r\n'); c.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2);
        if (data) { if (l === '.') { data = false; c.write('250 ok\r\n'); } else got.push(l); continue; }
        if (/^EHLO|^HELO/i.test(l)) c.write('250-x\r\n250 AUTH PLAIN LOGIN\r\n'); else if (/^AUTH/i.test(l)) c.write('235 ok\r\n'); else if (/^DATA/i.test(l)) { data = true; c.write('354 go\r\n'); } else if (/^QUIT/i.test(l)) { c.write('221 bye\r\n'); c.end(); } else c.write('250 ok\r\n'); } }); });
      await new Promise((r) => smtp.listen(0, '127.0.0.1', r));
      const settings = require('../lib/settings'), prev = await settings.getAllSettings();
      await settings.setSettings({ smtp_host: '127.0.0.1', smtp_port: String(smtp.address().port), smtp_user: 'u', smtp_pass: 'p', smtp_from: 'a@b.com' });
      try {
        await db.query('UPDATE users SET pro_until = DATE_ADD(NOW(), INTERVAL 2 DAY), pro_notified = NULL WHERE id = ?', [gid]);
        const notify = require('../lib/notify');
        await notify.processProExpiry(); await notify.processProExpiry();
        const body = got.join('\n'); assert.ok(body.includes('Life Pro vence'), 'no llegó el correo'); assert.strictEqual((body.match(/Subject: Tu Life Pro vence pronto/g) || []).length, 1, 'debe llegar una sola vez');
        const [r] = await db.query('SELECT pro_notified IS NOT NULL n FROM users WHERE id = ?', [gid]); assert.strictEqual(Number(r.n), 1);
      } finally { await settings.setSettings({ smtp_host: prev.smtp_host || '', smtp_port: prev.smtp_port || '587', smtp_user: prev.smtp_user || '', smtp_pass: prev.smtp_pass || '', smtp_from: prev.smtp_from || '' }); smtp.close(); }
    });
  } finally {
    srv.kill();
    await db.query('DELETE FROM users WHERE id IN (?, ?, ?)', [uid, uid2 || 0, gid || 0]);
  }
  finish();
})().catch((e) => { failed++; console.log('FAIL - Life Pro: ' + e.stack); finish(); });
