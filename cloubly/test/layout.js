// Estilo por defecto: los negocios de productos pasan a "Tienda"; comida y servicios siguen en "Lista"; lo que cada uno eligió se respeta.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-ly-')), env = { ...process.env, DATA_DIR: DATA };
const run = (code) => spawnSync(process.execPath, ['--no-warnings', '-e', code], { cwd: path.join(__dirname, '..'), env, encoding: 'utf8' });
let pass = 0; const ok = (n, c, x) => { if (!c) { console.error('✗ ' + n, x ?? ''); process.exit(1); } pass++; };
// 1) crear la base con la estructura actual y simular el estado de producción: negocios en "market" y la migración sin aplicar
let r = run(`require('./lib/db');const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.env.DATA_DIR+'/vitrina.db');
const u=(e)=>Number(d.prepare("INSERT INTO users(name,email,password_hash,created_at) VALUES ('x',?,'x',1)").run(e).lastInsertRowid);
const s=(n,k,l)=>d.prepare('INSERT INTO shops(user_id,slug,name,kind,layout,created_at) VALUES (?,?,?,?,?,1)').run(u(n+'@t.co'),n,n,k,l);
s('prod-market','productos','market');s('prod-grid','productos','grid');s('prod-list','productos','list');s('comida-market','comida','market');s('serv-list','servicios','list');
d.exec("DELETE FROM settings WHERE key IN ('layout_list_v1','layout_market_v2')");d.close();`);
ok('preparación de la base', r.status === 0, r.stderr);
// 2) arrancar con el código nuevo: debe aplicar la migración
r = run(`const {all}=require('./lib/db');console.log(JSON.stringify(all("SELECT slug,layout FROM shops ORDER BY slug")))`);
const rows = Object.fromEntries(JSON.parse(r.stdout.trim()).map((x) => [x.slug, x.layout]));
ok('los negocios de productos terminan en "Tienda" y los de comida (que estaban en Tienda sin elegirlo) vuelven a "Lista"', rows['prod-market'] === 'market' && rows['prod-list'] === 'market' && rows['comida-market'] === 'list' && rows['serv-list'] === 'list', r.stdout + r.stderr);
ok('los que eligieron Cuadrícula no cambian', rows['prod-grid'] === 'grid');
// 3) la migración es de una sola vez: si alguien elige "Tienda" después, se respeta
run(`const {run}=require('./lib/db');run("UPDATE shops SET layout='list' WHERE slug='prod-market'")`);
r = run(`const {one}=require('./lib/db');console.log(one("SELECT layout FROM shops WHERE slug='prod-market'").layout)`);
ok('si después elige "Lista" a propósito, se respeta al reiniciar', r.stdout.trim() === 'list', r.stdout + r.stderr);
fs.rmSync(DATA, { recursive: true, force: true });
console.log(`✔ ${pass} comprobaciones del estilo por defecto`);
