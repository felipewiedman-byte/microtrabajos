// El estilo "Tienda" no es el de por defecto: la migración devuelve a "Lista" a quienes quedaron en "Tienda" sin elegirlo.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-ly-')), env = { ...process.env, DATA_DIR: DATA };
const run = (code) => spawnSync(process.execPath, ['--no-warnings', '-e', code], { cwd: path.join(__dirname, '..'), env, encoding: 'utf8' });
let pass = 0; const ok = (n, c, x) => { if (!c) { console.error('✗ ' + n, x ?? ''); process.exit(1); } pass++; };
// 1) crear la base con la estructura actual y simular el estado de producción: negocios en "market" y la migración sin aplicar
let r = run(`require('./lib/db');const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.env.DATA_DIR+'/vitrina.db');
const u=(e)=>Number(d.prepare("INSERT INTO users(name,email,password_hash,created_at) VALUES ('x',?,'x',1)").run(e).lastInsertRowid);
const s=(n,k,l)=>d.prepare('INSERT INTO shops(user_id,slug,name,kind,layout,created_at) VALUES (?,?,?,?,?,1)').run(u(n+'@t.co'),n,n,k,l);
s('prod-market','productos','market');s('prod-grid','productos','grid');s('prod-list','productos','list');s('comida-market','comida','market');
d.exec("DELETE FROM settings WHERE key='layout_list_v1'");d.close();`);
ok('preparación de la base', r.status === 0, r.stderr);
// 2) arrancar con el código nuevo: debe aplicar la migración
r = run(`const {all}=require('./lib/db');console.log(JSON.stringify(all("SELECT slug,layout FROM shops ORDER BY slug")))`);
const rows = Object.fromEntries(JSON.parse(r.stdout.trim()).map((x) => [x.slug, x.layout]));
ok('los negocios en "Tienda" vuelven a "Lista"', rows['prod-market'] === 'list' && rows['comida-market'] === 'list', r.stdout + r.stderr);
ok('los que eligieron Cuadrícula o Lista no cambian', rows['prod-grid'] === 'grid' && rows['prod-list'] === 'list');
// 3) la migración es de una sola vez: si alguien elige "Tienda" después, se respeta
run(`const {run}=require('./lib/db');run("UPDATE shops SET layout='market' WHERE slug='prod-grid'")`);
r = run(`const {one}=require('./lib/db');console.log(one("SELECT layout FROM shops WHERE slug='prod-grid'").layout)`);
ok('elegir "Tienda" a propósito después se respeta al reiniciar', r.stdout.trim() === 'market', r.stdout + r.stderr);
fs.rmSync(DATA, { recursive: true, force: true });
console.log(`✔ ${pass} comprobaciones del estilo por defecto`);
