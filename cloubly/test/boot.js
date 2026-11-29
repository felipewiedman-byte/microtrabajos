// Arranque con una base de datos de producción "sucia": tablas antiguas con otras columnas no deben tumbar el sitio.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-bt-')), PORT = 4500 + Math.floor(Math.random() * 90);
let pass = 0; const ok = (n, c, x) => { if (!c) { console.error('✗ ' + n, x ?? ''); process.exit(1); } pass++; };
const env = { ...process.env, PORT, DATA_DIR: DATA, NODE_ENV: 'production', BASE_URL: `http://127.0.0.1:${PORT}`, DEMOS: 'off', SESSION_SECRET: 'x'.repeat(40), ADMIN_EMAIL: 'a@t.co', ADMIN_PASSWORD: 'admin-pass-123', TRUST_PROXY: '1' };
// 1) crear la base con la estructura actual
let r = spawnSync(process.execPath, ['--no-warnings', '-e', "require('./lib/db');require('./lib/agenda');require('./lib/referrals');require('./lib/plans');require('./lib/pages');"], { cwd: ROOT, env, encoding: 'utf8' });
ok('se crea la base con la estructura actual', r.status === 0, r.stderr);
// 1b) las tareas periódicas usan índices parciales en vez de recorrer toda la tabla
r = spawnSync(process.execPath, ['--no-warnings', '-e', `const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.env.DATA_DIR+'/vitrina.db',{readOnly:true});
const Q={paypend:"SELECT * FROM orders WHERE pay_status='pending' AND status<>'cancelled' AND created_at>1 ORDER BY created_at DESC LIMIT 40", deppend:"SELECT * FROM appointments WHERE dep_status='pending' AND dep_provider<>'' AND created_at>1", await:"UPDATE appointments SET status='expired' WHERE status='awaiting_payment' AND dep_expires<1", remind:"SELECT a.* FROM appointments a WHERE a.status IN ('pending','confirmed') AND a.customer_email<>'' AND a.remind_sent IS NULL AND a.day BETWEEN '2026-01-01' AND '2026-12-31'", held:"SELECT * FROM ref_invites WHERE status='held' AND reward_at<=1 ORDER BY reward_at LIMIT 100", sess:"DELETE FROM sessions WHERE expires < 1"};
const o={};for(const [k,q] of Object.entries(Q))o[k]=d.prepare('EXPLAIN QUERY PLAN '+q).all().map(x=>x.detail).join(' ; ');console.log(JSON.stringify(o));`], { cwd: ROOT, env, encoding: 'utf8' });
const plans = JSON.parse(r.stdout.trim().split('\n').pop());
for (const [k, idx] of [['paypend', 'idx_ord_paypend'], ['deppend', 'idx_appt_deppend'], ['await', 'idx_appt_await'], ['remind', 'idx_appt_remind'], ['held', 'idx_refinv_held'], ['sess', 'idx_sessions_exp']]) ok(`tarea periódica "${k}" usa el índice ${idx} (sin recorrer la tabla)`, plans[k].includes(idx), plans[k]);
// 2) ensuciarla como una base antigua: tablas y columnas con otro formato, y un marcador de migración que ya no coincide
r = spawnSync(process.execPath, ['--no-warnings', '-e', `const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.env.DATA_DIR+'/vitrina.db');
d.exec("DROP TABLE ref_invites; CREATE TABLE ref_invites (x INTEGER, y TEXT); DROP TABLE staff_services; CREATE TABLE staff_services (algo TEXT); DROP INDEX IF EXISTS idx_appt_day; DROP INDEX IF EXISTS idx_ord_paypend; DELETE FROM settings WHERE key IN ('layout_market_v2','themes_v2','home_v5','plan_staff_v1','rf_cols_v1');");d.close();`], { cwd: ROOT, env, encoding: 'utf8' });
ok('se simula la base antigua', r.status === 0, r.stderr);
// 3) arrancar el servidor real sobre esa base
const srv = spawn(process.execPath, ['--no-warnings', 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
let logs = ''; srv.stdout.on('data', (d) => { logs += d; }); srv.stderr.on('data', (d) => { logs += d; });
(async () => {
  let up = false; for (let i = 0; i < 80 && !up; i++) { try { up = (await fetch(`http://127.0.0.1:${PORT}/robots.txt`)).ok; } catch { /* aún no */ } if (!up) await new Promise((s) => setTimeout(s, 100)); }
  ok('el servidor arranca aunque la base traiga tablas con otras columnas', up, logs.slice(-500));
  for (const u of ['/', '/planes', '/registro', '/demo']) ok(`GET ${u} responde 200`, (await fetch(`http://127.0.0.1:${PORT}${u}`, { headers: { 'x-forwarded-proto': 'https' } })).status === 200, u);
  ok('lo que no pudo hacer queda registrado con un mensaje claro (no en silencio)', /Esquema: no se pudo/.test(logs), logs.slice(-400));
  ok('no hubo caída por error no controlado', !/TypeError|ReferenceError|SqliteError|ERR_SQLITE/.test(logs.replace(/Esquema: no se pudo[^\n]*/g, '')), logs.slice(-400));
  srv.kill('SIGTERM'); await new Promise((res) => srv.on('exit', res));
  // 4) la migración que sí puede correr, corrió (y el marcador quedó puesto)
  r = spawnSync(process.execPath, ['--no-warnings', '-e', `const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.env.DATA_DIR+'/vitrina.db',{readOnly:true});console.log(JSON.stringify(d.prepare("SELECT key FROM settings WHERE key IN ('layout_market_v2','themes_v2','home_v5')").all().map(x=>x.key).sort()), !!d.prepare("SELECT 1 x FROM sqlite_master WHERE name='idx_ord_paypend'").get())`], { cwd: ROOT, env, encoding: 'utf8' });
  ok('las migraciones y los índices que sí se pueden aplicar se aplicaron', r.stdout.includes('["home_v5","layout_market_v2","themes_v2"]') && r.stdout.includes('true'), r.stdout + r.stderr);
  fs.rmSync(DATA, { recursive: true, force: true });
  console.log(`✔ ${pass} comprobaciones de arranque con base de datos antigua`);
})().catch((e) => { console.error(e); process.exit(1); });
