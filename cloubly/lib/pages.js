// Páginas editables (inicio, términos, privacidad y las que crees) guardadas como una lista de secciones.
const { db, one, all, run, now } = require('./db');
const B = require('./blocks');

db.exec('CREATE TABLE IF NOT EXISTS pages (slug TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT \'\', descr TEXT NOT NULL DEFAULT \'\', blocks TEXT NOT NULL DEFAULT \'[]\', published INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL)');
const RESERVED = new Set(['admin', 'panel', 'api', 'static', 'media', 'm', 't', 'p', 'ingresar', 'registro', 'salir', 'recuperar', 'restablecer', 'planes', 'demo', 'webhooks', 'robots.txt', 'sitemap.xml', 'favicon.ico']);
for (const slug of Object.keys(B.DEFAULT_PAGES)) {
  if (!one('SELECT 1 x FROM pages WHERE slug=?', slug)) { const d = B.DEFAULT_PAGES[slug](); run('INSERT INTO pages(slug,title,descr,blocks,updated_at) VALUES (?,?,?,?,?)', slug, d.title, d.descr, JSON.stringify(d.blocks), now()); }
}
// Migración única: agrega las secciones de Agenda y Reseñas a la página de inicio ya existente (antes de las preguntas frecuentes).
try {
if (!one("SELECT 1 x FROM settings WHERE key='home_v3'")) {
  const row = one("SELECT blocks FROM pages WHERE slug='home'");
  if (row) {
    let bl = []; try { bl = JSON.parse(row.blocks); } catch { bl = []; }
    if (Array.isArray(bl) && !bl.some((b) => b && (b.visual === 'agenda' || b.visual === 'resenas'))) {
      const add = B.DEFAULT_PAGES.home().blocks.filter((b) => b.visual === 'agenda' || b.visual === 'resenas');
      const at = bl.findIndex((b) => b && (b.type === 'faq' || b.type === 'cta'));
      bl.splice(at < 0 ? bl.length : at, 0, ...add);
      run("UPDATE pages SET blocks=? WHERE slug='home'", JSON.stringify(bl));
    }
  }
  run("INSERT INTO settings(key,value) VALUES ('home_v3','1')");
}
} catch (e) { console.error('[Vitrina] Migración home_v3 falló (el sitio sigue funcionando):', e.message); }
// Migración única: agrega la sección de Seguimiento de pedidos (justo antes de Agenda, o antes de las preguntas frecuentes).
try {
if (!one("SELECT 1 x FROM settings WHERE key='home_v4'")) {
  const row = one("SELECT blocks FROM pages WHERE slug='home'");
  if (row) {
    let bl = []; try { bl = JSON.parse(row.blocks); } catch { bl = []; }
    if (Array.isArray(bl) && !bl.some((b) => b && b.visual === 'seguimiento')) {
      const add = B.DEFAULT_PAGES.home().blocks.filter((b) => b.visual === 'seguimiento');
      let at = bl.findIndex((b) => b && b.visual === 'agenda');
      if (at < 0) at = bl.findIndex((b) => b && (b.type === 'faq' || b.type === 'cta'));
      bl.splice(at < 0 ? bl.length : at, 0, ...add);
      run("UPDATE pages SET blocks=? WHERE slug='home'", JSON.stringify(bl));
    }
  }
  run("INSERT INTO settings(key,value) VALUES ('home_v4','1')");
}
} catch (e) { console.error('[Vitrina] Migración home_v4 falló (el sitio sigue funcionando):', e.message); }
// Migración única: agrega la sección "Pruébalo ahora" (enlace a las tiendas de demostración) a la página de inicio ya existente, antes de las preguntas frecuentes.
try {
if (!one("SELECT 1 x FROM settings WHERE key='home_v5'")) {
  const row = one("SELECT blocks FROM pages WHERE slug='home'");
  if (row) {
    let bl = []; try { bl = JSON.parse(row.blocks); } catch { bl = []; }
    if (Array.isArray(bl) && !bl.some((b) => b && b.anchor === 'demo')) {
      const add = B.DEFAULT_PAGES.home().blocks.filter((b) => b.anchor === 'demo');
      const at = bl.findIndex((b) => b && (b.type === 'faq' || b.type === 'cta'));
      bl.splice(at < 0 ? bl.length : at, 0, ...add);
      run("UPDATE pages SET blocks=? WHERE slug='home'", JSON.stringify(bl));
    }
  }
  run("INSERT INTO settings(key,value) VALUES ('home_v5','1')");
}
} catch (e) { console.error('[Vitrina] Migración home_v5 falló (el sitio sigue funcionando):', e.message); }
// Migración única: los botones del inicio que apuntaban a "#demo" (ancla que no existía) pasan a abrir la página /demo, con el estilo propio del botón de pruebas.
try {
if (!one("SELECT 1 x FROM settings WHERE key='home_v6'")) {
  const row = one("SELECT blocks FROM pages WHERE slug='home'");
  if (row) {
    let bl = []; try { bl = JSON.parse(row.blocks); } catch { bl = []; }
    let ch = false;
    if (Array.isArray(bl)) for (const b of bl) if (b && typeof b.buttons === 'string' && /\|\s*#demo\s*(\||$)/m.test(b.buttons)) {
      b.buttons = b.buttons.split('\n').map((l) => { const c = l.split('|').map((x) => x.trim()); return c[1] === '#demo' ? `${c[0]} | /demo | demo` : l; }).join('\n'); ch = true;
    }
    if (ch) run("UPDATE pages SET blocks=? WHERE slug='home'", JSON.stringify(bl));
  }
  run("INSERT INTO settings(key,value) VALUES ('home_v6','1')");
}
} catch (e) { console.error('[Vitrina] Migración home_v6 falló (el sitio sigue funcionando):', e.message); }
function parse(row) { if (!row) return null; let blocks = []; try { blocks = JSON.parse(row.blocks); } catch { /* vacío */ } return { ...row, blocks: Array.isArray(blocks) ? blocks : [] }; }
const get = (slug) => parse(one('SELECT * FROM pages WHERE slug=?', slug));
const list = () => all('SELECT slug, title, published, updated_at FROM pages ORDER BY slug=\'home\' DESC, slug');
const save = (slug, { title, descr, blocks, published }) => run('UPDATE pages SET title=?, descr=?, blocks=?, published=?, updated_at=? WHERE slug=?', title, descr, JSON.stringify(blocks), published ? 1 : 0, now(), slug);
const create = (slug, title) => run('INSERT INTO pages(slug,title,blocks,updated_at) VALUES (?,?,?,?)', slug, title, JSON.stringify([{ type: 'text', title, body: 'Escribe aquí el contenido de la página.', narrow: '1', bg: 'white' }]), now());
const remove = (slug) => run('DELETE FROM pages WHERE slug=?', slug);
const reset = (slug) => { const d = B.DEFAULT_PAGES[slug]; if (d) { const x = d(); run('UPDATE pages SET title=?, descr=?, blocks=?, published=1, updated_at=? WHERE slug=?', x.title, x.descr, JSON.stringify(x.blocks), now(), slug); } };
module.exports = { get, list, save, create, remove, reset, RESERVED, BUILTIN: new Set(Object.keys(B.DEFAULT_PAGES)) };
function dualBlock() { return { type: 'dual', mid: '¿Qué quieres hacer hoy?',
        lkicker: 'Para tu negocio', ltitle: 'Vende por internet', ltext: 'Tu tienda con enlace propio, pedidos y citas. Lista en minutos.', lbtn: 'Crear mi tienda | /registro', lchip: 'Pedidos directo a tu WhatsApp',
        rkicker: 'Para tu vida', rtitle: 'Ordena tu día', rtext: 'Tareas, dinero, hábitos y salud en un panel que te dice qué hacer hoy.', rbtn: 'Organizar mi vida | https://life.cloubly.com', rchip: 'Siguiente paso: paga la luz',
        ritems: '08:00 | Caminar 30 minutos | #10b981\n10:00 | Cita médica | #ef4444\n14:00 | Entregar informe | #246bfd\nMañana | Pagar recibo de luz | #f59e0b' }; }
// Migración única: pone la "Portada doble" (Vitrina | Life) al inicio de la página principal y el enlace "Cloubly Life" en el menú. Si luego se borra desde el admin, no vuelve.
try {
if (!one("SELECT 1 x FROM settings WHERE key='home_v7'")) {
  const row = one("SELECT blocks FROM pages WHERE slug='home'");
  if (row) {
    let bl = []; try { bl = JSON.parse(row.blocks); } catch { bl = []; }
    if (Array.isArray(bl) && !bl.some((b) => b && b.type === 'dual')) {
      bl.unshift(dualBlock());
      run("UPDATE pages SET blocks=? WHERE slug='home'", JSON.stringify(bl));
    }
  }
  const { settings: getSettings, setSetting } = require('./db');
  const nav = String(getSettings().nav || '');
  if (!/life\.cloubly\.com/.test(nav)) setSetting('nav', (nav ? nav + '\n' : '') + 'Cloubly Life | https://life.cloubly.com');
  run("INSERT INTO settings(key,value) VALUES ('home_v7','1')");
}
} catch (e) { console.error('[Vitrina] Migración home_v7 falló (el sitio sigue funcionando):', e.message); }

// Migración única: Cloubly vuelve a su inicio original (sin portada doble ni enlace extra en el menú) y la elección Vitrina | Life queda en una página aparte: /p/elegir.
try {
if (!one("SELECT 1 x FROM settings WHERE key='home_v8'")) {
  const row = one("SELECT blocks FROM pages WHERE slug='home'");
  if (row) {
    let bl = []; try { bl = JSON.parse(row.blocks); } catch { bl = []; }
    if (Array.isArray(bl) && bl.some((b) => b && b.type === 'dual')) run("UPDATE pages SET blocks=? WHERE slug='home'", JSON.stringify(bl.filter((b) => !(b && b.type === 'dual'))));
  }
  const { settings: getSettings, setSetting } = require('./db');
  const nav = String(getSettings().nav || '');
  if (/life\.cloubly\.com/.test(nav)) setSetting('nav', nav.split('\n').filter((l) => !/life\.cloubly\.com/.test(l)).join('\n'));
  if (!one("SELECT 1 x FROM pages WHERE slug='elegir'")) run('INSERT INTO pages(slug,title,descr,blocks,updated_at) VALUES (?,?,?,?,?)', 'elegir', 'Elige: tu tienda o tu vida', 'Crea tu tienda en línea o organiza tu vida.', JSON.stringify([dualBlock()]), now());
  run("INSERT INTO settings(key,value) VALUES ('home_v8','1')");
}
} catch (e) { console.error('[Vitrina] Migración home_v8 falló (el sitio sigue funcionando):', e.message); }
// Interruptor del admin: activa o desactiva la portada doble en la página de inicio (la quita o la pone arriba de todo).
const homeBlocks = () => { const row = one("SELECT blocks FROM pages WHERE slug='home'"); let bl = []; try { bl = JSON.parse(row && row.blocks); } catch { bl = []; } return Array.isArray(bl) ? bl : []; };
module.exports.dualOn = () => homeBlocks().some((b) => b && b.type === 'dual');
module.exports.toggleDual = () => {
  let bl = homeBlocks();
  const on = bl.some((b) => b && b.type === 'dual');
  bl = on ? bl.filter((b) => !(b && b.type === 'dual')) : [dualBlock(), ...bl];
  run("UPDATE pages SET blocks=?, updated_at=? WHERE slug='home'", JSON.stringify(bl), now());
  return !on;
};
