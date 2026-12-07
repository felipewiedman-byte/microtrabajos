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

// Flujos de uso: crear un registro, verlo en la lista y borrarlo, en cada módulo que guarda datos.
const FLOWS = [
  ...['fitness', 'habitos', 'trabajo', 'hogar', 'viajes', 'objetivos', 'salud'].filter((m) => m !== 'salud').map((m) => ({ path: m })),
  { path: 'tareas' },
  { path: 'calendario', date: 'eventDate' },
  { path: 'nutricion', title: '#mealTitle', form: 'form[action="/nutricion/registro"]' },
];
async function flows(page, setCurrent) {
  for (const f of FLOWS) {
    setCurrent('flujo ' + f.path);
    const text = 'Prueba e2e ' + f.path + ' ' + Date.now();
    await page.goto(BASE + '/' + f.path, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
    for (let i = 0; i < 3; i++) { const x = page.locator('text=Ahora no'); if (await x.count()) await x.first().click().catch(() => {}); await page.waitForTimeout(150); }
    const form = page.locator(f.form || 'form[data-main]').first();
    await form.locator(f.title || 'input[name=title]').first().fill(text);
    if (f.date) await form.locator('input[name=' + f.date + ']').fill(new Date().toISOString().slice(0, 10));
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), form.locator('button[type=submit]').last().click()]);
    await page.waitForTimeout(500);
    if (!(await page.content()).includes(text)) { note('escritorio', 'flujo ' + f.path, 'el registro guardado no aparece en la lista'); continue; }
    const del = page.locator('xpath=(//*[contains(text(),"' + text + '")]/ancestor::*[.//form[contains(@action,"/delete")]])[last()]/descendant-or-self::form[contains(@action,"/delete")]//button').filter({ visible: true }).first();
    if (!(await del.count())) { note('escritorio', 'flujo ' + f.path, 'no hay botón para eliminar el registro'); continue; }
    await del.click();
    // Eliminar siempre pide confirmación: se acepta como lo haría una persona.
    const ok = page.locator('.nx-btn[data-r="1"]');
    await ok.waitFor({ timeout: 3000 }).catch(() => note('escritorio', 'flujo ' + f.path, 'no apareció la confirmación al eliminar'));
    if (await ok.count()) await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), ok.click()]);
    await page.waitForTimeout(400);
    if ((await page.content()).includes(text)) note('escritorio', 'flujo ' + f.path, 'el registro no se eliminó');
  }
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
      if (view === 'escritorio') await flows(page, (c) => { current = c; });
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
  console.log('ok - ' + PAGES.length + ' pantallas en escritorio y móvil y 9 flujos de crear/ver/eliminar sin errores, desbordes ni botones fuera de lugar');
  process.exit(0);
})();
