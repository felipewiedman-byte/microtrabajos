// Tiendas de demostración públicas ("Pruébalo ahora"): negocios reales de la base con la plantilla de cada sector, de solo lectura.
// No se pueden hacer pedidos ni reservas en ellas (las rutas públicas lo bloquean con is_demo=1). Se crean una sola vez al arrancar.
const crypto = require('crypto');
const { one, run, now } = require('./db');
const Tpl = require('./templates');
const Art = require('./demo-art');

// Icono de cada ejemplo (mismo orden que los de la plantilla) para su ilustración.
const ICONS = { barberia: ['scissors', 'scissors', 'smile', 'scissors', 'star'], unas: ['hand', 'brush', 'sparkles', 'leaf', 'brush'], restaurante: ['utensils', 'utensils', 'utensils', 'wheat', 'coffee', 'cake'], ropa: ['shirt', 'shirt', 'shirt', 'shirt', 'tag'] };

// "slugs": enlaces que ya pueden existir de demos anteriores; si alguno existe se adopta (no se crea otro) y se marca de solo lectura.
const DEMOS = [
  { tone: 'dark', theme: 'oscuro', sector: 'barberia', name: 'Barbería El Corte', city: 'Bogotá', hook: 'Reserva de turnos con hora', slugs: ['demo-barberia'] },
  { tone: 'light', theme: 'vivo', sector: 'unas', name: 'Nails Studio', city: 'Medellín', hook: 'Agenda de citas y diseños', slugs: ['demo-unas'] },
  { tone: 'vivid', theme: 'luxury', sector: 'restaurante', name: 'Sabor Casero', city: 'Cali', hook: 'Menú y pedidos a WhatsApp', slugs: ['demo-restaurante'] },
  { tone: 'dark', theme: 'glass', sector: 'ropa', name: 'Moda Urbana', city: 'Bogotá', hook: 'Catálogo con tallas y colores', slugs: ['demo-moda', 'demo-ropa'] },
];
const ALT = (d) => 'cloubly-demo-' + d.sector; // enlace libre si el de la demo lo ocupa una tienda real
const isDemo = (x) => !!one('SELECT 1 x FROM shops WHERE slug=? AND is_demo=1', x);
const slugOf = (d) => [...d.slugs, ALT(d)].find(isDemo) || d.slugs[0];

function ensure() {
  memo = null;
  if (process.env.DEMOS === 'off') return; // las pruebas automáticas de las demás funciones arrancan sin demos
  let u = one("SELECT id FROM users WHERE email='demo@cloubly.invalid'");
  if (!u) {
    // Sin contraseña utilizable (hash aleatorio): nadie puede entrar a esta cuenta. Plan "basic" sin vencimiento para que las tiendas estén siempre visibles.
    const r = run("INSERT INTO users(name,email,password_hash,role,plan,created_at) VALUES ('Demo','demo@cloubly.invalid',?,'demo','basic',?)", 'x' + crypto.randomBytes(24).toString('hex'), now());
    u = { id: Number(r.lastInsertRowid) };
  }
  // Demos de versiones anteriores (cuentas técnicas con rol 'demo'): quedan de solo lectura, con la cinta y sin recibir pedidos ni reservas.
  run("UPDATE shops SET is_demo=1 WHERE is_demo=0 AND user_id IN (SELECT id FROM users WHERE role='demo')");
  for (const d of DEMOS) {
    const have = [...d.slugs, ALT(d)].find(isDemo);
    if (have) { run("UPDATE shops SET theme=? WHERE slug=? AND theme IN ('clasico','minimal')", d.theme, have); continue; } // demos adoptadas: se les pone el tema de muestra mientras tengan el básico
    const free = ['demo-' + d.sector, ALT(d)].find((x) => !one('SELECT 1 x FROM shops WHERE slug=?', x)); if (!free) continue;
    // Cada demo vive en su propio usuario técnico porque shops.user_id es único.
    const uid = DEMOS.indexOf(d) === 0 ? u.id : Number(run("INSERT INTO users(name,email,password_hash,role,plan,created_at) VALUES ('Demo',?,?,'demo','basic',?)", `demo-${d.sector}@cloubly.invalid`, 'x' + crypto.randomBytes(24).toString('hex'), now()).lastInsertRowid);
    const r = run("INSERT INTO shops(user_id,slug,name,kind,whatsapp,city,currency,tz,country,lang,sector,is_demo,created_at) VALUES (?,?,?,?,?,?,'COP','America/Bogota','CO','es',?,1,?)", uid, free, d.name, Tpl.T[d.sector].kind, '573000000000', d.city, d.sector, now());
    run('UPDATE shops SET theme=?, hero_tone=? WHERE id=?', d.theme, d.tone || 'dark', Number(r.lastInsertRowid));
    Tpl.apply(Number(r.lastInsertRowid), d.sector, { lang: 'es', currency: 'COP' });
    run('UPDATE products SET sample=0 WHERE shop_id=?', Number(r.lastInsertRowid)); // en la demo no son "ejemplos" a borrar
  }
}
// Dibuja logo, portada y fotos de las demos que aún no las tienen (también arregla las ya creadas). No bloquea el arranque.
async function paint() {
  if (!Art.available()) return;
  const { all } = require('./db');
  for (const d of DEMOS) {
    const sh = one('SELECT id, color, logo, cover FROM shops WHERE slug=?', slugOf(d)); if (!sh) continue;
    const ic = ICONS[d.sector] || [], main = Tpl.ICON[d.sector]; let changed = false;
    // Se dibuja lo que falta o lo que apunta a un archivo que ya no existe (demos de versiones anteriores con imágenes perdidas).
    if (!Art.exists(sh.logo)) { run('UPDATE shops SET logo=? WHERE id=?', await Art.logo(sh.color, main), sh.id); changed = true; }
    if (!Art.exists(sh.cover)) { run('UPDATE shops SET cover=? WHERE id=?', await Art.cover(sh.color, main), sh.id); changed = true; }
    const ps = all('SELECT id, image, images FROM products WHERE shop_id=? ORDER BY sort, id', sh.id);
    for (let i = 0; i < ps.length; i++) {
      if (Art.exists(ps[i].image)) continue;
      // La galería también puede apuntar a archivos perdidos: se vacía para no mostrar imágenes rotas.
      run("UPDATE products SET image=?, images='[]' WHERE id=?", await Art.product(sh.color, ic[i] || main, i % 4), ps[i].id); changed = true;
    }
    if (changed) require('./pagecache').bust(sh.id);
  }
}
let memo = null; // /demo la pide en cada visita: se recuerda 5 minutos (ensure() la borra)
const list = () => { if (memo && memo.t > Date.now() - 300000) return memo.v; const v = listNow(); memo = { t: Date.now(), v }; return v; };
const listNow = () => DEMOS.map((d) => ({ ...d, slug: slugOf(d), name: (one('SELECT name FROM shops WHERE slug=?', slugOf(d)) || d).name, label: Tpl.L(Tpl.T[d.sector].name, 'es'), agenda: !!Tpl.T[d.sector].agenda, icon: Tpl.ICON[d.sector] }));
module.exports = { ensure, paint, list, DEMOS, slugOf };
