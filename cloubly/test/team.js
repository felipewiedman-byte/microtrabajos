// Equipo por HTTP: panel (crear, editar, eliminar), reserva pública con profesional, cambiar cita y agenda del panel.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const PORT = 4100 + Math.floor(Math.random() * 40), BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-tm-'));
let pass = 0, LOGS = '';
const ok = (name, cond, extra) => { if (!cond) { console.error('✗ ' + name, extra ?? '', '\n--- servidor ---\n' + LOGS.slice(-700)); process.exitCode = 1; throw new Error('Falló: ' + name); } pass++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client() {
  const jar = {};
  const cookie = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  async function req(method, url, { form, json } = {}) {
    const h = { cookie: cookie() }; let body;
    if (form) { h['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
    if (json) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
    const r = await fetch(BASE + url, { method, headers: h, body, redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === '') delete jar[k]; else jar[k] = v; }
    const text = await r.text();
    return { status: r.status, text, loc: r.headers.get('location'), json: () => JSON.parse(text) };
  }
  const csrf = async () => { if (!jar.vt_csrf) await req('GET', '/registro'); return jar.vt_csrf; };
  return { get: (u) => req('GET', u), async post(u, form) { return req('POST', u, { form: { _csrf: await csrf(), ...form } }); }, async postJson(u, json) { return req('POST', u, { json: { _csrf: await csrf(), ...json } }); } };
}
(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATA_DIR: DATA, ADMIN_EMAIL: 'admin@test.co', ADMIN_PASSWORD: 'admin-pass-123', NODE_ENV: 'development', BASE_URL: BASE, SESSION_SECRET: 'x'.repeat(40), CACHE_SOFT_MS: '0', REG_RATE_MAX: '50', TRIAL_IP_MAX: '50', DEMOS: 'off', ORDER_RATE_MAX: '60' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (d) => { LOGS += d; }); srv.stderr.on('data', (d) => { LOGS += d; });
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/robots.txt'); break; } catch { await sleep(100); } }
    const own = client(), anon = client();
    await own.post('/registro', { name: 'Luis Gómez', email: 'luis@test.co', password: 'clave-segura-1', terms: '1' });
    await own.post('/panel/crear', { name: 'Barbería Don Luis', sector: 'barberia', examples: '1', whatsapp: '+57 300 123 4567', country: 'CO', city: 'Cali' });
    const hrs = {}; for (const d of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) { hrs['h_' + d + '_on'] = '1'; hrs['h_' + d + '_o'] = '06:00'; hrs['h_' + d + '_c'] = '22:00'; }
    await own.post('/panel/negocio', { name: 'Barbería Don Luis', whatsapp: '+57 300 123 4567', country: 'CO', color: '#0f766e', agenda_on: '1', agenda_step: '30', agenda_days: '14', agenda_cap: '1', cust_cutoff: '12', ...hrs });
    const db = new DatabaseSync(DATA + '/vitrina.db');
    const prods = db.prepare("SELECT id, name FROM products WHERE duration>0 ORDER BY id").all(), pCorte = prods.find((p) => p.name === 'Corte clásico').id, pBarba = prods.find((p) => p.name === 'Perfilado de barba').id;

    // ---------- Panel ----------
    let r = await own.get('/panel/equipo');
    ok('equipo: la página carga y dice que aún no hay profesionales', r.status === 200 && r.text.includes('Aún no tienes profesionales') && r.text.includes('name="name"'), r.status);
    ok('equipo: el menú lateral tiene el enlace', r.text.includes('href="/panel/equipo"'));
    r = await own.post('/panel/equipo/guardar', { name: 'A', custom_hours: '0' });
    ok('equipo: nombre muy corto se rechaza', r.status === 400, r.status);
    r = await own.post('/panel/equipo/guardar', { name: 'Ana', custom_hours: '0', active: '1' });
    ok('equipo: crear a Ana (todos los servicios, horario del negocio)', r.status === 302 && r.loc === '/panel/equipo', r.status);
    r = await own.post('/panel/equipo/guardar', { name: 'Luis', custom_hours: '0', active: '1', services: String(pBarba) });
    r = await own.post('/panel/equipo/guardar', { name: 'Marta', custom_hours: '1', active: '1', h_mon_on: '1', h_mon_o: '10:00', h_mon_c: '14:00', h_tue_on: '1', h_tue_o: '10:00', h_tue_c: '14:00', h_wed_on: '1', h_wed_o: '10:00', h_wed_c: '14:00', h_thu_on: '1', h_thu_o: '10:00', h_thu_c: '14:00', h_fri_on: '1', h_fri_o: '10:00', h_fri_c: '14:00', services: [String(pCorte), '99999'] });
    const st = db.prepare('SELECT * FROM staff ORDER BY id').all(), [ana, luis, marta] = st;
    ok('equipo: 3 profesionales guardados con sus servicios (se ignoran ids ajenos)', st.length === 3 && db.prepare('SELECT COUNT(*) c FROM staff_services WHERE staff_id=?').get(marta.id).c === 1 && db.prepare('SELECT COUNT(*) c FROM staff_services WHERE staff_id=?').get(luis.id).c === 1 && db.prepare('SELECT COUNT(*) c FROM staff_services WHERE staff_id=?').get(ana.id).c === 0);
    ok('equipo: Marta guardó su horario propio', Object.keys(JSON.parse(marta.hours)).length === 5 && JSON.parse(marta.hours).mon[0] === '10:00');
    r = await own.get('/panel/equipo');
    ok('equipo: lista a los tres con su resumen', ['Ana', 'Luis', 'Marta'].every((n) => r.text.includes('<b>' + n + '</b>')) && r.text.includes('Horario propio') && r.text.includes('1 servicio'));
    r = await own.get('/panel/equipo?e=' + marta.id);
    ok('equipo: editar muestra los datos de Marta', r.text.includes('Editar a Marta') && /name="custom_hours" value="1" checked/.test(r.text));
    r = await own.post('/panel/equipo/guardar', { id: String(ana.id), name: 'Ana María', custom_hours: '0', active: '1' });
    ok('equipo: editar el nombre', db.prepare('SELECT name FROM staff WHERE id=?').get(ana.id).name === 'Ana María');
    await own.post('/panel/equipo/guardar', { id: String(ana.id), name: 'Ana', custom_hours: '0', active: '1' });
    const other = client(); await other.post('/registro', { name: 'Otro Dueño', email: 'otro@test.co', password: 'clave-segura-1', terms: '1' }); await other.post('/panel/crear', { name: 'Otra tienda', sector: 'unas', whatsapp: '+57 300 999 8888', country: 'CO' });
    r = await other.post('/panel/equipo/guardar', { id: String(ana.id), name: 'Hackeada', custom_hours: '0' });
    ok('seguridad: no se puede editar un profesional de otro negocio', r.status === 404 && db.prepare('SELECT name FROM staff WHERE id=?').get(ana.id).name === 'Ana', r.status);
    r = await other.post(`/panel/equipo/${ana.id}/borrar`, {});
    ok('seguridad: no se puede borrar un profesional de otro negocio', db.prepare('SELECT COUNT(*) c FROM staff WHERE id=?').get(ana.id).c === 1);

    // ---------- Público ----------
    const days = (await anon.get(`/t/barberia-don-luis/agenda?p=${pCorte}`)).json();
    ok('público: el servicio Corte ofrece a Ana y Marta (Luis solo hace Barba)', days.team.map((x) => x.name).join() === 'Ana,Marta', JSON.stringify(days.team));
    ok('público: Perfilado de barba (Luis, Ana y Marta?) — Marta solo hace Corte', (await anon.get(`/t/barberia-don-luis/agenda?p=${pBarba}`)).json().team.map((x) => x.name).join() === 'Ana,Luis', '');
    let d = days.days.find((x) => x.free), day = d.day;
    // día laborable (para el horario de Marta)
    const wk = days.days.slice(1).find((x) => { const n = new Date(x.day + 'T12:00:00Z').getUTCDay(); return n >= 1 && n <= 5 && x.free; }).day; // desde mañana: hoy ya pasaron las primeras horas
    const sl = async (p, qs) => (await anon.get(`/t/barberia-don-luis/agenda?p=${p}&d=${wk}${qs || ''}`)).json().slots.map((x) => x.m);
    const sMarta = await sl(pCorte, `&staff=${marta.id}`), sAna = await sl(pCorte, `&staff=${ana.id}`), sAny = await sl(pCorte);
    ok('público: Marta solo ofrece 10:00–13:30', sMarta[0] === 600 && sMarta[sMarta.length - 1] === 810 && sMarta.length === 8, sMarta.join());
    ok('público: Ana ofrece desde las 6:00', sAna[0] === 360 && sAny.includes(360));
    ok('público: "cualquiera" a las 6:00 solo Ana', !sMarta.includes(360));
    const sat = days.days.map((x) => x.day).find((x) => new Date(x + 'T12:00:00Z').getUTCDay() === 6);
    if (sat) ok('público: Marta no trabaja el sábado', (await anon.get(`/t/barberia-don-luis/agenda?p=${pCorte}&d=${sat}&staff=${marta.id}`)).json().slots.length === 0);
    const book = (c, over) => c.postJson('/t/barberia-don-luis/reservar', { product: pCorte, day: wk, start: 630, name: 'Carlos Pérez', phone: '3001112222', ...over });
    r = await book(client(), { staff: String(marta.id) });
    ok('reservar con Marta', r.status === 200 && r.json().manage && decodeURIComponent(r.json().url).includes('Con Marta'), r.text.slice(0, 200));
    const tok = r.json().manage.split('/').pop(), cita = `/t/barberia-don-luis/cita/${tok}`;
    r = await book(client(), { staff: String(marta.id) });
    ok('reservar otra vez a Marta a la misma hora: 409', r.status === 409);
    r = await book(client(), { staff: String(luis.id) });
    ok('reservar con Luis un servicio que no hace: 400', r.status === 400);
    r = await book(client(), { staff: 'any', name: 'Dos' });
    ok('"cualquiera" cuando Marta está ocupada: la toma Ana', r.status === 200 && db.prepare('SELECT staff_name FROM appointments ORDER BY id DESC LIMIT 1').get().staff_name === 'Ana');
    ok('la página de la cita muestra al profesional', (await anon.get(cita)).text.includes('<dt>Profesional</dt><dd>Marta</dd>'));
    // Cambiar horario: se conserva Marta
    const exSlots = (await anon.get(`/t/barberia-don-luis/agenda?p=${pCorte}&ex=${tok}&d=${wk}`)).json().slots.map((x) => x.m);
    ok('cambiar: solo ofrece los horarios de Marta (con el suyo propio libre)', exSlots.includes(630) && exSlots[0] === 600 && exSlots.every((m) => m >= 600 && m <= 810), exSlots.join());
    r = await anon.postJson(cita + '/cambiar', { day: wk, start: 360 });
    ok('cambiar: a una hora fuera del horario de Marta se rechaza (aunque Ana esté libre)', r.status === 409, r.status);
    r = await anon.postJson(cita + '/cambiar', { day: wk, start: 690 });
    const ap = db.prepare('SELECT * FROM appointments WHERE token=?').get(tok);
    ok('cambiar: a una hora de Marta funciona y conserva a Marta', r.status === 200 && ap.start_min === 690 && ap.staff_id === marta.id && ap.staff_name === 'Marta', JSON.stringify(ap));
    // ---------- Agenda del panel ----------
    r = await own.get('/panel/agenda');
    ok('agenda del panel: muestra "Con Marta" y las pestañas por profesional', r.text.includes('Con Marta') && r.text.includes('pro-tabs') && r.text.includes('?pro=' + marta.id));
    r = await own.get('/panel/agenda?pro=' + marta.id);
    ok('agenda del panel: filtrar por profesional', r.text.includes('Con Marta') && !r.text.includes('Con Ana'), '');
    // Bloqueo de un profesional
    r = await own.post('/panel/agenda/bloqueos', { from: wk, scope: 'day', staff: String(marta.id), reason: 'Médico' });
    ok('bloqueo de un solo profesional se guarda', r.status === 302 && db.prepare('SELECT staff_id FROM agenda_blocks').get().staff_id === marta.id);
    ok('bloqueo: Marta sin horarios ese día, Ana sí', (await sl(pCorte, `&staff=${marta.id}`)).length === 0 && (await sl(pCorte, `&staff=${ana.id}`)).length > 0);
    ok('panel: el bloqueo se muestra con su profesional', (await own.get('/panel/agenda')).text.includes('Solo Marta'));
    // ---------- Eliminar ----------
    r = await own.post(`/panel/equipo/${marta.id}/borrar`, {});
    const ap2 = db.prepare('SELECT * FROM appointments WHERE token=?').get(tok);
    ok('eliminar: la cita conserva el nombre y queda sin profesional; se borran sus bloqueos', ap2.staff_id === null && ap2.staff_name === 'Marta' && db.prepare('SELECT COUNT(*) c FROM agenda_blocks').get().c === 0);
    ok('eliminar: ya no aparece en el catálogo público', (await anon.get(`/t/barberia-don-luis/agenda?p=${pCorte}`)).json().team.length === 0);
    // Con un solo profesional (Ana) para Corte no se muestra el selector y se asigna sola
    r = await book(client(), { start: 450, name: 'Tres' });
    ok('un solo profesional: se asigna automáticamente', r.status === 200 && db.prepare('SELECT staff_name FROM appointments ORDER BY id DESC LIMIT 1').get().staff_name === 'Ana');
    // Pausar a todos: vuelve al modo sin equipo
    await own.post('/panel/equipo/guardar', { id: String(ana.id), name: 'Ana', custom_hours: '0' });
    ok('pausar a todos: la agenda vuelve a funcionar por citas a la vez', (await anon.get(`/t/barberia-don-luis/agenda?p=${pCorte}&d=${wk}`)).json().slots.length > 0 && (await anon.get(`/t/barberia-don-luis/agenda?p=${pCorte}`)).json().team.length === 0);
    // La reserva en el catálogo muestra el selector solo con 2 o más
    ok('el catálogo tiene el contenedor "Con quién"', (await anon.get('/t/barberia-don-luis')).text.includes('id="bkStaffWrap"'));
    console.log(`✔ ${pass} comprobaciones del equipo por HTTP`);
  } finally { srv.kill(); fs.rmSync(DATA, { recursive: true, force: true }); }
})().catch((e) => { console.error(e.message); process.exit(1); });
