// Catálogos de demostración públicos: tres negocios de ejemplo para que un visitante pruebe todo (carrito, opciones, reservas)
// sin registrarse. Los pedidos y reservas son simulados: nunca se guardan ni se envían a nadie.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { one, all, run, now, tx } = require('./db');

const SRC = path.join(__dirname, '..', 'public', 'demo');
// Las imágenes viajan con el código (public/demo) y se sirven por /m/ con un nombre válido; no ocupan la carpeta de subidas.
const file = (k) => crypto.createHash('sha1').update('demo:' + k).digest('hex').slice(0, 28) + '.webp';
const FILES = new Map((fs.existsSync(SRC) ? fs.readdirSync(SRC) : []).filter((f) => /^[a-z]+-[a-z0-9]+\.webp$/.test(f)).map((f) => [file(f.replace(/\.webp$/, '')), path.join(SRC, f)]));
const pathOf = (name) => FILES.get(name) || null;
const H = (o, c, days) => JSON.stringify(Object.fromEntries(days.map((d) => [d, [o, c]])));
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const SHOPS = [
  { slug: 'demo-barberia', key: 'barberia', name: 'Barbería El Corte', kind: 'servicios', tag: 'Cortes y barba con cita. Sin filas.', color: '#1e3a8a', city: 'Bogotá', agenda: 1, hours: H('09:00', '19:00', WEEK),
    desc: 'Catálogo de ejemplo: así se vería la barbería de uno de nuestros clientes. Elige un servicio y reserva tu cita.',
    cats: [['Cortes', [['Corte clásico', 'Corte a tijera o máquina, con lavado y peinado.', 25000, 0, 30], ['Corte + barba', 'El combo más pedido. Incluye toalla caliente.', 40000, 45000, 60], ['Corte niño', 'Para menores de 12 años.', 18000, 0, 30]]],
      ['Barba', [['Perfilado de barba', 'Diseño y afeitado con navaja.', 15000, 0, 30], ['Tratamiento facial', 'Limpieza y mascarilla.', 30000, 0, 45]]]], imgs: [1, 2, 3, 4, 5, 6] },
  { slug: 'demo-restaurante', key: 'restaurante', name: 'Sabor Criollo', kind: 'comida', tag: 'Parrilla y comida casera a domicilio.', color: '#b91c1c', city: 'Medellín', delivery: 1, fee: 4000, min: 20000, hours: H('11:00', '22:00', [...WEEK, 'sun']),
    desc: 'Catálogo de ejemplo: así se vería un restaurante. Prueba las opciones, el carrito y el domicilio por zonas.', zones: 'Laureles | 3000\nEl Poblado | 6000\nBelén | 5000', coupon: 'DEMO10',
    cats: [['Platos fuertes', [['Parrilla mixta', 'Res, cerdo, chorizo y pollo con papa criolla y arepa.', 38000, 0, 0, 'Término (opcional): Medio, Tres cuartos, Bien cocido\nAdicionales (varios, opcional): Queso +3000, Aguacate +4000'], ['Hamburguesa Criolla', '200 g de carne, queso, tocineta y papas.', 26000, 29000, 0, 'Adicionales (varios, opcional): Tocineta +3000, Huevo +2000']]],
      ['Pizzas y bebidas', [['Pizza personal', 'Hecha al horno de piedra.', 22000, 0, 0, 'Sabor: Pollo y champiñón, Hawaiana, Pepperoni'], ['Limonada de coco', 'Fría y bien cargada.', 9000, 0, 0], ['Jugo natural', 'Mango, mora o lulo.', 7000, 0, 0, 'Sabor: Mango, Mora, Lulo\nLeche (opcional): En agua, En leche'], ['Torta del día', 'Porción casera.', 8000, 0, 0]]]], imgs: [1, 2, 3, 4, 5, 6] },
  { slug: 'demo-moda', key: 'moda', name: 'Boutique Luna', kind: 'productos', tag: 'Ropa y accesorios con envío a todo el país.', color: '#a21caf', city: 'Cali', hours: H('10:00', '20:00', WEEK),
    desc: 'Catálogo de ejemplo: así se vería una tienda de ropa. Prueba tallas, colores y ofertas.',
    cats: [['Ropa', [['Vestido floral', 'Tela fresca, ideal para el calor.', 89000, 109000, 0, 'Talla: S, M, L\nColor: Rosa, Azul'], ['Blusa básica', 'Algodón suave.', 45000, 0, 0, 'Talla: S, M, L'], ['Jean tiro alto', 'Corte moderno.', 99000, 0, 0, 'Talla: 6, 8, 10, 12']]],
      ['Accesorios', [['Bolso de mano', 'Cuero sintético con cierre.', 69000, 0, 0, 'Color: Café, Negro, Beige'], ['Sandalias', 'Cómodas todo el día.', 59000, 79000, 0, 'Talla: 35, 36, 37, 38, 39'], ['Gafas de sol', 'Protección UV400.', 35000, 0, 0]]]], imgs: [1, 2, 3, 4, 5, 6] },
];

function seed() {
  for (const d of SHOPS) {
    if (one('SELECT 1 x FROM shops WHERE slug=?', d.slug)) continue;
    tx(() => {
      const uid = Number(run("INSERT INTO users(name,email,password_hash,role,plan,created_at) VALUES (?,?,?,'demo','pro',?)", d.name, `${d.slug}@demo.invalid`, bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 4), now()).lastInsertRowid);
      const sid = Number(run(`INSERT INTO shops(user_id,slug,name,tagline,description,kind,whatsapp,city,currency,tz,color,logo,cover,hours,delivery_on,delivery_fee_cents,min_order_cents,zones,payment_info,agenda_on,demo,seo_title,created_at)
        VALUES (?,?,?,?,?,?,?,?,'COP','America/Bogota',?,?,?,?,?,?,?,?,?,?,1,?,?)`, uid, d.slug, d.name, d.tag, d.desc, d.kind, '573000000000', d.city, d.color, file(d.key + '-logo'), file(d.key + '-cover'), d.hours,
        d.delivery ? 1 : 0, (d.fee || 0) * 100, (d.min || 0) * 100, d.zones || '', 'Nequi: 300 000 0000\nEfectivo al recibir', d.agenda ? 1 : 0, `${d.name} · Catálogo de ejemplo`, now()).lastInsertRowid);
      let n = 0, sort = 0;
      d.cats.forEach(([cn, ps], ci) => {
        const cid = Number(run('INSERT INTO categories(shop_id,name,sort) VALUES (?,?,?)', sid, cn, ci).lastInsertRowid);
        for (const [name, desc, price, cmp, dur, opts] of ps) {
          run('INSERT INTO products(shop_id,category_id,name,description,price_cents,compare_cents,image,options,duration,featured,sort,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            sid, cid, name, desc, price * 100, cmp * 100, file(`${d.key}-${d.imgs[n % d.imgs.length]}`), opts || '', dur || null, n === 0 ? 1 : 0, sort++, now());
          n++;
        }
      });
      if (d.coupon) run('INSERT INTO coupons(shop_id,code,kind,value) VALUES (?,?,?,?)', sid, d.coupon, 'pct', 10);
    });
  }
}
// Demos visibles en la página principal.
const list = () => all("SELECT s.slug, s.name, s.tagline, s.kind, s.logo, s.cover, s.color FROM shops s WHERE s.demo=1 AND s.status='active' ORDER BY s.id");
if (process.env.DEMO_SEED !== '0') seed();
module.exports = { seed, list, file, pathOf };
