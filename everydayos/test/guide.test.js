// Pruebas de la guía: base de conocimiento, asistente de ayuda y vistas nuevas.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const help = require('../lib/help');
const assistant = require('../lib/assistant');
const { safeJson } = require('../lib/security');

let n = 0;
function t(name, fn) { try { fn(); n++; console.log('ok - ' + name); } catch (e) { console.error('FAIL - ' + name + '\n  ' + e.message); process.exit(1); } }

const ROOT_ = path.join(__dirname, '..');
const serverSrc = [path.join(ROOT_, 'server.js'), ...fs.readdirSync(path.join(ROOT_, 'routes')).map((f) => path.join(ROOT_, 'routes', f))].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
const SELECTORS = new Set(['@menu', '@search', '@notif', '@help', '@form', '@kpis', '@chart', '@list']);

t('cada sección de ayuda tiene texto, ruta real y pasos válidos', () => {
  for (const [key, p] of Object.entries(help.PAGES)) {
    assert.ok(p.label && p.intro && p.path === '/' + key || key === 'dashboard', 'datos básicos: ' + key);
    const routed = serverSrc.includes(`'/${key}'`) || serverSrc.includes(`  ${key}: {`) || key === 'dashboard';
    assert.ok(routed, 'la ruta /' + key + ' no existe en server.js ni en routes/');
    const viewSrc = require('fs').existsSync(__dirname + '/../views/' + key + '.ejs') ? require('fs').readFileSync(__dirname + '/../views/' + key + '.ejs', 'utf8') : '';
    for (const s of p.steps) {
      const m = s.sel && s.sel.match(/^\[action="([^"]+)"\]$/);
      if (m) assert.ok(viewSrc.includes('action="' + m[1] + '"'), 'el paso apunta a un formulario que no existe: ' + s.sel);
      assert.ok(s.title && s.text, 'paso sin título/texto en ' + key);
      assert.ok(s.sel === null || SELECTORS.has(s.sel) || s.sel.startsWith('#') || s.sel.startsWith('['), 'selector no soportado: ' + s.sel);
    }
  }
});
t('recorrido general: pasos completos y con selectores válidos', () => {
  assert.ok(help.GLOBAL_TOUR.length >= 5);
  help.GLOBAL_TOUR.forEach((s) => { assert.ok(s.title && s.text); assert.ok(s.sel === null || SELECTORS.has(s.sel)); });
});

const asks = [
  ['No sé cómo organizar mis gastos', 'finanzas'],
  ['cómo creo una tarea', 'tareas'],
  ['para qué sirve el calendario', 'calendario'],
  ['quiero agregar un hábito', 'habitos'],
  ['donde veo mis graficas', 'estadisticas'],
  ['como subo un documento', 'documentos'],
];
asks.forEach(([q, section]) => t(`asistente: "${q}" lleva a ${section}`, () => {
  const r = assistant.answer(q);
  assert.strictEqual(r.section, section);
  assert.ok(r.answer && r.links.some((l) => l.href === '/' + section));
}));
t('asistente: saludo, vacío y texto sin sentido no fallan', () => {
  assert.ok(assistant.answer('hola').answer);
  assert.ok(assistant.answer('').answer);
  const r = assistant.answer('asdfghjk');
  assert.ok(r.answer && r.suggestions.length);
});

async function views() {
  const opts = { views: [path.join(__dirname, '..', 'views')] };
  const base = { user: { name: 'Ana Pérez', email: 'a@b.c', plan: 'free' }, safeJson, siteSettings: {}, flash: null };
  const ayuda = await ejs.renderFile(path.join(__dirname, '..', 'views', 'ayuda.ejs'), { ...base, kb: help.publicKB() }, opts);
  assert.ok(ayuda.includes('Centro de ayuda') && ayuda.includes('help-grid') && ayuda.includes('/finanzas?tour=1'));
  assert.ok((ayuda.match(/class="help-card/g) || []).length === Object.keys(help.PAGES).length, 'una tarjeta por sección');
  console.log('ok - ayuda.ejs renderiza una tarjeta por sección'); n++;
  const asis = await ejs.renderFile(path.join(__dirname, '..', 'views', 'asistente.ejs'), base, opts);
  assert.ok(asis.includes('chat-form') && !asis.replace(/<style[\s\S]*?<\/style>/g, '').includes('disabled'));
  console.log('ok - asistente.ejs renderiza y ya no está deshabilitado'); n++;
  const empty = await ejs.renderFile(path.join(__dirname, '..', 'views', 'partials', 'empty.ejs'), { icon: 'money', title: 'T', text: 'X', example: 'E', action: 'Ir', href: '/finanzas' }, opts);
  assert.ok(empty.includes('nx-empty') && empty.includes('href="/finanzas"') && empty.includes('Ejemplo: E'));
  const empty2 = await ejs.renderFile(path.join(__dirname, '..', 'views', 'partials', 'empty.ejs'), { icon: 'list', title: 'T', text: 'X', action: 'Crear' }, opts);
  assert.ok(empty2.includes('data-nx-focus'));
  const xss = await ejs.renderFile(path.join(__dirname, '..', 'views', 'partials', 'empty.ejs'), { icon: 'list', title: '<img onerror=x>', text: '"><b>' }, opts);
  assert.ok(!xss.includes('<img onerror') && !xss.includes('"><b>'));
  console.log('ok - empty.ejs: acción a página, acción al formulario y texto escapado'); n++;
}
views().then(() => { console.log(`Pruebas de guía: ${n} ok.`); process.exit(0); }).catch((e) => { console.error('FAIL - vistas\n  ' + e.message); process.exit(1); });
