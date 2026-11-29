// Referidos por HTTP: enlace, cookie, registro con días extra, panel del negocio y página de administración.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const PORT = 4200 + Math.floor(Math.random() * 40), BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-rh-'));
let pass = 0, LOGS = '';
const ok = (name, cond, extra) => { if (!cond) { console.error('✗ ' + name, extra ?? '', '\n--- servidor ---\n' + LOGS.slice(-600)); process.exitCode = 1; throw new Error('Falló: ' + name); } pass++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client(ip) {
  const jar = {};
  const cookie = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  async function req(method, url, { form } = {}) {
    const h = { cookie: cookie(), 'x-forwarded-for': ip }; let body;
    if (form) { h['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
    const r = await fetch(BASE + url, { method, headers: h, body, redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === '' || /Max-Age=0|expires=Thu, 01 Jan 1970/i.test(c)) delete jar[k]; else jar[k] = v; }
    const text = await r.text();
    return { status: r.status, text, loc: r.headers.get('location'), headers: r.headers };
  }
  const csrf = async () => { if (!jar.vt_csrf) await req('GET', '/registro'); return jar.vt_csrf; };
  return { jar, get: (u) => req('GET', u), async post(u, form) { return req('POST', u, { form: { _csrf: await csrf(), ...form } }); } };
}
(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATA_DIR: DATA, ADMIN_EMAIL: 'admin@test.co', ADMIN_PASSWORD: 'admin-pass-123', NODE_ENV: 'development', BASE_URL: BASE, SESSION_SECRET: 'x'.repeat(40), CACHE_SOFT_MS: '0', REG_RATE_MAX: '50', TRIAL_IP_MAX: '50', DEMOS: 'off', MAIL_QUIET: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (d) => { LOGS += d; }); srv.stderr.on('data', (d) => { LOGS += d; });
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/robots.txt'); break; } catch { await sleep(100); } }
    const db = new DatabaseSync(DATA + '/vitrina.db');
    const reg = (c, name, email) => c.post('/registro', { name, email, password: 'clave-segura-1', terms: '1' });
    const a = client('10.0.0.1'); await reg(a, 'Ana Pérez', 'ana@test.co'); await a.post('/panel/crear', { name: 'Tienda de Ana', sector: 'ropa', whatsapp: '+57 300 123 4567', country: 'CO' });
    let r = await a.get('/panel/referidos');
    ok('panel: página de referidos con enlace, estadísticas y explicación', r.status === 200 && /\/r\/[a-z0-9]{7}/.test(r.text) && r.text.includes('Invita y gana') && r.text.includes('Aún no se ha registrado nadie') && r.text.includes('wa.me/?text='), r.status);
    ok('panel: el menú tiene el enlace', r.text.includes('href="/panel/referidos"'));
    const code = r.text.match(/\/r\/([a-z0-9]{7})/)[1];
    // ---------- Enlace ----------
    const b = client('10.0.0.2');
    r = await b.get('/r/' + code);
    ok('enlace: guarda la cookie y lleva al registro', r.status === 302 && r.loc === '/registro' && /vt_ref=/.test((r.headers.getSetCookie() || []).join(';')), r.status);
    r = await b.get('/registro');
    ok('registro: muestra quién invitó y los días extra', r.text.includes('Ana te invitó a Cloubly: recibes 7 días extra de prueba'), '');
    const bad = client('10.0.0.9'); r = await bad.get('/r/codigoinvalido');
    ok('enlace inválido: va al registro sin cookie', r.status === 302 && !/vt_ref/.test((r.headers.getSetCookie() || []).join(';')) && !(await bad.get('/registro')).text.includes('te invitó'));
    // ---------- Registro con el enlace ----------
    await reg(b, 'Beto Gómez', 'beto@test.co');
    const normal = client('10.0.0.3'); await reg(normal, 'Carla Ruiz', 'carla@test.co');
    const ub = db.prepare("SELECT trial_until, created_at FROM users WHERE email='beto@test.co'").get(), uc = db.prepare("SELECT trial_until, created_at FROM users WHERE email='carla@test.co'").get();
    const dB = Math.round((ub.trial_until - ub.created_at) / 86400000), dC = Math.round((uc.trial_until - uc.created_at) / 86400000);
    ok('el invitado recibe 7 días extra de prueba', dB - dC === 7, `${dB} vs ${dC}`);
    ok('queda el referido pendiente y la cookie se borra', db.prepare("SELECT status FROM ref_invites").get().status === 'registered' && !b.jar.vt_ref);
    r = await a.get('/panel/referidos');
    ok('panel: Ana ve 1 invitado probando', r.text.includes('<b>Beto</b>') && r.text.includes('Probando') && !r.text.includes('Gómez'), '');
    // El mismo enlace usado por otra cuenta desde la misma red del invitador → rechazado
    const same = client('10.0.0.1'); await same.get('/r/' + code); await reg(same, 'Falsa Cuenta', 'falsa@test.co');
    ok('misma red del invitador: rechazado y sin días extra', db.prepare("SELECT reason FROM ref_invites WHERE referred_id=(SELECT id FROM users WHERE email='falsa@test.co')").get().reason === 'misma red de registro');
    ok('un rechazado no aparece en el panel del invitador', !(await a.get('/panel/referidos')).text.includes('Falsa'));
    // Un usuario que ya tenía cuenta no recibe nada al visitar el enlace
    // ---------- Administración ----------
    const adm = client('10.0.0.50'); await adm.post('/ingresar', { email: 'admin@test.co', password: 'admin-pass-123' });
    r = await adm.get('/admin/referidos');
    ok('admin: página con ajustes, resumen e invitados (incluye al rechazado)', r.status === 200 && r.text.includes('Referidos') && r.text.includes('Falsa Cuenta') && r.text.includes('Rechazado') && r.text.includes('name="ref_cap_months"') && r.text.includes('name="ref_hold_days"') && r.text.includes('name="ref_daily_max"'), r.status);
    r = await adm.post('/admin/referidos', { accion: 'save', ref_on: '1', ref_months_per: '2', ref_cap_months: '6', ref_guest_days: '10', ref_hold_days: '5', ref_daily_max: '20' });
    ok('admin: guarda los ajustes', r.status === 302 && db.prepare("SELECT value FROM settings WHERE key='ref_cap_months'").get().value === '6');
    r = await adm.post('/admin/referidos', { accion: 'save', ref_on: '1', ref_months_per: '0', ref_cap_months: '6', ref_guest_days: '10', ref_hold_days: '5', ref_daily_max: '20' });
    ok('admin: valores inválidos se rechazan (400)', r.status === 400);
    const rej = db.prepare("SELECT id FROM ref_invites WHERE status='rejected'").get();
    await adm.post('/admin/referidos', { accion: 'approve', id: String(rej.id) });
    ok('admin: aprobar a mano devuelve el referido a pendiente', db.prepare('SELECT status FROM ref_invites WHERE id=?').get(rej.id).status === 'registered');
    const d = client('10.0.0.4'); await d.get('/r/' + code); await reg(d, 'Dani López', 'dani@test.co');
    const ud = db.prepare("SELECT trial_until, created_at FROM users WHERE email='dani@test.co'").get();
    ok('ajuste del admin: ahora los invitados reciben 10 días extra', Math.round((ud.trial_until - ud.created_at) / 86400000) - dC === 10);
    await adm.post('/admin/referidos', { accion: 'save', months_per: '1' }); // sin ref_on: se pausa (y los valores inválidos no cambian nada)
    await adm.post('/admin/referidos', { accion: 'save', ref_months_per: '1', ref_cap_months: '12', ref_guest_days: '7', ref_hold_days: '7', ref_daily_max: '10' });
    const e = client('10.0.0.5'); r = await e.get('/r/' + code);
    ok('programa pausado: el enlace no deja cookie ni días extra', !/vt_ref/.test((r.headers.getSetCookie() || []).join(';')) && !(await e.get('/registro')).text.includes('te invitó'));
    ok('un usuario normal no entra al admin de referidos', (await a.get('/admin/referidos')).status !== 200);
    console.log(`✔ ${pass} comprobaciones de referidos por HTTP`);
  } finally { srv.kill(); fs.rmSync(DATA, { recursive: true, force: true }); }
})().catch((e) => { console.error(e.message); process.exit(1); });
