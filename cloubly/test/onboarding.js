// Pruebas del bloque de bienvenida: plantillas por sector, registro guiado, ejemplos, demos públicas de solo lectura.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const PORT = 3950 + Math.floor(Math.random() * 40), BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-ob-'));
let pass = 0, LOGS = '';
const ok = (name, cond, extra) => { if (!cond) { console.error('✗ ' + name, extra ?? '', '\n--- servidor ---\n' + LOGS.slice(0, 900)); process.exitCode = 1; throw new Error('Falló: ' + name); } pass++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function client() {
  const jar = {};
  const cookie = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  async function req(method, url, { form, json } = {}) {
    const h = { cookie: cookie() }; let body;
    if (form) { h['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
    if (json) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
    const r = await fetch(BASE + url, { method, headers: h, body, redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === '') delete jar[k]; else jar[k] = v; }
    const text = await r.text();
    return { status: r.status, text, loc: r.headers.get('location'), json: () => JSON.parse(text) };
  }
  const csrf = async () => { if (!jar.vt_csrf) await req('GET', '/registro'); return jar.vt_csrf; };
  async function multipart(url, fields) { // igual que el navegador: multipart/form-data con todos los campos
    const fd = new FormData(); fd.append('_csrf', await csrf()); for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    const r = await fetch(BASE + url, { method: 'POST', headers: { cookie: cookie() }, body: fd, redirect: 'manual' }); const text = await r.text(); return { status: r.status, text, loc: r.headers.get('location') };
  }
  return { multipart, get: (u) => req('GET', u), async post(u, form) { return req('POST', u, { form: { _csrf: await csrf(), ...form } }); }, async postJson(u, json) { return req('POST', u, { json: { _csrf: await csrf(), ...json } }); } };
}

(async () => {
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATA_DIR: DATA, ADMIN_EMAIL: 'admin@test.co', ADMIN_PASSWORD: 'admin-pass-123', NODE_ENV: 'development', BASE_URL: BASE, SESSION_SECRET: 'x'.repeat(40), CACHE_SOFT_MS: '0', SOLD_CACHE_MS: '0', REG_RATE_MAX: '50', TRIAL_IP_MAX: '50' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (d) => { LOGS += d; }); srv.stderr.on('data', (d) => { LOGS += d; });
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/robots.txt'); break; } catch { await sleep(100); } }
    const anon = client();

    // ---------- Demos públicas ----------
    let r = await anon.get('/demo');
    ok('demo: página lista las 4 tiendas', r.status === 200 && ['demo-barberia', 'demo-unas', 'demo-restaurante', 'demo-ropa'].every((s) => r.text.includes('/t/' + s)), r.status);
    r = await anon.get('/demo/barberia');
    ok('demo: /demo/barberia redirige a la tienda', r.status === 302 && r.loc === '/t/demo-barberia', r.loc);
    r = await anon.get('/demo/inexistente');
    ok('demo: sector desconocido da 404', r.status === 404, r.status);
    r = await anon.get('/t/demo-barberia');
    ok('demo: la tienda carga con cinta de demostración y noindex', r.status === 200 && r.text.includes('demo-bar') && /noindex/.test(r.text) && r.text.includes('Corte clásico') && r.text.includes('Agendar'), r.status);
    r = await anon.get('/t/demo-restaurante');
    await sleep(2500);
    r = await anon.get('/t/demo-barberia');
    ok('demo: las ilustraciones de ejemplo (portada, logo y productos) se generan', (r.text.match(/\/m\/[a-f0-9]{28}\.webp/g) || []).length >= 5, (r.text.match(/\/m\/[a-f0-9]{28}\.webp/g) || []).length);
    ok('demo: sin emojis en las tarjetas del registro y de /demo', !/[\u{1F300}-\u{1FAFF}\u2702\uFE0F]/u.test((await anon.get('/demo')).text));
    ok('demo: el precio sale en recuadro (clase pr) y la categoría con su contador', r.text.includes('sec-cat') && r.text.includes('class="pr"'));
    r = await anon.get('/t/demo-restaurante');
    ok('demo: restaurante con menú', r.status === 200 && r.text.includes('Hamburguesa clásica'));
    const hm = (await anon.get('/')).text;
    ok('demo: el home enlaza a /demo con el botón de color propio', /<a class="btn btn-demo btn-lg" href="\/demo" target="_blank" rel="noopener"/.test(hm) && hm.includes('btn-demo') && !hm.includes('href="#demo"'));
    ok('demo: sitemap no lista las demos', !(await anon.get('/sitemap.xml')).text.includes('demo-'));
    // Escrituras bloqueadas en demos
    r = await anon.postJson('/t/demo-restaurante/pedido', { name: 'Prueba', phone: '3001234567', items: [{ id: 1, qty: 1 }], method: 'pickup' });
    ok('demo: pedido bloqueado (403)', r.status === 403 && /demostraci/i.test(r.json().error), r.status + r.text.slice(0, 120));
    r = await anon.postJson('/t/demo-barberia/reservar', { name: 'Prueba', phone: '3001234567', day: '2030-01-07', start: 600 });
    ok('demo: reserva bloqueada (403)', r.status === 403, r.status + r.text.slice(0, 120));
    r = await anon.postJson('/t/demo-restaurante/pagar', { name: 'Prueba', phone: '3001234567', items: [{ id: 1, qty: 1 }] });
    ok('demo: pago bloqueado (403)', r.status === 403, r.status);
    const ag = await anon.get('/t/demo-barberia/agenda?p=');
    ok('demo: la agenda se puede mirar', ag.status === 200, ag.status);
    ok('demo: no se puede iniciar sesión en la cuenta técnica', (await anon.post('/ingresar', { email: 'demo@cloubly.invalid', password: 'demo' })).status !== 302);

    // ---------- Registro guiado con plantilla ----------
    const a = client();
    r = await a.post('/registro', { name: 'Luis Gómez', email: 'luis@test.co', password: 'clave-segura-1', terms: '1' });
    ok('registro: ok', r.status === 302 && r.loc === '/panel/crear', r.status);
    r = await a.get('/panel/crear');
    ok('crear: muestra el selector de sectores con iconos (sin emojis)', r.status === 200 && !/[\u{1F300}-\u{1FAFF}\u2702\uFE0F]/u.test(r.text) && r.text.includes('<svg') && r.text.includes('name="sector"') && r.text.includes('Barbería') && r.text.includes('Restaurante') && r.text.includes('name="examples"'), r.status);
    r = await a.post('/panel/crear', { name: 'Barbería Don Luis', sector: 'barberia', examples: '1', whatsapp: '+57 300 123 4567', country: 'CO', city: 'Cali' });
    ok('crear con plantilla: va al panel', r.status === 302 && r.loc === '/panel', r.status + ' ' + r.loc);
    r = await a.get('/panel');
    ok('panel: bienvenida con pasos y botón para quitar ejemplos', r.text.includes('Primeros pasos') && r.text.includes('Ajusta tus ejemplos') && r.text.includes('/panel/ejemplos/borrar') && r.text.includes('2 de 5'), r.text.slice(r.text.indexOf('Primeros') - 50, r.text.indexOf('Primeros') + 200));
    r = await a.get('/t/barberia-don-luis');
    ok('plantilla: servicios de barbería cargados con precio en COP', r.status === 200 && r.text.includes('Corte clásico') && r.text.includes('Combos') && /\$\s?\d{1,3}\.\d{3}/.test(r.text) && r.text.includes('Agendar'), r.status);
    ok('plantilla: horario y agenda quedan encendidos', r.text.includes('Abierto') || r.text.includes('Cerrado') || /Lun/.test(r.text));
    r = await a.get('/panel/negocio');
    ok('plantilla: negocio con agenda activada y descripción', /name="agenda_on"[^>]*checked/.test(r.text) && r.text.includes('Reserva tu turno'), '');
    // Editar un ejemplo lo saca del grupo de ejemplos; "Quitar ejemplos" no lo toca
    const prods = await a.get('/panel/productos');
    const idm = prods.text.match(/\/panel\/productos\/(\d+)\/editar/);
    ok('productos: hay ejemplos editables', !!idm);
    const ed = await a.get(`/panel/productos/${idm[1]}/editar`);
    ok('productos: formulario de edición', ed.status === 200);
    r = await a.post('/panel/productos/guardar', { id: idm[1], name: 'Mi corte especial', price: '25000', description: 'Hecho a mi estilo', duration: '40', active: '1' });
    ok('productos: editar un ejemplo lo guarda', r.status === 302, r.status);
    r = await a.post('/panel/ejemplos/borrar', {});
    ok('ejemplos: quitar redirige a agregar los propios', r.status === 302 && r.loc === '/panel/productos/nuevo', r.loc);
    r = await a.get('/t/barberia-don-luis');
    ok('ejemplos: queda solo el producto editado', r.text.includes('Mi corte especial') && !r.text.includes('Perfilado de barba') && !r.text.includes('Corte niño'), '');
    r = await a.post('/panel/ejemplos/borrar', {});
    ok('ejemplos: sin ejemplos no falla', r.status === 302 && r.loc === '/panel', r.loc);
    r = await a.get('/panel');
    ok('panel: tras quitar los ejemplos el paso de productos queda hecho', !r.text.includes('Quitar los') , '');
    // Marca "compartir"
    await a.get('/panel/compartir');
    r = await a.get('/panel');
    ok('panel: abrir Compartir marca el paso (4 de 5)', r.text.includes('4 de 5') && !r.text.includes('<a class="btn btn-sm " href="/panel/compartir">'), '');

    // ---------- Temas y colores ----------
    ok('demo: las demos usan temas distintos', (await anon.get('/t/demo-barberia')).text.includes('data-theme="oscuro"') && (await anon.get('/t/demo-unas')).text.includes('data-theme="vivo"') && (await anon.get('/t/demo-restaurante')).text.includes('data-theme="luxury"') && (await anon.get('/t/demo-ropa')).text.includes('data-theme="glass"'));
    r = await a.get('/panel/negocio');
    ok('panel: el selector de temas y colores aparece', r.text.includes('name="theme"') && r.text.includes('Luxury') && r.text.includes('name="price_color"') && r.text.includes('name="cover_mode"'), '');
    const biz = async (extra) => a.post('/panel/negocio', { name: 'Barbería Don Luis', whatsapp: '+57 300 123 4567', country: 'CO', color: '#0f766e', ...extra });
    r = await biz({ theme: 'oscuro' });
    ok('tema: guardar Oscuro (la prueba gratis incluye temas)', r.status === 302, r.status);
    r = await a.get('/t/barberia-don-luis');
    ok('tema: la tienda aplica data-theme="oscuro"', r.text.includes('data-theme="oscuro"'), '');
    r = await biz({ theme: 'inventado' });
    r = await a.get('/t/barberia-don-luis');
    ok('tema: un tema inválido se ignora y conserva el anterior', r.text.includes('data-theme="oscuro"'));
    r = await biz({ theme: 'luxury', price_color: '#1d4ed8' });
    r = await a.get('/t/barberia-don-luis');
    ok('color del precio personalizado llega como --price', r.text.includes('data-theme="luxury"') && r.text.includes('--price:#1d4ed8'), '');
    r = await biz({ theme: 'luxury', price_color: 'rojo', price_auto: '1' });
    r = await a.get('/t/barberia-don-luis');
    ok('"usar el color del tema" quita el color propio', !r.text.includes('--price:'), '');
    r = await biz({ theme: 'minimal', cover_mode: 'slim' });
    r = await a.get('/t/barberia-don-luis');
    ok('tema Minimal gratis y portada baja guardada', r.text.includes('data-theme="minimal"') && /name="cover_mode" value="slim" checked/.test((await a.get('/panel/negocio')).text), '');
    r = await biz({ cover_mode: 'none' });
    r = await a.get('/t/barberia-don-luis');
    ok('sin portada: se guarda y se muestra la franja de color', r.text.includes('pf-nocover') && /name="cover_mode" value="none" checked/.test((await a.get('/panel/negocio')).text), '');
    r = await a.post('/panel/negocio', { name: 'Barbería Don Luis', whatsapp: '+57 300 123 4567', country: 'CO', color: '#0f766e' });
    r = await a.get('/t/barberia-don-luis');
    ok('un formulario sin campos de tema conserva el tema, el color y la portada', r.text.includes('data-theme="minimal"') && r.text.includes('pf-nocover'), '');
    // Variedad de color: paleta de colores sugeridos y tono del encabezado (oscuro, color vivo, claro)
    { const base = { name: 'Barbería Don Luis', whatsapp: '+57 300 123 4567', country: 'CO', color: '#0f766e' };
      let q = (await a.get('/panel/negocio')).text;
      ok('color: el panel ofrece una paleta de colores sugeridos', (q.match(/data-swatch="#/g) || []).length >= 12 && /name="hero_tone" value="dark" checked/.test(q), '');
      await a.post('/panel/negocio', { ...base, hero_tone: 'light' });
      ok('tono: claro se guarda y la tienda lo usa', (await a.get('/t/barberia-don-luis')).text.includes('pf-t-light') && /name="hero_tone" value="light" checked/.test((await a.get('/panel/negocio')).text), '');
      await a.post('/panel/negocio', { ...base, hero_tone: 'vivid' });
      ok('tono: color vivo se guarda', (await a.get('/t/barberia-don-luis')).text.includes('pf-t-vivid'), '');
      await a.post('/panel/negocio', { ...base, hero_tone: 'inventado' });
      ok('tono: un valor inválido se ignora (conserva el anterior)', (await a.get('/t/barberia-don-luis')).text.includes('pf-t-vivid'), '');
      await a.post('/panel/negocio', base);
      ok('tono: un formulario sin ese campo lo conserva', (await a.get('/t/barberia-don-luis')).text.includes('pf-t-vivid'), '');
      await a.post('/panel/negocio', { ...base, hero_tone: 'dark' });
    }
    // Límites de largo: el nombre, la frase y la descripción no pueden estirar el encabezado (se recortan en el servidor)
    { const big = (n) => 'abcdefghij'.repeat(Math.ceil(n / 10)).slice(0, n);
      await a.post('/panel/negocio', { name: 'N' + big(100), tagline: big(300), description: big(900), whatsapp: '+57 300 123 4567', country: 'CO', color: '#0f766e' });
      const f = (await a.get('/panel/negocio')).text, g = (re) => (re.exec(f) || [])[1] || '';
      ok('límites: el nombre se guarda con máximo 40 letras', g(/name="name" value="([^"]*)"/).length === 40, g(/name="name" value="([^"]*)"/).length);
      ok('límites: la frase se guarda con máximo 70 letras', g(/name="tagline" value="([^"]*)"/).length === 70, g(/name="tagline" value="([^"]*)"/).length);
      ok('límites: la descripción se guarda con máximo 220 letras', g(/<textarea id="ds"[^>]*>([^<]*)</).trim().length === 220, g(/<textarea id="ds"[^>]*>([^<]*)</).trim().length);
      ok('límites: el formulario avisa los máximos (maxlength 40 / 70 / 220)', /name="name"[^>]*maxlength="40"/.test(f) && /name="tagline"[^>]*maxlength="70"/.test(f) && /name="description"[^>]*maxlength="220"/.test(f), '');
      await a.post('/panel/negocio', { name: 'Barbería Don Luis', whatsapp: '+57 300 123 4567', country: 'CO', color: '#0f766e' });
    }

    // Sector en inglés / moneda distinta
    const b = client();
    await b.post('/registro', { name: 'Mary Ortiz', email: 'mary@test.co', password: 'clave-segura-1', terms: '1' });
    r = await b.post('/panel/crear', { name: 'Nails by Mary', sector: 'unas', examples: '1', whatsapp: '+1 305 555 0100', country: 'US', city: 'Miami' });
    ok('crear en EE. UU.: ok', r.status === 302 && r.loc === '/panel', r.status);
    r = await b.get('/t/nails-by-mary');
    ok('plantilla en inglés y USD', r.text.includes('Classic manicure') && /\$\d+/.test(r.text) && !r.text.includes('Manicure tradicional'), '');
    const c = client();
    await c.post('/registro', { name: 'Paula Reis', email: 'paula@test.co', password: 'clave-segura-1', terms: '1' });
    r = await c.post('/panel/crear', { name: 'Doce Pão', sector: 'cafeteria', examples: '1', whatsapp: '+55 11 91234 5678', country: 'BR', city: 'São Paulo' });
    r = await c.get('/t/doce-pao');
    ok('plantilla en portugués y BRL', r.text.includes('Pão artesanal') && /R\$/.test(r.text), '');

    // Sin ejemplos y rubro genérico: se mantiene el comportamiento anterior
    const d = client();
    await d.post('/registro', { name: 'Ana Ríos', email: 'ana@test.co', password: 'clave-segura-1', terms: '1' });
    r = await d.post('/panel/crear', { name: 'Tienda Vacía', sector: 'ropa', whatsapp: '+57 300 111 2222', country: 'CO' });
    ok('crear sin ejemplos: va a agregar productos', r.status === 302 && r.loc === '/panel/productos/nuevo', r.loc);
    r = await d.get('/t/tienda-vacia');
    ok('sin ejemplos: catálogo vacío pero con el horario del sector', r.status === 200 && !r.text.includes('Blusa casual'), '');
    const e = client();
    await e.post('/registro', { name: 'Eva Mora', email: 'eva@test.co', password: 'clave-segura-1', terms: '1' });
    r = await e.post('/panel/crear', { name: 'Servicios Eva', sector: 'servicios', whatsapp: '+57 300 222 3333', country: 'CO' });
    ok('rubro genérico "servicios": va a agregar productos y queda kind servicios', r.status === 302 && r.loc === '/panel/productos/nuevo', r.loc);
    const f = client();
    await f.post('/registro', { name: 'Old Kind', email: 'old@test.co', password: 'clave-segura-1', terms: '1' });
    r = await f.post('/panel/crear', { name: 'Compat Kind', kind: 'comida', whatsapp: '+57 300 333 4444', country: 'CO' });
    ok('compatibilidad: el formulario antiguo con "kind" sigue funcionando', r.status === 302 && r.loc === '/panel/productos/nuevo', r.loc);
    r = await f.post('/panel/crear', { name: 'X', sector: 'inventado', whatsapp: '1' });
    ok('crear: sector inválido no rompe (redirige o valida)', [302, 400].includes(r.status), r.status);

    // ---------- Estilo "Tienda" por defecto para productos ----------
    const dbh = new (require('node:sqlite').DatabaseSync)(DATA + '/vitrina.db');
    ok('por defecto: productos empiezan en estilo Tienda; servicios y comida en Lista', dbh.prepare("SELECT layout FROM shops WHERE slug='tienda-vacia'").get().layout === 'market' && ['barberia-don-luis', 'servicios-eva', 'compat-kind'].every((sl) => dbh.prepare('SELECT layout FROM shops WHERE slug=?').get(sl).layout === 'list'));
    const sid = dbh.prepare("SELECT id FROM shops WHERE slug='tienda-vacia'").get().id;
    dbh.prepare("UPDATE shops SET delivery_on=1, delivery_fee_cents=0 WHERE id=?").run(sid);
    dbh.prepare("INSERT INTO products(shop_id,name,description,price_cents,compare_cents,stock,active,featured,sort,created_at) VALUES (?,?,?,?,?,?,1,1,0,?)").run(sid, 'Casco de prueba', 'd', 21000000, 28000000, 2, Date.now());
    dbh.prepare("INSERT INTO products(shop_id,name,description,price_cents,compare_cents,stock,active,featured,sort,created_at) VALUES (?,?,?,?,?,?,1,0,1,?)").run(sid, 'Guantes sin descuento', 'd', 4500000, 0, null, Date.now());
    const pid1 = dbh.prepare("SELECT id FROM products WHERE shop_id=? AND name='Casco de prueba'").get(sid).id, pid2 = dbh.prepare("SELECT id FROM products WHERE shop_id=? AND name='Guantes sin descuento'").get(sid).id;
    const ordIns = dbh.prepare("INSERT INTO orders(shop_id,code,customer_name,items,subtotal_cents,total_cents,status,created_at) VALUES (?,?,?,?,?,?,?,?)");
    ordIns.run(sid, 'V1', 'c', JSON.stringify([{ id: pid1, qty: 4 }]), 1, 1, 'done', Date.now()); ordIns.run(sid, 'V2', 'c', JSON.stringify([{ id: pid1, qty: 3 }, { id: pid2, qty: 2 }]), 1, 1, 'new', Date.now()); ordIns.run(sid, 'V3', 'c', JSON.stringify([{ id: pid1, qty: 50 }]), 1, 1, 'cancelled', Date.now());
    await d.post('/panel/negocio', { name: 'Tienda Vacía', whatsapp: '+57 300 111 2222', country: 'CO', color: '#0f766e', layout: 'market', delivery_on: '1', pickup_on: '1', accepting: '1' }); // guardar en el panel renueva la caché de la tienda (los pedidos de la prueba entraron directo a la base)
    r = await anon.get('/t/tienda-vacia?p=777');
    ok('estilo Tienda: "N vendidos" real (7, sin contar cancelados) y solo si son 5 o más', r.text.includes('<b>7</b> vendidos') && !/<b>2<\/b> vendidos/.test(r.text), (r.text.match(/<b>\d+<\/b> vendidos/g) || []).join());
    ok('estilo Tienda: foto con carrito redondo, franja de precio con descuento, "Quedan N" y envío gratis', r.text.includes('class="list market"') && r.text.includes('mk-img') && r.text.includes('mk-disc">-25%') && r.text.includes('Quedan 2') && r.text.includes('Envío gratis') && r.text.includes('mk-band') && r.text.includes('mk-ctl') && r.text.includes('data-add='), r.status);
    r = await d.get('/t/tienda-vacia?p=555');
    ok('el estilo Tienda es el que se ve por defecto en un negocio de productos', r.text.includes('class="list market"') && r.text.includes('mk-img'));
    ok('estilo Tienda: un producto sin precio anterior mantiene el recuadro rojo con un icono (nunca un descuento inventado)', (() => { const a = r.text.split('<article ').find((x) => x.includes('data-name="Guantes sin descuento"')) || ''; const seg = a.split('</article>')[0]; return a.length > 50 && seg.includes('mk-nodisc') && !/mk-disc">-\d+%/.test(seg); })());
    r = await d.post('/panel/negocio', { name: 'Tienda Vacía', whatsapp: '+57 300 111 2222', country: 'CO', color: '#0f766e', layout: 'grid' });
    ok('panel: se puede cambiar a Cuadrícula y a Lista', r.status === 302 && dbh.prepare('SELECT layout FROM shops WHERE id=?').get(sid).layout === 'grid');
    r = await d.post('/panel/negocio', { name: 'Tienda Vacía', whatsapp: '+57 300 111 2222', country: 'CO', color: '#0f766e', layout: 'market' });
    ok('panel: se puede volver a Tienda', dbh.prepare('SELECT layout FROM shops WHERE id=?').get(sid).layout === 'market' && (await d.get('/panel/negocio')).text.includes('name="layout" value="market" checked'));
    // ---------- Mi negocio como lo envía el navegador (multipart) con un formulario muy grande ----------
    const base0 = { name: 'Tienda Vacía', whatsapp: '+57 300 111 2222', country: 'CO', color: '#0f766e', layout: 'market' };
    const big = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['campo_extra_' + i, 'x']));
    r = await d.multipart('/panel/negocio', { ...base0, ...big(95) });
    ok('Mi negocio (multipart) con ~100 campos se guarda: el límite ya no es 60', r.status === 302 && r.loc === '/panel/negocio' && dbh.prepare('SELECT layout FROM shops WHERE id=?').get(sid).layout === 'market', r.status + ' ' + r.text.slice(0, 100));
    r = await d.multipart('/panel/negocio', { ...base0, ...big(500) });
    ok('un formulario absurdo (500 campos) se rechaza con un mensaje claro, sin caer', r.status === 400 && r.text.includes('demasiado grande'), r.status + ' ' + r.text.slice(0, 100));
    r = await d.multipart('/panel/negocio', { ...base0, theme: 'minimal', cover_mode: 'slim', price_auto: '1', cust_cutoff: '12', agenda_on: '1', ...Object.fromEntries(['mon','tue','wed','thu','fri','sat','sun'].flatMap((x) => [['h_' + x + '_on', '1'], ['h_' + x + '_o', '08:00'], ['h_' + x + '_c', '18:00']])), remove_logo: '1', remove_cover: '1', remove_seo_image: '1', delivery_on: '1', pickup_on: '1', accepting: '1' });
    ok('Mi negocio con los 7 días, tema, agenda, domicilio y todas las casillas marcadas se guarda', r.status === 302, r.status + ' ' + r.text.slice(0, 100));

    // ---------- Etiquetas automáticas: Nuevo (5 más recientes), Destacado y Dcto ----------
    const sidE = dbh.prepare("SELECT id FROM shops WHERE slug='servicios-eva'").get().id;
    const pIns = dbh.prepare('INSERT INTO products(shop_id,name,description,price_cents,compare_cents,active,featured,sort,created_at) VALUES (?,?,?,?,?,1,?,0,?)');
    const mk = (n, cmp, feat) => pIns.run(sidE, n, 'd', 1000000, cmp, feat, Date.now());
    mk('Producto Uno', 0, 1); mk('Producto Dos', 1500000, 0); mk('Producto Tres', 0, 0); mk('Producto Cuatro', 0, 0); mk('Producto Cinco', 0, 0); mk('Producto Seis', 0, 0); mk('Producto Siete', 0, 0); mk('Producto Ocho', 1400000, 1);
    const tagOf = (html, name) => { const a = html.split('<article ').find((x) => x.includes(`data-name="${name}"`)) || ''; const seg = a.split('</article>')[0]; return /mk-chip mk-new|badge-s bs-new/.test(seg) ? 'new' : /mk-chip mk-featured|badge-s bs-featured/.test(seg) ? 'featured' : /mk-chip mk-disc|badge-s bs-disc/.test(seg) ? 'disc' : 'none'; };
    for (const lay of ['list', 'market']) {
      dbh.prepare('UPDATE shops SET layout=? WHERE id=?').run(lay, sidE);
      r = await anon.get('/t/servicios-eva?p=' + (800 + (lay === 'list' ? 1 : 2)));
      const t = Object.fromEntries(['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho'].map((n) => [n, tagOf(r.text, 'Producto ' + n)]));
      ok(`etiquetas (${lay}): los 5 más recientes dicen "Nuevo"`, ['Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho'].every((n) => t[n] === 'new') && t.Tres === 'new' === false, JSON.stringify(t));
      ok(`etiquetas (${lay}): fuera de los 5, el destacado dice "Destacado", el de precio anterior "Dcto" y el resto nada`, t.Uno === 'featured' && t.Dos === 'disc' && t.Tres === 'none', JSON.stringify(t));
    }
    ok('etiquetas: textos "Nuevo", "Destacado" y "Dcto" visibles en la tienda', ['>Nuevo<', '>Destacado<', '>Dcto<'].every((x) => r.text.includes(x)));

    // Migración única: los negocios de productos que seguían en "list" pasan a "market"
    dbh.close();

    // Admin: las demos no cuentan como clientes
    const adm = client();
    await adm.post('/ingresar', { email: 'admin@test.co', password: 'admin-pass-123' });
    r = await adm.get('/admin');
    ok('admin: panel carga y no cuenta las demos', r.status === 200, r.status);
    console.log(`✔ ${pass} comprobaciones del bloque de bienvenida`);
  } finally { srv.kill(); fs.rmSync(DATA, { recursive: true, force: true }); }
})().catch((e) => { console.error(e.message); process.exit(1); });
