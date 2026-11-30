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
