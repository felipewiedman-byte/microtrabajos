// Red de seguridad: un error inesperado no tumba el servidor; si se repite demasiado se reinicia; el cierre es ordenado.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0; const ok = (n, c, x) => { if (!c) { console.error('✗ ' + n, x ?? ''); process.exit(1); } pass++; };
const node = (code) => spawnSync(process.execPath, ['--no-warnings', '-e', code], { cwd: ROOT, encoding: 'utf8', timeout: 15000 });

let r = node(`require('./lib/guard').install({ log: () => {} }); Promise.reject(new Error('x')); setTimeout(() => { console.log('VIVO'); process.exit(0); }, 150);`);
ok('una promesa rechazada sin capturar no mata el proceso', r.status === 0 && r.stdout.includes('VIVO'), r.stderr);
r = node(`require('./lib/guard').install({ log: () => {} }); setTimeout(() => { throw new Error('y'); }, 10); setTimeout(() => { console.log('VIVO'); process.exit(0); }, 150);`);
ok('una excepción no capturada no mata el proceso', r.status === 0 && r.stdout.includes('VIVO'), r.stderr);
r = node(`const logs = []; require('./lib/guard').install({ log: (...a) => logs.push(a.join(' ')) }); Promise.reject(new Error('con-detalle')); setTimeout(() => { console.log(logs.join('|').includes('con-detalle') ? 'REGISTRADO' : 'NO'); process.exit(0); }, 100);`);
ok('el error queda registrado con su detalle', r.stdout.includes('REGISTRADO'), r.stdout + r.stderr);
r = node(`require('./lib/guard').install({ log: () => {}, max: 5, windowMs: 60000 }); for (let i = 0; i < 6; i++) Promise.reject(new Error('r' + i)); setTimeout(() => { console.log('VIVO'); process.exit(0); }, 300);`);
ok('con 5 errores seguidos en un minuto se reinicia de forma ordenada (código 1)', r.status === 1 && !r.stdout.includes('VIVO'), r.status + r.stdout);
r = node(`const http = require('http'); const g = require('./lib/guard'); let cerrada = false; const s = http.createServer((q, res) => res.end('ok')).listen(0, () => { g.shutdown(s, () => { cerrada = true; console.log('BD-CERRADA'); }, { log: (m) => console.log(m) }); process.kill(process.pid, 'SIGTERM'); });`);
ok('SIGTERM cierra el servidor y la base de datos y sale con código 0', r.status === 0 && r.stdout.includes('SIGTERM: cerrando') && r.stdout.includes('BD-CERRADA'), r.status + r.stdout + r.stderr);

// El servidor real: arranca, responde y se cierra bien con SIGTERM
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-gd-')), PORT = 4400 + Math.floor(Math.random() * 90);
const srv = spawn(process.execPath, ['--no-warnings', 'server.js'], { cwd: ROOT, env: { ...process.env, PORT, DATA_DIR: DATA, NODE_ENV: 'development', DEMOS: 'off', SESSION_SECRET: 'x'.repeat(40), ADMIN_EMAIL: 'a@t.co', ADMIN_PASSWORD: 'admin-pass-123' }, stdio: ['ignore', 'pipe', 'pipe'] });
let logs = ''; srv.stdout.on('data', (d) => { logs += d; }); srv.stderr.on('data', (d) => { logs += d; });
(async () => {
  for (let i = 0; i < 60; i++) { try { const x = await fetch(`http://127.0.0.1:${PORT}/robots.txt`); if (x.ok) break; } catch { /* aún no */ } await new Promise((s) => setTimeout(s, 100)); }
  ok('el servidor real arranca y responde', (await fetch(`http://127.0.0.1:${PORT}/planes`)).status === 200, logs);
  const exited = new Promise((res) => srv.on('exit', (code) => res(code)));
  srv.kill('SIGTERM'); const code = await Promise.race([exited, new Promise((res) => setTimeout(() => res('timeout'), 6000))]);
  ok('el servidor real se cierra ordenadamente con SIGTERM (código 0, en menos de 6 s)', code === 0 && logs.includes('SIGTERM: cerrando'), code + logs.slice(-300));
  // Puerto ocupado: error claro y salida con código 1 (para que pm2 lo muestre)
  const srv1 = spawn(process.execPath, ['--no-warnings', '-e', `require('http').createServer().listen(${PORT}, () => console.log('LISTO'))`], { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res) => srv1.stdout.on('data', res));
  const busy = spawnSync(process.execPath, ['--no-warnings', 'server.js'], { cwd: ROOT, env: { ...process.env, PORT, DATA_DIR: DATA, NODE_ENV: 'development', DEMOS: 'off', SESSION_SECRET: 'x'.repeat(40) }, encoding: 'utf8', timeout: 15000 });
  srv1.kill();
  ok('con el puerto ocupado informa el motivo y sale con código 1 (no se queda colgado)', busy.status === 1 && /No se pudo escuchar en el puerto/.test(busy.stdout + busy.stderr), busy.status + busy.stderr.slice(0, 200));
  fs.rmSync(DATA, { recursive: true, force: true });
  console.log(`✔ ${pass} comprobaciones de la red de seguridad del servidor`);
})().catch((e) => { console.error(e); process.exit(1); });
