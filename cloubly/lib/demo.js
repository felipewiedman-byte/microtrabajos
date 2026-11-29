// Tiendas de demostración públicas ("Pruébalo ahora"): negocios reales de la base con la plantilla de cada sector, de solo lectura.
// No se pueden hacer pedidos ni reservas en ellas (las rutas públicas lo bloquean con is_demo=1). Se crean una sola vez al arrancar.
const crypto = require('crypto');
const { one, run, now } = require('./db');
const Tpl = require('./templates');

const DEMOS = [
  { sector: 'barberia', name: 'Barbería El Corte', city: 'Bogotá', hook: 'Reserva de turnos con hora' },
  { sector: 'unas', name: 'Nails Studio', city: 'Medellín', hook: 'Agenda de citas y diseños' },
  { sector: 'restaurante', name: 'Sabor Casero', city: 'Cali', hook: 'Menú y pedidos a WhatsApp' },
  { sector: 'ropa', name: 'Moda Urbana', city: 'Bogotá', hook: 'Catálogo con tallas y colores' },
];
const slugOf = (d) => 'demo-' + d.sector;

function ensure() {
  if (process.env.DEMOS === 'off') return; // las pruebas automáticas de las demás funciones arrancan sin demos
  let u = one("SELECT id FROM users WHERE email='demo@cloubly.invalid'");
  if (!u) {
    // Sin contraseña utilizable (hash aleatorio): nadie puede entrar a esta cuenta. Plan "basic" sin vencimiento para que las tiendas estén siempre visibles.
    const r = run("INSERT INTO users(name,email,password_hash,role,plan,created_at) VALUES ('Demo','demo@cloubly.invalid',?,'demo','basic',?)", 'x' + crypto.randomBytes(24).toString('hex'), now());
    u = { id: Number(r.lastInsertRowid) };
  }
  for (const d of DEMOS) {
    if (one('SELECT 1 x FROM shops WHERE slug=?', slugOf(d))) continue;
    // Cada demo vive en su propio usuario técnico porque shops.user_id es único.
    const uid = DEMOS.indexOf(d) === 0 ? u.id : Number(run("INSERT INTO users(name,email,password_hash,role,plan,created_at) VALUES ('Demo',?,?,'demo','basic',?)", `demo-${d.sector}@cloubly.invalid`, 'x' + crypto.randomBytes(24).toString('hex'), now()).lastInsertRowid);
    const r = run("INSERT INTO shops(user_id,slug,name,kind,whatsapp,city,currency,tz,country,lang,is_demo,created_at) VALUES (?,?,?,?,?,?,'COP','America/Bogota','CO','es',1,?)", uid, slugOf(d), d.name, Tpl.T[d.sector].kind, '573000000000', d.city, now());
    Tpl.apply(Number(r.lastInsertRowid), d.sector, { lang: 'es', currency: 'COP' });
    run('UPDATE products SET sample=0 WHERE shop_id=?', Number(r.lastInsertRowid)); // en la demo no son "ejemplos" a borrar
  }
}
const list = () => DEMOS.map((d) => ({ ...d, slug: slugOf(d), label: Tpl.L(Tpl.T[d.sector].name, 'es'), agenda: !!Tpl.T[d.sector].agenda, emoji: Tpl.list('es').find((x) => x.id === d.sector).emoji }));
module.exports = { ensure, list, DEMOS, slugOf };
