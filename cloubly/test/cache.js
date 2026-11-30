// Cachés: un ?p= inventado no llena la caché de páginas, y la agenda cacheada se actualiza al instante al reservar.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-ch-')); process.env.NODE_ENV = 'development'; process.env.DEMOS = 'off'; process.env.SESSION_SECRET = 'x'.repeat(40); process.env.ORDER_RATE_MAX = '500'; process.env.CACHE_SOFT_MS = '0';
const { run, one, now } = require('../lib/db');
let pass = 0; const ok = (n, c, x) => { if (!c) { console.error('✗ ' + n, x ?? ''); process.exit(1); } pass++; };
const uid = Number(run("INSERT INTO users(name,email,password_hash,plan,plan_until,created_at) VALUES ('d','d@t.co','x','pro',?,?)", now() + 90 * 86400000, now()).lastInsertRowid);
const H = {}; for (const d of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) H[d] = ['06:00', '22:00'];
const sid = Number(run("INSERT INTO shops(user_id,slug,name,whatsapp,hours,agenda_on,agenda_step,agenda_cap,agenda_days,tz,layout,created_at) VALUES (?,?,?,?,?,1,30,1,30,'America/Bogota','market',?)", uid, 'caja', 'Caja', '573001112222', JSON.stringify(H), now()).lastInsertRowid);
const pids = [1, 2, 3].map((i) => Number(run('INSERT INTO products(shop_id,name,description,price_cents,duration,created_at) VALUES (?,?,?,?,?,?)', sid, 'Producto ' + i, 'd', 1000000, i === 1 ? 30 : null, now() + i).lastInsertRowid));
const app = require('../server'), PC = require('../lib/pagecache'), TC = require('../lib/ttlcache');
const srv = http.createServer(app);
srv.listen(0, '127.0.0.1', async () => {
  const B = `http://127.0.0.1:${srv.address().port}`;
  try {
    const get = async (u) => { const r = await fetch(B + u, { headers: { 'accept-encoding': 'identity' } }); return { status: r.status, text: await r.text() }; };
    PC.bustAll();
    const a = await get('/t/caja'); ok('la tienda carga', a.status === 200 && a.text.includes('Producto 1'));
    ok('la página base queda en caché (1 entrada)', PC.stats().entries === 1, JSON.stringify(PC.stats()));
    for (let i = 0; i < 200; i++) await get('/t/caja?p=' + (100000 + i));
    ok('200 valores de ?p= inventados NO crean entradas nuevas en la caché', PC.stats().entries === 1, JSON.stringify(PC.stats()));
    for (const q of ['?p=abc', '?p=-5', '?p=0', '?p=99999999999999999999', '?p=9999999.7']) await get('/t/caja' + q);
    ok('valores raros de ?p= tampoco', PC.stats().entries === 1, JSON.stringify(PC.stats()));
    const inv = await get('/t/caja?p=424242');
    ok('un ?p= inválido muestra la misma tienda (sin perder nada)', inv.status === 200 && inv.text === a.text);
    const v = await get('/t/caja?p=' + pids[1]);
    ok('un producto que existe sí tiene su propia página en caché', v.status === 200 && PC.stats().entries === 2 && v.text.includes('Producto 2'), JSON.stringify(PC.stats()));
    await get('/t/caja?p=' + pids[1]);
    ok('pedirla otra vez no duplica', PC.stats().entries === 2);
    ok('un producto de OTRO negocio no se cachea como propio', (await get('/t/caja?p=' + (pids[2] + 1000))).status === 200 && PC.stats().entries === 2);

    // ---------- Agenda cacheada ----------
    TC.clear();
    const day = (n) => new Date(Date.now() - 5 * 3600000 + n * 86400000).toISOString().slice(0, 10);
    const d3 = day(3);
    const j1 = JSON.parse((await get(`/t/caja/agenda?p=${pids[0]}&d=${d3}`)).text);
    ok('la agenda ofrece horarios', j1.slots.length > 10, JSON.stringify(j1).slice(0, 100));
    ok('la respuesta de la agenda se guarda en la caché corta', TC.size() === 1);
    const j2 = JSON.parse((await get(`/t/caja/agenda?p=${pids[0]}&d=${d3}`)).text);
    ok('la segunda llamada devuelve lo mismo (desde la caché)', JSON.stringify(j1) === JSON.stringify(j2) && TC.size() === 1);
    const days1 = JSON.parse((await get(`/t/caja/agenda?p=${pids[0]}`)).text);
    ok('la lista de días también se cachea por separado', days1.days.length > 5 && TC.size() === 2);
    // reservar el horario 5 del día y comprobar que desaparece AL INSTANTE aunque la agenda estuviera cacheada
    const jar = {}; const first = await fetch(B + '/registro'); for (const c of first.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); }
    const slot = j1.slots[5].m;
    const r = await fetch(B + '/t/caja/reservar', { method: 'POST', headers: { 'content-type': 'application/json', cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: JSON.stringify({ _csrf: jar.vt_csrf, product: pids[0], day: d3, start: slot, name: 'Carlos Pérez', phone: '3001112222' }) });
    ok('la reserva se crea', r.status === 200, r.status + ' ' + (await r.text()).slice(0, 120));
    const j3 = JSON.parse((await get(`/t/caja/agenda?p=${pids[0]}&d=${d3}`)).text);
    ok('el horario reservado deja de ofrecerse de inmediato (la caché se invalida al reservar)', !j3.slots.some((x) => x.m === slot) && j3.slots.length === j1.slots.length - 1, `${j3.slots.length} vs ${j1.slots.length}`);
    // la caché vence sola
    TC.set('prueba', 1, 30); await new Promise((s) => setTimeout(s, 60));
    ok('las entradas vencen solas', TC.get('prueba') === undefined);
    // tope de tamaño
    TC.clear(); for (let i = 0; i < 2600; i++) TC.set('k' + i, i, 60000);
    ok('la caché corta nunca pasa de 2000 entradas', TC.size() <= 2000, TC.size());
    ok('bustPrefix borra solo lo que empieza con ese prefijo', (() => { TC.clear(); TC.set('ag:1:a', 1, 9e4); TC.set('ag:1:b', 1, 9e4); TC.set('ag:2:a', 1, 9e4); TC.bustPrefix('ag:1:'); return TC.size() === 1 && TC.get('ag:2:a') === 1; })());
    console.log(`✔ ${pass} comprobaciones de las cachés`);
    srv.close(); process.exit(0);
  } catch (e) { console.error(e); process.exit(1); }
});
