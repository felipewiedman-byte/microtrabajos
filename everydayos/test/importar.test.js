// Importar extracto del banco: lectura de CSV de distintos bancos, vista previa sin guardar, duplicados, validación del servidor y aislamiento.
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const finish = () => { console.log(failed ? `\n${failed} comprobación(es) de importar fallaron` : '\nImportar extracto: todo en orden'); process.exit(failed ? 1 : 0); };
(async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const B = require('../lib/bankcsv');
  const T = '2026-12-11';
  await check('formato con presentación, punto y coma, $ y negativos (estilo Bancolombia)', () => {
    const r = B.parse('Extracto de cuenta\nCuenta: ****1234\n\nFecha;Descripción;Valor;Saldo\n05/12/2026;COMPRA EXITO CALLE 80;-$ 154.320,00;1.200.000\n06/12/2026;ABONO NOMINA EMPRESA SAS;2.500.000;3.700.000\n07/12/2026;PAGO NETFLIX.COM;-38.900;3.661.100\n31/02/2026;FECHA IMPOSIBLE;-1000;0\n', T);
    assert.ok(r.ok); assert.strictEqual(r.rows.length, 3); assert.strictEqual(r.skipped, 1);
    assert.deepStrictEqual(r.rows.map((x) => [x.date, x.type, x.amount, x.category]), [['2026-12-05', 'gasto', 154320, 'Mercado'], ['2026-12-06', 'ingreso', 2500000, 'Salario'], ['2026-12-07', 'gasto', 38900, 'Entretenimiento']]);
  });
  await check('columnas separadas de débito y crédito, comillas, fechas ISO y miles con coma', () => {
    const r = B.parse('"Fecha","Detalle","Débito","Crédito"\n"2026-12-01","UBER *TRIP, BOGOTA","12,500.00",""\n"2026-12-02","Consignación cliente","","1,000,000.00"\n', T);
    assert.deepStrictEqual(r.rows.map((x) => [x.date, x.type, x.amount, x.description]), [['2026-12-01', 'gasto', 12500, 'UBER *TRIP, BOGOTA'], ['2026-12-02', 'ingreso', 1000000, 'Consignación cliente']]);
  });
  await check('sin títulos: detecta fecha, monto y descripción; Windows-1252 y BOM no rompen', () => {
    const r = B.parse('﻿01/12/2026,Almuerzo restaurante,-25000\n02/12/2026,Taxi,-12.000\n', T);
    assert.ok(r.ok); assert.strictEqual(r.rows.length, 2); assert.strictEqual(r.rows[0].type, 'gasto'); assert.strictEqual(r.rows[1].amount, 12000);
  });
  await check('paréntesis y signo al final son negativos; todos positivos avisan y se toman como gastos... o ingresos según el caso', () => {
    assert.strictEqual(B.parseSigned('(45.000)'), -45000); assert.strictEqual(B.parseSigned('45.000-'), -45000); assert.strictEqual(B.parseSigned('$ 1.250.000,50'), 1250000.5); assert.strictEqual(B.parseSigned('1,250,000.00'), 1250000); assert.ok(Number.isNaN(B.parseSigned('abc')));
    const r = B.parse('Fecha,Descripcion,Valor\n01/12/2026,Algo,1000\n02/12/2026,Otro,2000\n', T); assert.ok(r.notes.length === 1 && /mismo signo/.test(r.notes[0]));
  });
  await check('archivos inválidos y excesivos dan un error claro (nunca se cae)', () => {
    assert.ok(!B.parse('', T).ok); assert.ok(!B.parse('hola\nmundo', T).ok); assert.ok(!B.parse('Fecha,Valor\nx,y\n', T).ok); assert.ok(/400 KB/.test(B.parse('a'.repeat(401 * 1024), T).error));
    const big = 'Fecha,Descripcion,Valor\n' + Array.from({ length: 1500 }, (_, i) => `01/12/2026,Mov ${i},-${1000 + i}`).join('\n');
    const r = B.parse(big, T); assert.strictEqual(r.rows.length, B.MAX_ROWS); assert.ok(r.notes.some((n) => /primeros/.test(n)));
    assert.strictEqual(B.parse('Fecha,Descripcion,Valor\n01/12/2030,Futuro,-5000\n', T).ok, false);
  });
  await check('duplicados: misma fecha, tipo, valor y descripción se marcan; otros no', () => {
    const rows = [{ date: '2026-12-05', type: 'gasto', amount: 154320, description: 'Compra Exito' }, { date: '2026-12-05', type: 'gasto', amount: 100, description: 'x' }];
    const m = B.markDuplicates(rows, [{ tx_date: '2026-12-05', type: 'gasto', amount: '154320.00', description: 'COMPRA EXITO' }]);
    assert.deepStrictEqual(m.map((x) => x.dup), [true, false]);
  });
  await check('validación al guardar: descarta tipos, montos y fechas inválidos y corrige categorías ajenas', () => {
    const c = B.cleanForSave([{ type: 'gasto', date: '2026-12-01', amount: 100, category: 'Mercado', description: '  hola   mundo ' }, { type: 'hack', date: '2026-12-01', amount: 5 }, { type: 'gasto', date: '2026-13-01', amount: 5 }, { type: 'gasto', date: '2026-12-01', amount: -5 }, { type: 'ingreso', date: '2026-12-01', amount: 7, category: '<script>' }, null, 'x'], T);
    assert.strictEqual(c.length, 2); assert.strictEqual(c[0].description, 'hola mundo'); assert.strictEqual(c[1].category, 'Otros ingresos');
  });

  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitidas) rutas de importar: no hay MySQL disponible'); return finish(); }
  await db.migrate();
  const { registerUser } = require('../lib/auth');
  const stamp = Date.now(), mk = async (t) => { const e = `imp-${t}-${stamp}@example.com`; await registerUser({ name: 'Imp ' + t, email: e, password: 'Prueba-segura-123' }); const [u] = await db.query('SELECT id FROM users WHERE email = ?', [e]); return { id: u.id, email: e }; };
  const A = await mk('a'), Bu = await mk('b');
  const port = 39800 + Math.floor(Math.random() * 90), BASE = 'http://127.0.0.1:' + port;
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  const B_ = BASE;
  const client = () => {
    let cookie = '';
    const req = async (p, o = {}) => { const r = await fetch(B_ + p, { redirect: 'manual', ...o, headers: { cookie, ...(o.headers || {}) } }); const sc = r.headers.getSetCookie(); if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; '); return { status: r.status, loc: r.headers.get('location') || '', body: await r.text() }; };
    const tok = async () => (/name="csrf-token" content="([^"]+)"/.exec((await req('/dashboard')).body) || [])[1];
    return { req, login: async (email) => { const l = await req('/login'); const t = (/name="_csrf" value="([^"]+)"|name="csrf-token" content="([^"]+)"/.exec(l.body) || []); const t0 = t[1] || t[2]; return req('/login', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-csrf-token': t0 }, body: new URLSearchParams({ email, password: 'Prueba-segura-123', _csrf: t0 }) }); },
      form: async (p, f) => { const t = await tok(); return req(p, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-csrf-token': t }, body: new URLSearchParams({ ...f, _csrf: t }) }); },
      json: async (p, o) => { const t = await tok(); const r = await req(p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': t }, body: JSON.stringify(o) }); let j = {}; try { j = JSON.parse(r.body); } catch {} return { status: r.status, j }; } };
  };
  try {
    for (let i = 0; i < 120; i++) { try { await fetch(B_ + '/login'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    const a = client(), b = client(); await a.login(A.email); await b.login(Bu.email);
    const csv = 'Fecha;Descripción;Valor\n05/12/2026;COMPRA EXITO;-154.320\n06/12/2026;NOMINA;2.500.000\n';
    let prev;
    await check('la página de importar abre y la vista previa NO guarda nada', async () => {
      const pg = await a.req('/finanzas/importar'); assert.strictEqual(pg.status, 200); assert.ok(pg.body.includes('id="imp-file"') && pg.body.includes('importar.js'));
      prev = await a.json('/finanzas/importar/vista', { text: csv }); assert.strictEqual(prev.status, 200); assert.strictEqual(prev.j.rows.length, 2);
      const [n] = await db.query('SELECT COUNT(*) n FROM transactions WHERE user_id = ?', [A.id]); assert.strictEqual(Number(n.n), 0);
    });
    await check('guardar inserta lo confirmado; repetir el archivo marca todo como duplicado', async () => {
      const s = await a.json('/finanzas/importar/guardar', { rows: prev.j.rows }); assert.strictEqual(s.j.saved, 2);
      const [n] = await db.query('SELECT COUNT(*) n FROM transactions WHERE user_id = ?', [A.id]); assert.strictEqual(Number(n.n), 2);
      const again = await a.json('/finanzas/importar/vista', { text: csv }); assert.strictEqual(again.j.duplicates, 2);
    });
    await check('otro usuario no ve duplicados ajenos y no se mezclan datos', async () => {
      const v = await b.json('/finanzas/importar/vista', { text: csv }); assert.strictEqual(v.j.duplicates, 0);
      const [n] = await db.query('SELECT COUNT(*) n FROM transactions WHERE user_id = ?', [Bu.id]); assert.strictEqual(Number(n.n), 0);
    });
    await check('el servidor rechaza basura al guardar y archivos enormes', async () => {
      const bad = await a.json('/finanzas/importar/guardar', { rows: [{ type: 'x', date: 'no', amount: 1 }] }); assert.strictEqual(bad.status, 400);
      const huge = await a.json('/finanzas/importar/vista', { text: 'x'.repeat(800 * 1024) }); assert.ok([400, 413].includes(huge.status), 'status ' + huge.status);
      const [n] = await db.query('SELECT COUNT(*) n FROM transactions WHERE user_id = ?', [A.id]); assert.strictEqual(Number(n.n), 2);
    });
    await check('sin sesión no se puede importar', async () => {
      const r = await fetch(B_ + '/finanzas/importar/guardar', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: '{"rows":[]}' }); assert.ok([302, 401, 403].includes(r.status), 'status ' + r.status);
    });
  } finally { srv.kill(); await db.query('DELETE FROM transactions WHERE user_id IN (?, ?)', [A.id, Bu.id]); await db.query('DELETE FROM users WHERE id IN (?, ?)', [A.id, Bu.id]); }
  finish();
})();
