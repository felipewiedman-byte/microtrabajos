// Las demos de versiones anteriores (usuarios con rol "demo") se adoptan: quedan de solo lectura y no se duplican.
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-ad-')); process.env.DEMOS = 'on';
const { run, one, now } = require('../lib/db');
const Demo = require('../lib/demo');
let pass = 0; const ok = (n, c, x) => { if (!c) { console.error('✗ ' + n, x ?? ''); process.exit(1); } pass++; };
const mk = (slug, email, role, name) => { const u = run("INSERT INTO users(name,email,password_hash,role,plan,created_at) VALUES ('d',?,'x',?,'basic',?)", email, role, now()); return run("INSERT INTO shops(user_id,slug,name,whatsapp,created_at) VALUES (?,?,?,'573000000000',?)", Number(u.lastInsertRowid), slug, name, now()); };
mk('demo-barberia', 'demo-barberia@demo.invalid', 'demo', 'Barbería El Corte'); mk('demo-moda', 'demo-moda@demo.invalid', 'demo', 'Moda Real');
mk('demo-mia', 'duena@test.co', 'owner', 'Negocio real'); mk('demo-restaurante', 'real-rest@test.co', 'owner', 'Restaurante de un cliente');
Demo.ensure(); Demo.ensure();
const flag = (s) => (one('SELECT is_demo d FROM shops WHERE slug=?', s) || {}).d;
ok('adopta la barbería existente como demo (solo lectura)', flag('demo-barberia') === 1);
ok('adopta demo-moda y no crea otra de ropa', flag('demo-moda') === 1 && !one("SELECT 1 x FROM shops WHERE slug='demo-ropa'"));
ok('no toca la tienda de un dueño real aunque se llame demo-…', flag('demo-mia') === 0);
ok('si un dueño real ocupa el enlace de una demo, no se marca y la demo se crea en otro enlace', flag('demo-restaurante') === 0 && flag('cloubly-demo-restaurante') === 1);
const l = Demo.list();
ok('lista las 4 con el enlace adoptado', l.length === 4 && l.find((x) => x.sector === 'restaurante').slug === 'cloubly-demo-restaurante' && l.find((x) => x.sector === 'barberia').slug === 'demo-barberia' && l.find((x) => x.sector === 'ropa').slug === 'demo-moda' && l.find((x) => x.sector === 'ropa').name === 'Moda Real', JSON.stringify(l.map((x) => x.slug)));
ok('es idempotente: 2 llamadas no duplican', one("SELECT COUNT(*) c FROM shops WHERE slug IN ('demo-unas')").c === 1);
console.log(`✔ ${pass} comprobaciones de adopción de demos`);
