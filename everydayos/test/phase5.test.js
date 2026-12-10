// Fase 5: admin y archivos. Retención de backups, push, borrado completo de cuentas, subida de documentos y panel admin.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { gfsStale } = require('../scripts/upload-backup');

function client(base) {
  const ck = {}; let tok = '';
  const jar = (r) => r.headers.getSetCookie().forEach((c) => { const kv = c.split(';')[0], i = kv.indexOf('='); ck[kv.slice(0, i)] = kv.slice(i + 1); });
  const cookie = () => Object.entries(ck).map(([k, v]) => k + '=' + v).join('; ');
  return {
    async get(p) { const r = await fetch(base + p, { headers: { cookie: cookie() }, redirect: 'manual' }); jar(r); const t = await r.text(); const m = t.match(/name="csrf-token" content="([^"]+)"/) || t.match(/name="_csrf" value="([^"]+)"/); if (m) tok = m[1]; return { status: r.status, text: t, loc: r.headers.get('location') }; },
    async post(p, body) { const r = await fetch(base + p, { method: 'POST', redirect: 'manual', headers: { cookie: cookie(), 'content-type': 'application/x-www-form-urlencoded', referer: base + '/x' }, body: new URLSearchParams({ _csrf: tok, ...body }) }); jar(r); const t = await r.text(); return { status: r.status, text: t, loc: r.headers.get('location') }; },
    async upload(p, fields, file) { const fd = new FormData(); Object.entries(fields).forEach(([k, v]) => fd.append(k, v)); if (file) fd.append('file', new Blob([file.data], { type: file.type }), file.name); const r = await fetch(base + p, { method: 'POST', redirect: 'manual', headers: { cookie: cookie(), 'x-csrf-token': tok }, body: fd }); jar(r); await r.text(); return { status: r.status, loc: r.headers.get('location') }; },
  };
}
async function waitUp(base, p = '/login') { for (let i = 0; i < 40; i++) { try { await fetch(base + p); return; } catch { await sleep(250); } } throw new Error('el servidor no arrancó'); }

(async () => {
  await check('backups: retención 7 diarios + 4 semanales + 3 mensuales, separada para base y archivos, siempre queda el último', () => {
    const mk = (kind, d) => ({ Key: `backups/nexora/everydayos_${d.toISOString().slice(0, 10).replace(/-/g, '')}_030000_${'a'.repeat(16)}.${kind}.gz.enc`, LastModified: d });
    const objs = [];
    for (let i = 0; i < 120; i++) objs.push(mk('sql', new Date(Date.UTC(2026, 11, 7) - i * 86400000 + 3 * 3600000)));
    const stale = gfsStale(objs);
    const kept = objs.length - stale.length;
    assert.ok(kept >= 9 && kept <= 14, 'se conservan ' + kept);
    assert.ok(!stale.includes(objs[0].Key), 'el más reciente nunca se borra');
    for (let i = 0; i < 7; i++) assert.ok(!stale.includes(objs[i].Key), 'los 7 últimos días se conservan');
    assert.ok(stale.includes(objs[20].Key), 'un respaldo diario de hace 20 días (no es el de su semana) sobra');
    assert.deepStrictEqual(gfsStale([{ Key: 'backups/nexora/otro-archivo.txt', LastModified: new Date() }]), [], 'nunca toca lo que no es nuestro');
    assert.deepStrictEqual(gfsStale([objs[0]]), [], 'con uno solo no borra nada');
    const mixed = [...objs.slice(0, 3), mk('tar', new Date(Date.UTC(2026, 11, 6)))];
    assert.deepStrictEqual(gfsStale(mixed), [], 'base y archivos no se pisan entre sí');
  });
  await check('push: las llaves VAPID se releen antes de cada envío y un fallo no marca el recordatorio como enviado', () => {
    const n = fs.readFileSync(path.join(ROOT, 'lib/notify.js'), 'utf8');
    assert.ok(/async function sendPush[\s\S]{0,200}await configureWebPush\(\)/.test(n), 'sendPush debe reconfigurar');
    assert.ok(/=== false\) ok = false/.test(n), 'push sin configurar se reintenta');
  });

  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) integración fase 5: no hay MySQL disponible'); process.exit(failed ? 1 : 0); }
  await db.migrate();
  const bcrypt = require('bcryptjs');
  const account = require('../lib/account');
  const stamp = Date.now();
  const uids = [], procs = [];
  let adminId = null, productId = null;
  const mkUser = async (tag) => { const r = await db.query('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', ['P5' + tag, `p5${tag}${stamp}@ej.com`, await bcrypt.hash('secreto123', 4)]); uids.push(r.insertId); return r.insertId; };
  try {
    await check('borrar cuenta: elimina datos, archivos subidos y hogar (pasa el dueño o borra el hogar vacío)', async () => {
      const a = await mkUser('a'), b = await mkUser('b'), c = await mkUser('c');
      const h = await db.query("INSERT INTO households (name, owner_id) VALUES ('Casa', ?)", [a]);
      await db.query('INSERT INTO household_members (user_id, household_id) VALUES (?, ?), (?, ?)', [a, h.insertId, b, h.insertId]);
      const h2 = await db.query("INSERT INTO households (name, owner_id) VALUES ('Sola', ?)", [c]);
      await db.query('INSERT INTO household_members (user_id, household_id) VALUES (?, ?)', [c, h2.insertId]);
      await db.query("INSERT INTO household_items (household_id, kind, title, item_date) VALUES (?, 'tarea', 'x', CURDATE())", [h2.insertId]).catch(() => {});
      for (const id of [a, c]) for (const d of ['documents', 'profile']) { const dir = path.join(ROOT, 'uploads', d, String(id)); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'f.txt'), 'x'); }
      assert.strictEqual(await account.deleteUserAccount(a), true);
      assert.strictEqual((await db.query('SELECT owner_id FROM households WHERE id = ?', [h.insertId]))[0].owner_id, b, 'el hogar pasa al otro miembro');
      assert.ok(!fs.existsSync(path.join(ROOT, 'uploads/documents', String(a))) && !fs.existsSync(path.join(ROOT, 'uploads/profile', String(a))), 'archivos del usuario borrados');
      assert.strictEqual(await account.deleteUserAccount(c), true);
      assert.strictEqual((await db.query('SELECT id FROM households WHERE id = ?', [h2.insertId])).length, 0, 'hogar vacío borrado');
      assert.strictEqual((await db.query('SELECT id FROM household_items WHERE household_id = ?', [h2.insertId])).length, 0, 'sin items huérfanos');
      assert.strictEqual(await account.deleteUserAccount(a), false, 'una cuenta ya borrada no falla');
      await db.query('DELETE FROM households WHERE id = ?', [h.insertId]);
    });

    // ----- Subida de documentos (app de usuarios) -----
    const port = 39000 + Math.floor(Math.random() * 400), B = 'http://127.0.0.1:' + port;
    procs.push(spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' }));
    await waitUp(B);
    const u = client(B);
    await u.get('/register'); await u.post('/register', { name: 'P5 Doc', email: `p5doc${stamp}@ej.com`, password: 'secreto123' });
    const uid = (await db.query('SELECT id FROM users WHERE email = ?', [`p5doc${stamp}@ej.com`]))[0].id; uids.push(uid);
    await db.query('UPDATE users SET pro_until = DATE_ADD(NOW(), INTERVAL 1 DAY) WHERE id = ?', [uid]);
    await u.get('/documentos');
    const docs = async () => Number((await db.query('SELECT COUNT(*) n FROM documents WHERE user_id = ?', [uid]))[0].n);
    await check('documentos: tipo no permitido => aviso y no se crea el documento sin archivo', async () => {
      const r = await u.upload('/documentos', { title: 'Malo' }, { name: 'a.exe', type: 'application/x-msdownload', data: 'MZ' });
      assert.strictEqual(r.status, 302); assert.strictEqual(await docs(), 0);
    });
    await check('documentos: firma real distinta al tipo declarado (texto disfrazado de PDF) => rechazado y sin archivo en disco', async () => {
      const r = await u.upload('/documentos', { title: 'Falso' }, { name: 'a.pdf', type: 'application/pdf', data: 'esto no es un pdf' });
      assert.strictEqual(r.status, 302); assert.strictEqual(await docs(), 0);
      const dir = path.join(ROOT, 'uploads/documents', String(uid));
      assert.ok(!fs.existsSync(dir) || fs.readdirSync(dir).length === 0, 'el archivo rechazado se borra');
    });
    await check('documentos: PDF real se guarda; carpeta ajena y fecha inválida no rompen', async () => {
      const r = await u.upload('/documentos', { title: 'Bueno', folderId: '99999999', expiresAt: '2026-12-31' }, { name: 'b.pdf', type: 'application/pdf', data: '%PDF-1.4\n1 0 obj' });
      assert.strictEqual(r.status, 302); assert.strictEqual(await docs(), 1);
      assert.strictEqual((await db.query('SELECT folder_id f FROM documents WHERE user_id = ?', [uid]))[0].f, null, 'carpeta inexistente => sin carpeta');
      const r2 = await u.upload('/documentos', { title: 'Fecha', expiresAt: '2026-13-45' }, null);
      assert.strictEqual(r2.status, 302); assert.strictEqual(await docs(), 1, 'fecha inválida no guarda');
    });
    await check('documentos: la cuota por usuario bloquea nuevas subidas', async () => {
      await db.query("UPDATE documents SET file_size = 301 * 1024 * 1024 WHERE user_id = ?", [uid]);
      const before = await docs();
      const r = await u.upload('/documentos', { title: 'Extra' }, { name: 'c.txt', type: 'text/plain', data: 'hola' });
      assert.strictEqual(r.status, 302); assert.strictEqual(await docs(), before);
      await db.query("UPDATE documents SET file_size = 100 WHERE user_id = ?", [uid]);
    });

    // ----- Panel admin -----
    const aport = 39500 + Math.floor(Math.random() * 400), A = 'http://127.0.0.1:' + aport;
    const adminEmail = `p5adm${stamp}@ej.com`;
    adminId = (await db.query('INSERT INTO admins (email, password_hash, name) VALUES (?, ?, ?)', [adminEmail, await bcrypt.hash('secreto123', 4), 'Adm'])).insertId;
    procs.push(spawn(process.execPath, ['admin/server.js'], { cwd: ROOT, env: { ...process.env, ADMIN_PORT: String(aport) }, stdio: 'ignore' }));
    await waitUp(A);
    const ad = client(A);
    await ad.get('/login'); let r = await ad.post('/login', { email: adminEmail, password: 'secreto123' });
    assert.strictEqual(r.status, 302, 'login admin');
    const pr = await db.query("INSERT INTO products (type, title, price_cents, currency, status) VALUES ('otro', ?, 1000, 'USD', 'activo')", ['P5 prod ' + stamp]);
    productId = pr.insertId;
    const buyer = await mkUser('buyer');
    await check('admin: ingresos separados por moneda (COP y USD no se suman) y manual no cuenta como venta', async () => {
      await db.query("INSERT INTO orders (user_id, product_id, provider, amount_cents, currency, status, paid_at) VALUES (?, ?, 'paypal', 1000, 'USD', 'pagado', NOW()), (?, ?, 'mercadopago', 5000000, 'COP', 'pagado', NOW())", [buyer, productId, buyer, productId]);
      const d = await ad.get('/dashboard');
      assert.strictEqual(d.status, 200);
      assert.ok(/USD \$10/.test(d.text) && /COP \$50\.000/.test(d.text.replace(/&nbsp;/g, ' ')), 'una cifra por moneda');
    });
    await check('admin: ventas con filtros y paginación; una orden pagada sin entrega se repara con un clic', async () => {
      const v = await ad.get('/ventas?estado=pagado&q=' + encodeURIComponent(`p5buyer${stamp}`));
      assert.strictEqual(v.status, 200); assert.ok(/Sin entrega: reparar/.test(v.text), 'muestra la acción de reparar');
      assert.strictEqual((await ad.get('/ventas?estado=inventado&p=abc&desde=x')).status, 200, 'filtros basura no rompen');
      const oid = (await db.query("SELECT id FROM orders WHERE user_id = ? AND currency = 'USD'", [buyer]))[0].id;
      await ad.post('/ventas/' + oid + '/entregar', {});
      assert.strictEqual((await db.query('SELECT id FROM purchases WHERE user_id = ? AND product_id = ?', [buyer, productId])).length, 1, 'ya tiene su compra');
      assert.ok(!/Sin entrega: reparar/.test((await ad.get(`/ventas?q=p5buyer${stamp}`)).text), 'ya no hay pendientes de entrega');
    });
    await check('admin: otorgar un producto a mano queda como orden manual de $0 y no se repite', async () => {
      const to = await mkUser('gift');
      await ad.get('/usuarios');
      await ad.post('/usuarios/otorgar', { email: `p5gift${stamp}@ej.com`, product_id: String(productId) });
      assert.strictEqual((await db.query('SELECT id FROM purchases WHERE user_id = ?', [to])).length, 1);
      const o = (await db.query("SELECT provider, amount_cents FROM orders WHERE user_id = ?", [to]))[0];
      assert.strictEqual(o.provider, 'manual'); assert.strictEqual(Number(o.amount_cents), 0);
      await ad.post('/usuarios/otorgar', { email: `p5gift${stamp}@ej.com`, product_id: String(productId) });
      assert.strictEqual((await db.query('SELECT id FROM purchases WHERE user_id = ?', [to])).length, 1, 'no duplica');
    });
    await check('admin: usuarios con búsqueda y paginación; eliminar exige escribir el correo exacto y limpia archivos', async () => {
      assert.ok((await ad.get(`/usuarios?q=p5buyer${stamp}`)).text.includes(`p5buyer${stamp}@ej.com`));
      const victim = await mkUser('victim');
      const dir = path.join(ROOT, 'uploads/profile', String(victim)); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'a.png'), 'x');
      await ad.get('/usuarios');
      await ad.post(`/usuarios/${victim}/eliminar`, { confirm_email: 'otro@ej.com' });
      assert.strictEqual((await db.query('SELECT id FROM users WHERE id = ?', [victim])).length, 1, 'sin el correo correcto no se borra');
      await ad.post(`/usuarios/${victim}/eliminar`, { confirm_email: `P5victim${stamp}@EJ.com` });
      assert.strictEqual((await db.query('SELECT id FROM users WHERE id = ?', [victim])).length, 0);
      assert.ok(!fs.existsSync(dir), 'se borró su carpeta de archivos');
    });
    await check('admin: producto con precio inválido, moneda o tipo inventados => aviso en el formulario, nada guardado', async () => {
      const before = Number((await db.query('SELECT COUNT(*) n FROM products'))[0].n);
      for (const body of [{ title: 'x', price: '-5' }, { title: 'x', price: 'abc' }, { title: 'x', price: '1e999' }, { title: 'x', currency: 'EUR' }, { title: 'x', type: 'hack' }, { title: '' }]) {
        await ad.get('/productos/nuevo');
        const rr = await ad.post('/productos', body);
        assert.ok(rr.status === 200 && /class="[^"]*(rose|red)[^"]*"/.test(rr.text), 'muestra error para ' + JSON.stringify(body));
      }
      assert.strictEqual(Number((await db.query('SELECT COUNT(*) n FROM products'))[0].n), before);
    });
    await check('admin: las acciones sensibles quedan en el registro de acciones', async () => {
      const a = await ad.get('/auditoria');
      assert.strictEqual(a.status, 200);
      assert.ok(/entrega reparada/.test(a.text) && /usuario eliminado/.test(a.text) && /producto otorgado/.test(a.text));
    });
  } finally {
    procs.forEach((p) => p.kill());
    try {
      if (uids.length) await db.query(`DELETE FROM users WHERE id IN (${uids.map(() => '?').join(',')})`, uids);
      if (productId) await db.query('DELETE FROM products WHERE id = ?', [productId]);
      if (adminId) await db.query('DELETE FROM admins WHERE id = ?', [adminId]);
      await db.query("DELETE FROM admin_audit WHERE target LIKE ? OR detail LIKE ?", [`%p5%${stamp}%`, `%p5%${stamp}%`]);
    } catch { /* limpieza */ }
    for (const id of uids) for (const d of ['documents', 'profile']) fs.rmSync(path.join(ROOT, 'uploads', d, String(id)), { recursive: true, force: true });
  }
  if (failed) { console.log(failed + ' prueba(s) de la fase 5 fallaron'); process.exit(1); }
  console.log('Fase 5: todo en orden');
  process.exit(0);
})();
