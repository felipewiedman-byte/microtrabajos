// Agrega (o actualiza) el interruptor "Página de bienvenida" del admin de Cloubly SIN reemplazar archivos:
// edita pocos archivos del despliegue (con respaldo) y aborta sin cambiar nada si algo no coincide.
// Uso:  node parche-bienvenida.js /var/www/cloubly_d51
const fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || '.');
const f = { pub: path.join(root, 'routes/public.js'), adm: path.join(root, 'routes/admin.js'), view: path.join(root, 'views/admin/pages.ejs'), lib: path.join(root, 'lib/bienvenida.js') };
for (const k of ['pub', 'adm', 'view']) if (!fs.existsSync(f[k])) { console.error('No existe ' + f[k]); process.exit(1); }
if (!fs.existsSync(path.join(root, 'public/bienvenida.html'))) { console.error('Falta public/bienvenida.html'); process.exit(1); }
const mine = fs.readFileSync(path.join(__dirname, 'lib/bienvenida.js'), 'utf8');
const src = {}; for (const k of ['pub', 'adm', 'view']) src[k] = fs.readFileSync(f[k], 'utf8');
const out = {};

// 1) Ruta de inicio -> usa lib/bienvenida.js
const HOME = "r.get('/', (req, res, next) => showPage('home', req, res, next));";
const OLD = "return res.sendFile(require('path').join(__dirname, '..', 'public', 'bienvenida.html'));";
const NEWRET = "return require('../lib/bienvenida').send(res, settings());";
if (src.pub.includes(NEWRET)) { /* ya al día */ }
else if (src.pub.includes(OLD)) out.pub = src.pub.replace("res.set('Cache-Control', 'no-cache'); " + OLD, NEWRET);
else if (src.pub.split(HOME).length === 2) out.pub = src.pub.replace(HOME, "r.get('/', (req, res, next) => { // BIENVENIDA-CLOUBLY\n  if (settings().bienvenida_on === '1' && req.query.sitio !== '1') " + "{ " + NEWRET + " }\n  showPage('home', req, res, next);\n});");
else { console.error('No encuentro la ruta de inicio en routes/public.js; no se cambió nada.'); process.exit(1); }

// 2) Interruptor en el admin (solo la primera vez)
if (!src.adm.includes('BIENVENIDA-CLOUBLY')) {
  const AN = "r.get('/', (req, res) => {";
  if (src.adm.split(AN).length !== 2) { console.error('No encuentro el punto de inserción en routes/admin.js; no se cambió nada.'); process.exit(1); }
  out.adm = src.adm.replace(AN, `// BIENVENIDA-CLOUBLY
r.use((req, res, next) => { res.locals.bienvenidaOn = require('../lib/db').settings().bienvenida_on === '1'; next(); });
r.post('/bienvenida', (req, res, next) => {
  try { const D = require('../lib/db'), on = D.settings().bienvenida_on !== '1'; D.setSetting('bienvenida_on', on ? '1' : '0');
    req.flash('ok', on ? 'Página de bienvenida activada: es lo primero que se ve en cloubly.com.' : 'Página de bienvenida desactivada: vuelve el inicio de siempre.'); res.redirect('/admin/paginas'); } catch (e) { next(e); }
});
` + AN);
  const CARD = `<div class="card"><h3>Página de bienvenida (elegir Cloubly o Cloubly Life)</h3>
  <p class="muted small" style="margin:0 0 12px">Pantalla completa que se ve primero al abrir cloubly.com. La persona elige entre crear su tienda o organizar su vida. Desactivada, vuelve tu inicio de siempre. El inicio normal siempre está en /?sitio=1.</p>
  <form method="post" action="/admin/bienvenida" class="row" style="align-items:center;gap:12px"><input type="hidden" name="_csrf" value="<%= csrf %>">
    <span class="badge <%= locals.bienvenidaOn ? 'ok' : 'warn' %>"><%= locals.bienvenidaOn ? 'Activada' : 'Desactivada' %></span>
    <button class="btn <%= locals.bienvenidaOn ? '' : 'btn-p' %>"><%= locals.bienvenidaOn ? 'Desactivar' : 'Activar' %></button></form>
</div>
`;
  const m = src.view.match(/<div class="page-h">[\s\S]*?<\/div>\n/);
  if (m) out.view = src.view.replace(m[0], m[0] + CARD);
  else if (src.view.includes("<%- include('_tabs') %>")) out.view = src.view.replace("<%- include('_tabs') %>", "<%- include('_tabs') %>\n" + CARD);
  else { console.error('No encuentro dónde poner el botón en views/admin/pages.ejs; no se cambió nada.'); process.exit(1); }
}

// 3) Tamaños de logos y letras de la bienvenida, configurables en el admin (solo la primera vez)
{
  const admCur = out.adm || src.adm, MK = '// BIENVENIDA-CLOUBLY\n';
  if (!admCur.includes('BIENVENIDA-TAMANOS')) {
    if (!admCur.includes(MK)) { console.error('No encuentro el interruptor ya instalado en routes/admin.js; no se cambió nada.'); process.exit(1); }
    out.adm = admCur.replace(MK, MK + `// BIENVENIDA-TAMANOS
r.use((req, res, next) => { const s = require('../lib/db').settings(); res.locals.bvSizes = { logo: s.bv_logo || '', life: s.bv_life || '', title: s.bv_title || '', text: s.bv_text || '' }; next(); });
r.post('/bienvenida/tamanos', (req, res, next) => {
  try { const D = require('../lib/db'), n = (v, lo, hi) => { const x = parseInt(v, 10); return Number.isFinite(x) ? String(Math.min(hi, Math.max(lo, x))) : ''; };
    D.setSetting('bv_logo', n(req.body.logo, 16, 120)); D.setSetting('bv_life', n(req.body.life, 16, 120)); D.setSetting('bv_title', n(req.body.title, 28, 120)); D.setSetting('bv_text', n(req.body.text, 12, 28));
    req.flash('ok', 'Tamaños guardados.'); res.redirect('/admin/paginas'); } catch (e) { next(e); }
});
`);
  }
  const vCur = out.view || src.view;
  if (!vCur.includes('bvSizes')) {
    const i = vCur.indexOf('action="/admin/bienvenida"'), j = i < 0 ? -1 : vCur.indexOf('</form>', i);
    if (j < 0) { console.error('No encuentro la tarjeta de la bienvenida en views/admin/pages.ejs; no se cambió nada.'); process.exit(1); }
    const F = `
  <form method="post" action="/admin/bienvenida/tamanos" class="row" style="align-items:flex-end;gap:12px;flex-wrap:wrap;margin-top:14px"><input type="hidden" name="_csrf" value="<%= csrf %>">
    <label class="small muted">Logo Cloubly (alto en px)<br><input type="number" name="logo" min="16" max="120" value="<%= locals.bvSizes ? bvSizes.logo : '' %>" placeholder="30" style="width:96px"></label>
    <label class="small muted">Logo Life (alto en px)<br><input type="number" name="life" min="16" max="120" value="<%= locals.bvSizes ? bvSizes.life : '' %>" placeholder="30" style="width:96px"></label>
    <label class="small muted">Títulos (px, tamaño máximo)<br><input type="number" name="title" min="28" max="120" value="<%= locals.bvSizes ? bvSizes.title : '' %>" placeholder="60" style="width:96px"></label>
    <label class="small muted">Descripciones (px)<br><input type="number" name="text" min="12" max="28" value="<%= locals.bvSizes ? bvSizes.text : '' %>" placeholder="17" style="width:96px"></label>
    <button class="btn">Guardar tamaños</button></form>`;
    out.view = vCur.slice(0, j + 7) + F + vCur.slice(j + 7);
  }
}

// 4) Textos de la bienvenida (titulares, descripciones y botones) editables en el admin (solo la primera vez)
{
  const admCur = out.adm || src.adm, MK = '// BIENVENIDA-TAMANOS\n';
  if (!admCur.includes('BIENVENIDA-TEXTOS')) {
    if (!admCur.includes(MK)) { console.error('No encuentro los tamaños ya instalados en routes/admin.js; no se cambió nada.'); process.exit(1); }
    out.adm = admCur.replace(MK, MK + `// BIENVENIDA-TEXTOS
const BV_T = ['bv_cl_h', 'bv_cl_p', 'bv_cl_go', 'bv_li_h', 'bv_li_p', 'bv_li_go'];
r.use((req, res, next) => { const s = require('../lib/db').settings(); res.locals.bvTxt = {}; BV_T.forEach((k) => { res.locals.bvTxt[k] = s[k] || ''; }); next(); });
r.post('/bienvenida/textos', (req, res, next) => {
  try { const D = require('../lib/db'); BV_T.forEach((k) => D.setSetting(k, String(req.body[k] || '').replace(/[\\u0000-\\u0009\\u000b-\\u001f]/g, '').trim().slice(0, 160)));
    req.flash('ok', 'Textos de la bienvenida guardados.'); res.redirect('/admin/paginas'); } catch (e) { next(e); }
});
`);
  }
  const vCur = out.view || src.view;
  if (!vCur.includes('bvTxt')) {
    const i = vCur.indexOf('action="/admin/bienvenida/tamanos"'), j = i < 0 ? -1 : vCur.indexOf('</form>', i);
    if (j < 0) { console.error('No encuentro el formulario de tamaños en views/admin/pages.ejs; no se cambió nada.'); process.exit(1); }
    const T = (k, l, rows, ph) => `<label class="small muted" style="display:block;margin-bottom:8px">${l}<br><textarea name="${k}" rows="${rows}" maxlength="160" placeholder="${ph}" style="width:100%"><%= locals.bvTxt ? bvTxt.${k} : '' %></textarea></label>`;
    const F = `
  <form method="post" action="/admin/bienvenida/textos" style="margin-top:16px"><input type="hidden" name="_csrf" value="<%= csrf %>">
    <p class="small muted" style="margin:0 0 8px">Textos de la bienvenida. Vacío = el texto de siempre. En los titulares, una línea nueva es un salto de línea.</p>
    <div class="row" style="gap:16px;flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:260px"><b>Lado Cloubly</b>
      ${T('bv_cl_h', 'Titular', 2, 'Vende por internet')}${T('bv_cl_p', 'Descripción', 3, 'Tu tienda con enlace propio, pedidos y citas...')}${T('bv_cl_go', 'Botón', 1, 'Conocer Cloubly')}</div>
    <div style="flex:1;min-width:260px"><b>Lado Cloubly Life</b>
      ${T('bv_li_h', 'Titular', 2, 'Ordena tu día')}${T('bv_li_p', 'Descripción', 3, 'Tareas, dinero, hábitos y salud...')}${T('bv_li_go', 'Botón', 1, 'Conocer Life')}</div></div>
    <button class="btn">Guardar textos</button></form>`;
    out.view = vCur.slice(0, j + 7) + F + vCur.slice(j + 7);
  }
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const cur = fs.existsSync(f.lib) ? fs.readFileSync(f.lib, 'utf8') : null;
if (!Object.keys(out).length && cur === mine) { console.log('Ya estaba al día.'); process.exit(0); }
for (const k in out) { fs.copyFileSync(f[k], f[k] + '.bak-' + stamp); fs.writeFileSync(f[k], out[k]); }
fs.writeFileSync(f.lib, mine);
console.log('Parche aplicado. Respaldos: *.bak-' + stamp);
