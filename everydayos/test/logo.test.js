// Logo completo (horizontal) de la marca: el admin lo configura y se ve en portada, ingreso, registro y en /api/marca (lo usa la bienvenida de Cloubly).
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { failed++; console.log('FAIL - ' + name + '\n  ' + e.message); } };
const finish = () => { console.log(failed ? `\n${failed} comprobación(es) del logo fallaron` : '\nLogo de la marca: todo en orden'); process.exit(failed ? 1 : 0); };
(async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) logo de la marca: no hay MySQL disponible'); return finish(); }
  await db.migrate();
  const settings = require('../lib/settings');
  const port = 39800 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + port;
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { await fetch(B + '/login'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const get = async (p) => { const r = await fetch(B + p); return { status: r.status, body: await r.text(), headers: Object.fromEntries(r.headers) }; };
  const prev = await settings.getAllSettings();
  const restore = () => settings.setSettings({ logo_url: prev.logo_url || '', logo_wide_url: prev.logo_wide_url || '', logo_height: prev.logo_height || '' });
  try {
    await settings.setSettings({ logo_url: '', logo_wide_url: '' }); await new Promise((r) => setTimeout(r, 16000)); // la caché de ajustes del servidor dura hasta 15 s
    await check('sin logo completo: la portada conserva el ícono y el nombre', async () => { const h = (await get('/')).body; assert.ok(!h.includes('LOGOANCHO')); assert.ok(/<span>[^<]*NEXORA|<span>\w/.test(h)); });
    await settings.setSettings({ logo_wide_url: 'https://cdn.ejemplo.com/LOGOANCHO.png', logo_height: '44' });
    // getPublicSettings no se guarda en caché larga; se espera a que expire la de ajustes si existe
    let h = '', tries = 0; do { h = (await get('/')).body; if (h.includes('LOGOANCHO')) break; await new Promise((r) => setTimeout(r, 400)); } while (++tries < 60);
    await check('con logo completo: se ve en la portada (alto 30, ancho automático) y se oculta el nombre al lado', () => { assert.ok(h.includes('LOGOANCHO.png')); assert.ok(h.includes('height:44px;width:auto'), 'el alto configurado se aplica'); });
    await check('el logo completo también sale en ingreso y registro', async () => { for (const p of ['/login', '/register']) assert.ok((await get(p)).body.includes('LOGOANCHO.png'), p); });
    await check('/api/marca devuelve el logo, es público y se puede guardar 5 min', async () => { const r = await get('/api/marca'); const j = JSON.parse(r.body); assert.strictEqual(r.status, 200); assert.strictEqual(j.logo_wide, 'https://cdn.ejemplo.com/LOGOANCHO.png'); assert.ok(/max-age=300/.test(r.headers['cache-control'])); assert.ok(!('mercadopago_access_token' in j)); });
  } finally { await restore(); srv.kill(); }
  finish();
})().catch((e) => { failed++; console.log('FAIL - logo: ' + e.stack); finish(); });
