// Escritos livianos: validación (sin XSS), compresión, guardado/lectura/borrado por HTTP, aislamiento entre usuarios, topes,
// fórmulas de la hoja y archivos Word/Excel reales (se abren con python-docx / openpyxl si están instalados).
const assert = require('assert');
const { spawn, spawnSync } = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const finish = () => { console.log(failed ? `\n${failed} comprobación(es) de escritos fallaron` : '\nEscritos: todo en orden'); process.exit(failed ? 1 : 0); };
(async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const W = require('../lib/writings'), Calc = require('../public/lazy/escritos-calc.js'), E = require('../public/lazy/escritos-export.js');
  await check('fórmulas: suma, promedio, rangos, ciclos y división por cero', () => {
    const c = [['10', '20', '=A1+B1'], ['5', '=SUM(A1:A2)', '=A2*B2'], ['=C1/0', '=A3', '=ROUND(10/3;2)'], ['=A4', 'x', '=(1+2)*3^2'], ['=SUM(A1:B2)/COUNT(A1:B2)', '=alert(1)', '=A1+']];
    const v = (r, k) => Calc.evaluate(c, r, k);
    assert.strictEqual(v(0, 2), 30); assert.strictEqual(v(1, 1), 15); assert.strictEqual(v(1, 2), 75); assert.strictEqual(v(2, 0), '#DIV/0'); assert.strictEqual(v(2, 2), 3.33);
    assert.strictEqual(v(3, 0), '#CICLO'); assert.strictEqual(v(3, 2), 27); assert.strictEqual(v(4, 0), 12.5); assert.strictEqual(v(4, 1), '#ERR'); assert.strictEqual(v(4, 2), '#ERR');
  });
  await check('validación: descarta bloques/etiquetas desconocidas y limita tamaños; el HTML queda como texto', () => {
    const d = W.clean('doc', { v: 1, blocks: [{ t: 'script', c: [{ x: 'x' }] }, { t: 'p', c: [{ x: '<img src=x onerror=alert(1)>', b: 1, evil: 1 }] }, { t: 'table', rows: [['a'.repeat(900), 'b']] }] });
    assert.strictEqual(d.blocks.length, 2); assert.deepStrictEqual(Object.keys(d.blocks[0].c[0]).sort(), ['b', 'x']); assert.strictEqual(d.blocks[1].rows[0][0].length, 500);
    assert.throws(() => W.clean('doc', { nada: 1 })); assert.throws(() => W.clean('sheet', 'texto'));
    assert.deepStrictEqual(W.clean('sheet', { cells: [['a', ''], ['', ''], []] }).cells, [['a', '']]);
  });
  await check('peso: 300 párrafos (168 KB de texto) se guardan en menos de 2 KB y más de 200 KB se rechaza', () => {
    const big = { v: 1, blocks: Array.from({ length: 300 }, () => ({ t: 'p', c: [{ x: 'Párrafo de ejemplo para medir el peso del archivo. '.repeat(8) }] })) };
    assert.ok(W.pack(W.clean('doc', big)).length < 2048);
    const huge = { v: 1, blocks: Array.from({ length: 1000 }, (_, i) => ({ t: 'p', c: [{ x: require('crypto').randomBytes(250).toString('hex') }] })) };
    assert.throws(() => W.pack(W.clean('doc', huge)), (e) => e.tooBig);
  });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'esc-'));
  const doc = { v: 1, blocks: [{ t: 'h1', c: [{ x: 'Título & <prueba>' }] }, { t: 'p', c: [{ x: 'Hola ', b: 1 }, { x: 'mundo ñandú áéí', i: 1 }] }, { t: 'ul', items: [[{ x: 'uno' }], [{ x: 'dos' }]] }, { t: 'table', rows: [['A', 'B'], ['1', '2']] }] };
  const sheet = { v: 1, cells: [['Item', 'Precio'], ['Pan', '1500'], ['Leche', '2500,5'], ['Total', '=SUM(B2:B3)'], ['x', '=B2/0']] };
  fs.writeFileSync(path.join(tmp, 't.docx'), E.docx('t', doc)); fs.writeFileSync(path.join(tmp, 't.xlsx'), E.xlsx('Compras', sheet, Calc));
  const py = (code) => spawnSync('python3', ['-c', code], { encoding: 'utf8' });
  const hasPy = py('import docx, openpyxl').status === 0;
  await check('Word real: se abre con python-docx, conserva tildes, lista y tabla, y pesa pocos KB', () => {
    assert.ok(fs.statSync(path.join(tmp, 't.docx')).size < 6000);
    if (!hasPy) return console.log('   (omitida la apertura: falta python-docx)');
    const r = py(`import docx;d=docx.Document(${JSON.stringify(path.join(tmp, 't.docx'))});print('|'.join(p.text for p in d.paragraphs));print(len(d.tables),[c.text for c in d.tables[0].rows[1].cells])`);
    assert.strictEqual(r.status, 0, r.stderr); assert.ok(r.stdout.includes('Título & <prueba>') && r.stdout.includes('mundo ñandú áéí') && r.stdout.includes('•  uno') && r.stdout.includes("1 ['1', '2']"), r.stdout);
  });
  await check('Excel real: se abre con openpyxl, guarda fórmulas y valores calculados, y pesa pocos KB', () => {
    assert.ok(fs.statSync(path.join(tmp, 't.xlsx')).size < 6000);
    if (!hasPy) return console.log('   (omitida la apertura: falta openpyxl)');
    const f = path.join(tmp, 't.xlsx'), r = py(`import openpyxl;a=openpyxl.load_workbook(${JSON.stringify(f)}).active;b=openpyxl.load_workbook(${JSON.stringify(f)},data_only=True).active;print(a['B4'].value,b['B4'].value,b['B3'].value,b['B5'].value)`);
    assert.strictEqual(r.status, 0, r.stderr); assert.strictEqual(r.stdout.trim(), '=SUM(B2:B3) 4000.5 2500.5 #DIV/0');
  });
  await check('CSV y texto: valores calculados, comillas escapadas y BOM para Excel', () => {
    assert.ok(E.csv(sheet, Calc).startsWith('﻿Item,Precio') && E.csv(sheet, Calc).includes('Total,4000.5'));
    assert.ok(E.text(doc).includes('- uno') && E.text(doc).startsWith('Título & <prueba>'));
  });

  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitidas) rutas de escritos: no hay MySQL disponible'); return finish(); }
  await db.migrate();
  const { registerUser } = require('../lib/auth');
  const stamp = Date.now(), mk = async (t) => { const e = `esc-${t}-${stamp}@example.com`; await registerUser({ name: 'Esc ' + t, email: e, password: 'Prueba-segura-123' }); const [u] = await db.query('SELECT id FROM users WHERE email = ?', [e]); await db.query('UPDATE users SET pro_until = DATE_ADD(NOW(), INTERVAL 1 DAY) WHERE id = ?', [u.id]); return { id: u.id, email: e }; };
  const A = await mk('a'), Bu = await mk('b'), free = await mk('free'); await db.query('UPDATE users SET pro_until = NULL WHERE id = ?', [free.id]);
  const port = 39700 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + port;
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  const client = () => {
    let cookie = '';
    const req = async (p, o = {}) => { const r = await fetch(B + p, { redirect: 'manual', ...o, headers: { cookie, ...(o.headers || {}) } }); const sc = r.headers.getSetCookie(); if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; '); return { status: r.status, loc: r.headers.get('location') || '', body: await r.text() }; };
    const tok = async () => (/name="csrf-token" content="([^"]+)"/.exec((await req('/dashboard')).body) || [])[1];
    return { req, login: async (email) => { const l = await req('/login'); const t = (/name="_csrf" value="([^"]+)"|name="csrf-token" content="([^"]+)"/.exec(l.body) || []); const t0 = t[1] || t[2]; return req('/login', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-csrf-token': t0 }, body: new URLSearchParams({ email, password: 'Prueba-segura-123', _csrf: t0 }) }); },
      form: async (p, f) => { const t = await tok(); return req(p, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-csrf-token': t }, body: new URLSearchParams({ ...f, _csrf: t }) }); },
      json: async (p, o) => { const t = await tok(); const r = await req(p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': t }, body: JSON.stringify(o) }); let j = {}; try { j = JSON.parse(r.body); } catch {} return { status: r.status, j }; } };
  };
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B + "/login"); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    const a = client(), b = client(), f = client(); await a.login(A.email); await b.login(Bu.email); await f.login(free.email);
    let wid = 0;
    await check('crear un documento y una hoja; el editor abre con el contenido', async () => {
      const n = await a.form('/documentos/e/nuevo', { kind: 'doc' }); assert.ok(/^\/documentos\/e\/\d+$/.test(n.loc), n.loc); wid = +n.loc.split('/').pop();
      const pg = await a.req(n.loc); assert.strictEqual(pg.status, 200); assert.ok(pg.body.includes('id="es-ed"') && pg.body.includes('escritos.js'));
      const s = await a.form('/documentos/e/nuevo', { kind: 'sheet' }); assert.ok((await a.req(s.loc)).body.includes('id="es-grid"'));
    });
    await check('guardar y volver a abrir: el contenido vuelve igual y queda comprimido en pocos bytes', async () => {
      const r = await a.json(`/documentos/e/${wid}/guardar`, { title: 'Mi informe', data: doc }); assert.strictEqual(r.status, 200); assert.ok(r.j.bytes < 600, 'bytes=' + r.j.bytes);
      const pg = (await a.req(`/documentos/e/${wid}`)).body; assert.ok(pg.includes('Mi informe') && pg.includes('mundo ñandú áéí'));
      const [row] = await db.query('SELECT bytes, LENGTH(body) l, r2_key FROM writings WHERE id = ?', [wid]); assert.strictEqual(row.bytes, row.l);
    });
    await check('seguridad: HTML dentro del contenido se muestra como texto, no se ejecuta', async () => {
      await a.json(`/documentos/e/${wid}/guardar`, { title: '<script>alert(1)</script>', data: { v: 1, blocks: [{ t: 'p', c: [{ x: '</script><script>alert(2)</script>' }] }] } });
      const pg = (await a.req(`/documentos/e/${wid}`)).body; assert.ok(!pg.includes('<script>alert') && !pg.includes('</script><script>alert(2)'), 'se coló HTML');
    });
    await check('contenido inválido o demasiado grande: 400 / 413 y no se pierde lo guardado', async () => {
      assert.strictEqual((await a.json(`/documentos/e/${wid}/guardar`, { title: 'x', data: { hola: 1 } })).status, 400);
      const huge = { v: 1, blocks: Array.from({ length: 450 }, () => ({ t: 'p', c: [{ x: require('crypto').randomBytes(250).toString('hex') }] })) };
      assert.strictEqual((await a.json(`/documentos/e/${wid}/guardar`, { title: 'x', data: huge })).status, 413, 'más de 200 KB de texto');
      const gigante = { v: 1, blocks: Array.from({ length: 1000 }, () => ({ t: 'p', c: [{ x: require('crypto').randomBytes(250).toString('hex') }] })) };
      assert.strictEqual((await a.json(`/documentos/e/${wid}/guardar`, { title: 'x', data: gigante })).status, 413, 'cuerpo de más de 320 KB');
      assert.ok((await a.req(`/documentos/e/${wid}`)).body.includes('alert(2)'));
    });
    await check('aislamiento: otro usuario no puede ver, guardar ni borrar mi escrito', async () => {
      assert.strictEqual((await b.req(`/documentos/e/${wid}`)).status, 404);
      assert.strictEqual((await b.json(`/documentos/e/${wid}/guardar`, { title: 'robo', data: doc })).status, 404);
      await b.form(`/documentos/e/${wid}/eliminar`, {}); assert.strictEqual((await db.query('SELECT COUNT(*) n FROM writings WHERE id = ?', [wid]))[0].n, 1);
    });
    await check('plan gratis: el editor es solo Pro (redirige a /pro)', async () => { const r = await f.req(`/documentos/e/${wid}`); assert.ok(r.status === 302 && r.loc.startsWith('/pro'), r.status + ' ' + r.loc); });
    await check('la lista en Documentos muestra mis escritos', async () => { const pg = (await a.req('/documentos')).body; assert.ok(pg.includes('Escribir y calcular') && pg.includes('/documentos/e/' + wid)); });
    await check('tope de escritos por usuario', async () => {
      const n0 = (await db.query('SELECT COUNT(*) n FROM writings WHERE user_id = ?', [A.id]))[0].n;
      await db.query(`INSERT INTO writings (user_id, kind, title) SELECT ?, 'doc', 'x' FROM (SELECT 1 FROM information_schema.columns LIMIT ${W.LIMITS.perUser - n0}) t`, [A.id]);
      const r = await a.form('/documentos/e/nuevo', { kind: 'doc' }); assert.ok(r.loc.startsWith('/documentos'), r.loc); assert.ok((await a.req('/documentos')).body.includes('máximo de ' + W.LIMITS.perUser), 'falta el aviso');
      assert.strictEqual((await db.query('SELECT COUNT(*) n FROM writings WHERE user_id = ?', [A.id]))[0].n, W.LIMITS.perUser);
    });
    await check('eliminar: borra el escrito', async () => { await a.form(`/documentos/e/${wid}/eliminar`, {}); assert.strictEqual((await db.query('SELECT COUNT(*) n FROM writings WHERE id = ?', [wid]))[0].n, 0); });
  } finally { srv.kill(); await db.query('DELETE FROM users WHERE id IN (?, ?, ?)', [A.id, Bu.id, free.id]); fs.rmSync(tmp, { recursive: true, force: true }); }
  finish();
})().catch((e) => { failed++; console.log('FAIL - escritos: ' + e.stack); finish(); });
