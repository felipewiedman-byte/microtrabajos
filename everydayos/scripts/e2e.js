'use strict';
// Prueba de navegador real: recorre todas las pantallas en escritorio y móvil y falla si algo se rompe.
//   npm run e2e            (arranca su propio servidor en un puerto libre; necesita la base de datos y Chromium)
// Revisa en cada pantalla: respuesta correcta, errores de JavaScript, desborde horizontal, recursos que no cargan,
// botón "¿Cómo funciona?" visible y fijo a la pantalla, y la campana junto a la foto en móvil.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('playwright');
const NAV = require('../lib/nav');

const PORT = 3300 + Math.floor(Math.random() * 400);
const BASE = 'http://127.0.0.1:' + PORT;
const PAGES = Array.from(new Set(['dashboard', 'perfil', 'modulos', ...NAV.GROUPS.flatMap((g) => g.items.map((i) => i[0]))]));
const VIEWS = [['escritorio', { width: 1366, height: 800 }], ['móvil', { width: 390, height: 800 }]];
const problems = [];
const note = (view, page, msg) => problems.push(`${view} /${page}: ${msg}`);

async function waitUp(srv) {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE + '/login')).ok) return; } catch (e) { /* aún arrancando */ }
    if (srv.exitCode !== null) throw new Error('El servidor se cerró al arrancar.');
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('El servidor no respondió a tiempo.');
}

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  let browser;
  try {
    await waitUp(srv);
    browser = await chromium.launch();
    const email = 'e2e' + Date.now() + '@ejemplo.com';
    for (const [view, size] of VIEWS) {
      const ctx = await browser.newContext({ viewport: size });
      const page = await ctx.newPage();
      let current = 'registro';
      page.on('pageerror', (e) => note(view, current, 'error de JavaScript: ' + e.message));
      page.on('requestfailed', (r) => { const u = r.url(); if (u.startsWith(BASE)) note(view, current, 'no cargó ' + u.replace(BASE, '')); });
      page.on('response', (r) => { if (r.url().startsWith(BASE) && r.status() >= 400 && !/favicon/.test(r.url())) note(view, current, r.status() + ' en ' + r.url().replace(BASE, '')); });
      await page.route(/fonts\.(googleapis|gstatic)|unsplash/, (r) => r.abort());

      await page.goto(BASE + '/register', { waitUntil: 'domcontentloaded' });
      await page.fill('input[name=name]', 'Prueba');
      await page.fill('input[name=email]', view[0] + email);
      await page.fill('input[name=password]', 'secreto12345');
      await Promise.all([page.waitForURL('**/dashboard'), page.click('button[type=submit]')]);

      for (const slug of PAGES) {
        current = slug;
        const res = await page.goto(BASE + '/' + slug, { waitUntil: 'domcontentloaded' });
        if (!res || res.status() >= 400) { note(view, slug, 'respuesta ' + (res && res.status())); continue; }
        await page.waitForTimeout(900);
        // La guía de bienvenida puede tapar la pantalla la primera vez: se descarta como lo haría una persona.
        for (let i = 0; i < 3; i++) { const x = page.locator('text=Ahora no'); if (await x.count()) await x.first().click().catch(() => {}); await page.waitForTimeout(200); }
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 1) note(view, slug, 'desborde horizontal de ' + over + 'px');
        const help = await page.evaluate(() => {
          const b = document.getElementById('nx-help-btn');
          if (!b) return 'falta';
          const r = b.getBoundingClientRect();
          return getComputedStyle(b).position === 'fixed' && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.width > 0 ? 'ok' : 'fuera de pantalla o no fijo';
        });
        if (help !== 'ok') note(view, slug, 'botón "¿Cómo funciona?": ' + help);
        if (view === 'móvil') {
          const bell = await page.evaluate(() => {
            const w = document.getElementById('nexora-notif-wrap'); if (!w) return 'ok';
            const r = w.getBoundingClientRect(); return r.width > 0 && r.top < 90 ? 'ok' : 'mal ubicada';
          });
          if (bell !== 'ok') note(view, slug, 'campana ' + bell);
        }
      }
      await ctx.close();
    }
  } catch (e) {
    problems.push('Fallo del recorrido: ' + e.message);
  } finally {
    if (browser) await browser.close();
    srv.kill();
  }
  if (problems.length) {
    console.log('FAIL - ' + problems.length + ' problema(s):');
    Array.from(new Set(problems)).forEach((p) => console.log('  · ' + p));
    process.exit(1);
  }
  console.log('ok - ' + PAGES.length + ' pantallas en escritorio y móvil sin errores, desbordes ni botones fuera de lugar');
  process.exit(0);
})();
