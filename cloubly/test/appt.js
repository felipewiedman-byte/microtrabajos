// Bloque 2: calendario (.ics), cambiar y cancelar la cita con el enlace del cliente, correos y recordatorios.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net');
const { DatabaseSync } = require('node:sqlite');

const PORT = 4000 + Math.floor(Math.random() * 40), BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-ap-'));
let pass = 0, LOGS = '';
const ok = (name, cond, extra) => { if (!cond) { console.error('✗ ' + name, extra ?? '', '\n--- servidor ---\n' + LOGS.slice(-900)); process.exitCode = 1; throw new Error('Falló: ' + name); } pass++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const smtp = []; // correos recibidos
const fakeSmtp = net.createServer((sock) => {
  let buf = '', inData = false; sock.write('220 fake ESMTP\r\n');
  sock.on('data', (d) => {
    buf += d.toString('latin1');
    for (;;) {
      if (inData) { const i = buf.indexOf('\r\n.\r\n'); if (i < 0) return; smtp.push(buf.slice(0, i)); buf = buf.slice(i + 5); inData = false; sock.write('250 OK queued\r\n'); continue; }
      const j = buf.indexOf('\r\n'); if (j < 0) return;
      const line = buf.slice(0, j); buf = buf.slice(j + 2); const cmd = line.slice(0, 4).toUpperCase();
      if (cmd === 'EHLO' || cmd === 'HELO') sock.write('250-fake\r\n250 8BITMIME\r\n'); else if (cmd === 'DATA') { sock.write('354 go\r\n'); inData = true; } else if (cmd === 'QUIT') { sock.write('221 bye\r\n'); sock.end(); } else sock.write('250 OK\r\n');
    }
  });
  sock.on('error', () => {});
});
const decode = (m) => Buffer.from(m.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8'); // cuerpo en quoted-printable
const mailsTo = (to, re) => smtp.map(decode).filter((m) => m.includes('To: ') && m.toLowerCase().includes(to) && re.test(m));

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
    return { status: r.status, text, loc: r.headers.get('location'), headers: r.headers, json: () => JSON.parse(text) };
  }
  const csrf = async () => { if (!jar.vt_csrf) await req('GET', '/registro'); return jar.vt_csrf; };
  return { get: (u) => req('GET', u), async post(u, form) { return req('POST', u, { form: { _csrf: await csrf(), ...form } }); }, async postJson(u, json) { return req('POST', u, { json: { _csrf: await csrf(), ...json } }); } };
}
// Hora local de Bogotá (UTC-5, sin horario de verano) para ubicar citas "dentro de N horas".
const bogota = (ms) => { const d = new Date(ms - 5 * 3600000); return { day: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; };

(async () => {
  await new Promise((r) => fakeSmtp.listen(0, '127.0.0.1', r));
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATA_DIR: DATA, ADMIN_EMAIL: 'admin@test.co', ADMIN_PASSWORD: 'admin-pass-123', NODE_ENV: 'development', BASE_URL: BASE, SESSION_SECRET: 'x'.repeat(40), CACHE_SOFT_MS: '0', REG_RATE_MAX: '50', TRIAL_IP_MAX: '50', DEMOS: 'off', ORDER_RATE_MAX: '60', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(fakeSmtp.address().port), MAIL_FROM: 'no-reply@test.co', REMIND_MS: '400' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (d) => { LOGS += d; }); srv.stderr.on('data', (d) => { LOGS += d; });
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/robots.txt'); break; } catch { await sleep(100); } }
    const own = client(), cust = client(), anon = client(), adm = client();
    await adm.post('/ingresar', { email: 'admin@test.co', password: 'admin-pass-123' });
    await adm.post('/admin/ajustes', { accion: 'save_mail', signups_open: '1', smtp_host: '127.0.0.1', smtp_port: String(fakeSmtp.address().port), smtp_from: 'Cloubly <no-reply@test.co>', smtp_pass: 'clave-smtp' });
    await own.post('/registro', { name: 'Luis Gómez', email: 'luis@test.co', password: 'clave-segura-1', terms: '1' });
    let r = await own.post('/panel/crear', { name: 'Barbería Don Luis', sector: 'barberia', examples: '1', whatsapp: '+57 300 123 4567', country: 'CO', city: 'Cali' });
    ok('negocio con agenda creado', r.status === 302);
    // Todos los días abiertos 00:00-23:30 para que siempre haya horarios en las pruebas
    const hrs = {}; for (const d of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) { hrs['h_' + d + '_on'] = '1'; hrs['h_' + d + '_o'] = '06:00'; hrs['h_' + d + '_c'] = '22:00'; }
    r = await own.post('/panel/negocio', { name: 'Barbería Don Luis', whatsapp: '+57 300 123 4567', country: 'CO', color: '#0f766e', agenda_on: '1', agenda_step: '30', agenda_days: '14', agenda_cap: '1', cust_cutoff: '12', ...hrs });
    ok('negocio: guarda el límite para cambiar o cancelar', r.status === 302 && /name="cust_cutoff"[\s\S]*?<option value="12" selected/.test((await own.get('/panel/negocio')).text));

    const days = (await anon.get('/t/barberia-don-luis/agenda?p=')).json().days;
    const day = days[3].day; // 3 días adelante: fuera de la ventana de 12 h
    const slots = (d) => anon.get(`/t/barberia-don-luis/agenda?p=&d=${d}`).then((x) => x.json().slots);
    const s0 = await slots(day);
    const book = async (c, m, extra = {}) => c.postJson('/t/barberia-don-luis/reservar', { day, start: m, name: 'Carlos Pérez', phone: '3001112222', email: 'carlos@test.co', ...extra });
    r = await book(cust, s0[4].m);
    const j = r.json();
    ok('reserva: devuelve el enlace para gestionar la cita', r.status === 200 && /^\/t\/barberia-don-luis\/cita\/[a-f0-9]{24}$/.test(j.manage), r.text);
    const tok = j.manage.split('/').pop(), cita = `/t/barberia-don-luis/cita/${tok}`;
    await sleep(900);
    ok('correo: el cliente recibe "reserva recibida"', mailsTo('carlos@test.co', /recibimos tu reserva/).length === 1, smtp.length);

    // ---------- Página de la cita ----------
    r = await anon.get(cita);
    ok('cita: muestra reserva recibida, calendario y botones de gestión', r.status === 200 && r.text.includes('¡Reserva recibida!') && r.text.includes('calendar.google.com') && r.text.includes('calendario.ics') && r.text.includes('id="cmChange"') && r.text.includes('id="cmCancel"') && r.text.includes('cita.js'), r.status);
    ok('cita: botón de WhatsApp para enviar la reserva', r.text.includes('wa.me/573001234567'));
    ok('cita: un token inválido no muestra nada', (await anon.get('/t/barberia-don-luis/cita/' + 'a'.repeat(24))).status === 302 && (await anon.get('/t/barberia-don-luis/cita/xyz')).status === 302);
    // ---------- .ics ----------
    r = await anon.get(cita + '/calendario.ics');
    const ics = r.text;
    const m0 = s0[4].m, exp = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), Math.floor(m0 / 60) + 5, m0 % 60)).toISOString().replace(/[-:]|\.\d{3}/g, ''); // Bogotá = UTC-5
    ok('ics: tipo, descarga y estructura', r.status === 200 && /text\/calendar/.test(r.headers.get('content-type')) && /attachment; filename="cita-R\d+\.ics"/.test(r.headers.get('content-disposition')) && ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.includes('BEGIN:VEVENT') && ics.trim().endsWith('END:VCALENDAR'), ics.slice(0, 200));
    ok('ics: la hora de inicio está en UTC según la zona del negocio', ics.includes('DTSTART:' + exp), exp + ' vs ' + ics.match(/DTSTART:\S+/)?.[0]);
    ok('ics: duración correcta (fin posterior al inicio) y ninguna línea supera 75 octetos', (() => { const s = ics.match(/DTSTART:(\d{8}T\d{6}Z)/)[1], e = ics.match(/DTEND:(\d{8}T\d{6}Z)/)[1]; return e > s; })() && ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
    ok('ics: resumen con el servicio y el negocio', /SUMMARY:.*Barbería Don Luis/.test(ics));
    ok('ics: de otra cita no se obtiene', (await anon.get('/t/barberia-don-luis/cita/' + 'b'.repeat(24) + '/calendario.ics')).status === 404);

    // ---------- Cambiar horario ----------
    const other = client();
    r = await book(other, s0[8].m, { name: 'Otro Cliente', email: '' });
    ok('otro cliente ocupa el horario 8', r.status === 200);
    const free = await slots(day);
    ok('cambiar: el propio horario cuenta como libre al elegir con ex=token', (await anon.get(`/t/barberia-don-luis/agenda?p=&ex=${tok}&d=${day}`)).json().slots.some((s) => s.m === s0[4].m) && !free.some((s) => s.m === s0[4].m));
    r = await anon.postJson(cita + '/cambiar', { day, start: s0[8].m });
    ok('cambiar: a un horario ocupado da 409', r.status === 409, r.status + r.text);
    r = await anon.postJson(cita + '/cambiar', { day, start: s0[6].m });
    ok('cambiar: a un horario libre funciona', r.status === 200 && r.json().ok, r.text);
    const dbh = new DatabaseSync(DATA + '/vitrina.db');
    let ap = dbh.prepare('SELECT * FROM appointments WHERE token=?').get(tok);
    ok('cambiar: el nuevo horario queda por confirmar y se registra', ap.start_min === s0[6].m && ap.status === 'pending' && ap.rescheduled_at > 0, JSON.stringify(ap));
    ok('cambiar: el horario anterior vuelve a estar libre', (await slots(day)).some((s) => s.m === s0[4].m));
    await sleep(500);
    r = await own.get('/panel/agenda');
    ok('panel: marca "Cambió su horario"', r.text.includes('Cambió su horario'));
    r = await anon.postJson(cita + '/cambiar', { day: '2020-01-01', start: 600 });
    ok('cambiar: un día fuera de la agenda se rechaza', r.status === 409, r.status);

    // ---------- Confirmación por el negocio ----------
    const id = ap.id;
    r = await own.post('/panel/agenda/' + id, { estado: 'confirmed' }); await sleep(900);
    ok('correo: al confirmar, el cliente recibe la confirmación', mailsTo('carlos@test.co', /quedó confirmada/).length >= 1, smtp.length);
    const n1 = smtp.length; await own.post('/panel/agenda/' + id, { estado: 'pending' }); await own.post('/panel/agenda/' + id, { estado: 'confirmed' }); await sleep(600);
    ok('correo: no se repite la confirmación del mismo horario', smtp.length === n1, smtp.length - n1);

    // ---------- Recordatorio manual ----------
    r = await own.post('/panel/agenda/' + id + '/recordado', {});
    ok('recordado: endpoint responde', r.status === 200 && r.json().ok);
    // ---------- Límite de cambio ----------
    // Se mueve la cita a dentro de 5 horas (zona Bogotá) y se envejece su creación: ya no se puede cambiar (límite 12 h) y recibe recordatorio por correo.
    const soon = bogota(Date.now() + 5 * 3600000);
    dbh.prepare('UPDATE appointments SET day=?, start_min=?, end_min=?, created_at=?, remind_sent=NULL WHERE id=?').run(soon.day, soon.min - (soon.min % 30), soon.min - (soon.min % 30) + 30, Date.now() - 6 * 3600000, id);
    r = await anon.get(cita);
    ok('límite: faltan menos de 12 h, no se ofrece cambiar y se explica', r.text.includes('Faltan menos de 12 horas') && !r.text.includes('id="cmChange"'), '');
    r = await anon.postJson(cita + '/cancelar', {});
    ok('límite: cancelar en línea se rechaza (409)', r.status === 409, r.status + r.text);
    const before = smtp.length; await sleep(1400);
    ok('recordatorio: se envía por correo (24 h antes) a quien dejó su correo', mailsTo('carlos@test.co', /te recordamos tu cita/).length === 1, smtp.length - before);
    await sleep(1200);
    ok('recordatorio: no se repite', mailsTo('carlos@test.co', /te recordamos tu cita/).length === 1);
    ap = dbh.prepare('SELECT * FROM appointments WHERE id=?').get(id);
    ok('recordatorio: la cita queda marcada', ap.remind_sent > 0);
    // Sin correo no hay recordatorio automático
    const o2 = dbh.prepare("SELECT id FROM appointments WHERE customer_name='Otro Cliente'").get();
    dbh.prepare('UPDATE appointments SET day=?, start_min=?, end_min=?, created_at=? WHERE id=?').run(soon.day, soon.min - (soon.min % 30) + 60, soon.min - (soon.min % 30) + 90, Date.now() - 6 * 3600000, o2.id);
    await sleep(1200);
    ok('recordatorio: sin correo del cliente no se envía nada', !smtp.map(decode).some((m) => /Otro Cliente/.test(m)));

    // ---------- Cancelar (con tiempo suficiente) ----------
    dbh.prepare('UPDATE appointments SET day=?, start_min=?, end_min=?, status=? WHERE id=?').run(day, s0[6].m, s0[6].m + 30, 'confirmed', id);
    ok('cancelar: con tiempo suficiente la página lo ofrece', (await anon.get(cita)).text.includes('id="cmCancel"'));
    r = await anon.postJson(cita + '/cancelar', {});
    ok('cancelar: funciona', r.status === 200 && r.json().ok, r.text);
    ap = dbh.prepare('SELECT * FROM appointments WHERE id=?').get(id);
    ok('cancelar: queda cancelada por el cliente y el horario libre', ap.status === 'cancelled' && ap.cancelled_by === 'customer' && (await slots(day)).some((s) => s.m === s0[6].m), JSON.stringify(ap));
    r = await anon.postJson(cita + '/cancelar', {});
    ok('cancelar: una cita ya cancelada no se cancela otra vez (409)', r.status === 409);
    r = await anon.get(cita);
    ok('cita cancelada: la página lo dice y no ofrece gestionar', r.text.includes('Cita cancelada') && !r.text.includes('id="cmCancel"'));
    await sleep(900);
    ok('correo: el dueño recibe aviso de la cancelación', mailsTo('luis@test.co', /canceló su cita/).length === 1, smtp.length);
    ok('correo: el dueño recibió también el aviso del cambio de horario', mailsTo('luis@test.co', /cambió su cita/).length === 1);
    r = await own.get('/panel/agenda');
    ok('panel: marca "Canceló el cliente"', r.text.includes('Canceló el cliente'));
    // Desactivar la gestión: ni cambiar ni cancelar en línea
    await own.post('/panel/negocio', { name: 'Barbería Don Luis', whatsapp: '+57 300 123 4567', country: 'CO', color: '#0f766e', agenda_on: '1', cust_cutoff: '-1', ...hrs });
    r = await book(client(), s0[10].m, { name: 'Tercero Uno', email: '' });
    const t3 = r.json().manage;
    r = await anon.get(t3);
    ok('límite desactivado: la cita no ofrece cambiar ni cancelar', r.status === 200 && !r.text.includes('id="cmCancel"') && r.text.includes('escríbele al negocio'), '');
    r = await anon.postJson(t3 + '/cancelar', {});
    ok('límite desactivado: cancelar en línea da 409', r.status === 409);
    ok('seguridad: sin datos de la cita en otra tienda', (await anon.get('/t/otra-tienda/cita/' + tok + '/calendario.ics')).status === 404);
    { // código de reserva único aunque se borre una cita (antes: COUNT+1 repetía números)
      const d2 = new DatabaseSync(DATA + '/vitrina.db'); const sid = d2.prepare("SELECT shop_id s FROM appointments LIMIT 1").get().s;
      d2.prepare("DELETE FROM appointments WHERE id=(SELECT MIN(id) FROM appointments WHERE shop_id=?)").run(sid);
      r = await book(client(), s0[12].m, { name: 'Cuarto Uno', email: '' });
      const rows = d2.prepare('SELECT code FROM appointments WHERE shop_id=?').all(sid).map((x) => x.code);
      ok('código de reserva: no se repite tras borrar una cita', r.status === 200 && new Set(rows).size === rows.length, rows.join(','));
      ok('código de reserva: índice único en la base', !!d2.prepare("SELECT 1 x FROM sqlite_master WHERE name='idx_appt_code'").get());
      d2.close();
    }
    console.log(`✔ ${pass} comprobaciones del Bloque 2 (calendario, cambiar, cancelar, recordatorios)`);
  } finally { srv.kill(); fakeSmtp.close(); fs.rmSync(DATA, { recursive: true, force: true }); }
})().catch((e) => { console.error(e.message); process.exit(1); });
