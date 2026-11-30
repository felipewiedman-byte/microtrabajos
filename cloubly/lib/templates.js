// Plantillas por sector: al registrarse, el negocio elige su rubro y ya tiene categorías, servicios o productos de ejemplo,
// horario y (si es de servicios) la agenda encendida. Todo es editable; los ejemplos quedan marcados (products.sample=1)
// para que el panel pueda ofrecer "Borrar ejemplos". Los textos van en es | en | pt; los precios en USD y se convierten
// de forma aproximada a la moneda del negocio (son solo un punto de partida).
const { run, one, now } = require('./db');

const L = (s, lang) => { const p = String(s).split('|'); return p[lang === 'en' ? 1 : lang === 'pt' ? 2 : 0] || p[0]; };

// Valor aproximado de 1 USD en cada moneda; si falta, se usa 1 (el negocio ajusta sus precios).
const RATE = { USD: 1, EUR: 0.92, GBP: 0.79, COP: 4000, MXN: 18, ARS: 1000, CLP: 950, PEN: 3.75, BRL: 5.4, UYU: 40, PYG: 7500, BOB: 6.9, CRC: 520, GTQ: 7.7, HNL: 25, NIO: 37, DOP: 59, VES: 40, CAD: 1.37, AUD: 1.5, CHF: 0.9, PAB: 1, JPY: 150, INR: 83, ZAR: 18, AED: 3.67, PHP: 56, NGN: 1500, KES: 130, EGP: 48, TRY: 33, PLN: 4, SEK: 10.5, NOK: 10.7, DKK: 6.9, CZK: 23, HUF: 360, RON: 4.6, ILS: 3.7, SAR: 3.75, CNY: 7.2, KRW: 1350, SGD: 1.35, HKD: 7.8, TWD: 32, THB: 36, MYR: 4.7, IDR: 16000, VND: 25000, NZD: 1.65, MAD: 10 };

// Redondea a un precio "de vitrina" (1.200, 8,50, 14.000...) según el tamaño.
function nice(v) {
  if (v < 10) return Math.max(1, Math.round(v * 2) / 2);
  if (v < 100) return Math.round(v / 1) ;
  if (v < 1000) return Math.round(v / 5) * 5;
  if (v < 10000) return Math.round(v / 50) * 50;
  if (v < 100000) return Math.round(v / 500) * 500;
  return Math.round(v / 5000) * 5000;
}
const priceCents = (usd, cur) => Math.round(nice(usd * (RATE[cur] || 1)) * 100);

const H = (days, a, b) => Object.fromEntries(days.split(' ').map((d) => [d, [a, b]]));
const MS = 'mon tue wed thu fri sat', MF = 'mon tue wed thu fri', ALL = 'mon tue wed thu fri sat sun';

// it: [categoría, nombre, descripción, USD, minutos]
const T = {
  barberia: { name: 'Barbería|Barbershop|Barbearia', kind: 'servicios', agenda: 1, step: 30, hours: H(MS, '09:00', '19:00'), color: '#0f766e',
    tag: 'Cortes y barba con cita|Cuts and beards by appointment|Cortes e barba com horário marcado',
    desc: 'Reserva tu turno en línea y llega a la hora. Sin esperas.|Book your slot online and arrive on time. No waiting.|Reserve seu horário online e chegue na hora. Sem espera.',
    cats: ['Cortes|Haircuts|Cortes', 'Barba|Beard|Barba', 'Combos|Combos|Combos'],
    items: [[0, 'Corte clásico|Classic haircut|Corte clássico', 'Corte a tijera o máquina, con acabado a navaja.|Scissor or clipper cut with a razor finish.|Corte na tesoura ou máquina, com acabamento na navalha.', 8, 30],
      [0, 'Corte + lavado|Haircut + wash|Corte + lavagem', 'Incluye lavado y peinado.|Includes wash and styling.|Inclui lavagem e penteado.', 11, 45],
      [0, 'Corte niño|Kids haircut|Corte infantil', 'Para menores de 12 años.|For kids under 12.|Para menores de 12 anos.', 6, 30],
      [1, 'Perfilado de barba|Beard trim|Aparar barba', 'Perfilado con toalla caliente.|Shaping with a hot towel.|Acabamento com toalha quente.', 6, 20],
      [2, 'Corte + barba|Haircut + beard|Corte + barba', 'El combo más pedido.|Our most popular combo.|O combo mais pedido.', 12, 50]] },
  peluqueria: { name: 'Peluquería y salón|Hair salon|Salão de beleza', kind: 'servicios', agenda: 1, step: 30, hours: H(MS, '09:00', '19:00'), color: '#be185d',
    tag: 'Cabello, color y peinados|Hair, color and styling|Cabelo, cor e penteados',
    desc: 'Agenda tu cita en línea. Te confirmamos por WhatsApp.|Book your appointment online. We confirm on WhatsApp.|Agende online. Confirmamos pelo WhatsApp.',
    cats: ['Cabello|Hair|Cabelo', 'Color|Color|Coloração', 'Peinados|Styling|Penteados'],
    items: [[0, 'Corte mujer|Women’s haircut|Corte feminino', 'Lavado, corte y secado.|Wash, cut and blow-dry.|Lavagem, corte e secagem.', 14, 60],
      [0, 'Tratamiento hidratante|Hydrating treatment|Tratamento hidratante', 'Hidratación profunda con masaje.|Deep hydration with massage.|Hidratação profunda com massagem.', 18, 45],
      [1, 'Tinte completo|Full color|Coloração completa', 'Color de raíz a puntas.|Root-to-tip color.|Cor da raiz às pontas.', 35, 120],
      [1, 'Mechas|Highlights|Mechas', 'Mechas o balayage a tu gusto.|Highlights or balayage.|Mechas ou balayage.', 60, 150],
      [2, 'Peinado de fiesta|Event styling|Penteado de festa', 'Peinado para eventos.|Styling for special events.|Penteado para eventos.', 25, 60]] },
  unas: { name: 'Uñas y manicure|Nails|Unhas', kind: 'servicios', agenda: 1, step: 30, hours: H(MS, '09:00', '19:00'), color: '#c026d3',
    tag: 'Manos y pies perfectos|Perfect hands and feet|Mãos e pés perfeitos',
    desc: 'Reserva tu turno y elige tu diseño.|Book your slot and pick your design.|Reserve seu horário e escolha seu design.',
    cats: ['Manos|Hands|Mãos', 'Pies|Feet|Pés', 'Diseños|Nail art|Nail art'],
    items: [[0, 'Manicure tradicional|Classic manicure|Manicure tradicional', 'Limpieza, forma y esmaltado.|Shaping, care and polish.|Limpeza, formato e esmaltação.', 8, 45],
      [0, 'Esmaltado semipermanente|Gel polish|Esmaltação em gel', 'Dura hasta 3 semanas.|Lasts up to 3 weeks.|Dura até 3 semanas.', 14, 60],
      [0, 'Uñas acrílicas|Acrylic nails|Unhas de acrílico', 'Set completo.|Full set.|Set completo.', 28, 120],
      [1, 'Pedicure spa|Spa pedicure|Pedicure spa', 'Con exfoliación e hidratación.|With scrub and moisturizer.|Com esfoliação e hidratação.', 14, 60],
      [2, 'Diseño artístico|Nail art|Nail art', 'Por uña o mano completa.|Per nail or full hand.|Por unha ou mão completa.', 3, 15]] },
  spa: { name: 'Spa y estética|Spa & beauty|Spa e estética', kind: 'servicios', agenda: 1, step: 60, hours: H(MS, '10:00', '19:00'), color: '#0e7490',
    tag: 'Relájate y renuévate|Relax and renew|Relaxe e renove-se',
    desc: 'Masajes, faciales y depilación con cita previa.|Massages, facials and waxing by appointment.|Massagens, limpeza de pele e depilação com horário.',
    cats: ['Masajes|Massages|Massagens', 'Faciales|Facials|Faciais', 'Depilación|Waxing|Depilação'],
    items: [[0, 'Masaje relajante|Relaxing massage|Massagem relaxante', 'Masaje de cuerpo completo.|Full-body massage.|Massagem de corpo inteiro.', 30, 60],
      [0, 'Masaje descontracturante|Deep-tissue massage|Massagem terapêutica', 'Alivia tensión y contracturas.|Relieves tension and knots.|Alivia tensão e contraturas.', 35, 60],
      [1, 'Limpieza facial|Facial cleansing|Limpeza facial', 'Limpieza profunda e hidratación.|Deep cleansing and hydration.|Limpeza profunda e hidratação.', 25, 60],
      [2, 'Depilación de piernas|Leg waxing|Depilação de pernas', 'Con cera tibia.|Warm wax.|Com cera morna.', 15, 30]] },
  consultorio: { name: 'Salud y consultorio|Health & clinic|Saúde e consultório', kind: 'servicios', agenda: 1, step: 30, hours: H(MF, '08:00', '17:00'), color: '#2563eb',
    tag: 'Agenda tu consulta en línea|Book your appointment online|Agende sua consulta online',
    desc: 'Elige día y hora. Recibes la confirmación por WhatsApp.|Pick a day and time. Confirmation on WhatsApp.|Escolha dia e horário. Confirmação pelo WhatsApp.',
    cats: ['Consultas|Appointments|Consultas', 'Terapias|Therapies|Terapias'],
    items: [[0, 'Primera consulta|First appointment|Primeira consulta', 'Valoración inicial completa.|Full initial assessment.|Avaliação inicial completa.', 30, 60],
      [0, 'Consulta de control|Follow-up visit|Consulta de retorno', 'Seguimiento de tu tratamiento.|Follow-up on your treatment.|Acompanhamento do seu tratamento.', 22, 30],
      [1, 'Sesión de terapia|Therapy session|Sessão de terapia', 'Sesión individual.|Individual session.|Sessão individual.', 28, 50]] },
  restaurante: { name: 'Restaurante|Restaurant|Restaurante', kind: 'comida', agenda: 0, step: 30, hours: H(ALL, '11:00', '22:00'), color: '#c2410c',
    tag: 'Pide a domicilio o para recoger|Order delivery or pickup|Peça entrega ou retirada',
    desc: 'Mira el menú y haz tu pedido por WhatsApp.|See the menu and order on WhatsApp.|Veja o cardápio e peça pelo WhatsApp.',
    cats: ['Platos fuertes|Mains|Pratos principais', 'Entradas|Starters|Entradas', 'Bebidas|Drinks|Bebidas', 'Postres|Desserts|Sobremesas'],
    items: [[0, 'Plato del día|Dish of the day|Prato do dia', 'Pregunta por el de hoy.|Ask about today’s special.|Pergunte o de hoje.', 6, 0],
      [0, 'Hamburguesa clásica|Classic burger|Hambúrguer clássico', 'Carne, queso y papas.|Beef, cheese and fries.|Carne, queijo e batatas.', 7, 0],
      [0, 'Pollo a la plancha|Grilled chicken|Frango grelhado', 'Con arroz y ensalada.|With rice and salad.|Com arroz e salada.', 8, 0],
      [1, 'Empanadas (x3)|Empanadas (x3)|Empanadas (x3)', 'Con ají de la casa.|With house hot sauce.|Com molho da casa.', 3, 0],
      [2, 'Jugo natural|Fresh juice|Suco natural', 'Del sabor que prefieras.|Your choice of flavor.|Do sabor que preferir.', 2.5, 0],
      [3, 'Postre del día|Dessert of the day|Sobremesa do dia', 'Pregunta por el de hoy.|Ask about today’s.|Pergunte o de hoje.', 3, 0]] },
  cafeteria: { name: 'Panadería y cafetería|Bakery & café|Padaria e cafeteria', kind: 'comida', agenda: 0, step: 30, hours: H(ALL, '07:00', '19:00'), color: '#92400e',
    tag: 'Pan fresco todos los días|Fresh bread every day|Pão fresco todos os dias',
    desc: 'Encarga y recoge sin hacer fila.|Order ahead and pick up without queuing.|Encomende e retire sem fila.',
    cats: ['Panadería|Bakery|Padaria', 'Café y bebidas|Coffee & drinks|Café e bebidas', 'Tortas|Cakes|Bolos'],
    items: [[0, 'Pan artesanal|Artisan bread|Pão artesanal', 'Horneado cada mañana.|Baked every morning.|Assado toda manhã.', 2.5, 0],
      [0, 'Croissant|Croissant|Croissant', 'De mantequilla, crujiente.|Buttery and crisp.|Amanteigado e crocante.', 1.8, 0],
      [1, 'Café americano|Americano|Café americano', 'Grano de origen.|Single-origin beans.|Grão de origem.', 1.5, 0],
      [1, 'Capuchino|Cappuccino|Cappuccino', 'Con espuma cremosa.|With creamy foam.|Com espuma cremosa.', 2.2, 0],
      [2, 'Torta por porción|Cake slice|Fatia de bolo', 'Sabores del día.|Flavors of the day.|Sabores do dia.', 3, 0],
      [2, 'Torta personalizada|Custom cake|Bolo personalizado', 'Encarga con 48 horas.|Order 48 hours ahead.|Encomende com 48 horas.', 28, 0]] },
  ropa: { name: 'Ropa y moda|Clothing & fashion|Roupas e moda', kind: 'productos', agenda: 0, step: 30, hours: H(MS, '10:00', '19:00'), color: '#7c3aed',
    tag: 'Nuevas llegadas cada semana|New arrivals every week|Novidades toda semana',
    desc: 'Elige tu talla y pide por WhatsApp.|Pick your size and order on WhatsApp.|Escolha seu tamanho e peça pelo WhatsApp.',
    cats: ['Mujer|Women|Mulher', 'Hombre|Men|Homem', 'Accesorios|Accessories|Acessórios'],
    items: [[0, 'Blusa casual|Casual blouse|Blusa casual', 'Tallas S, M y L.|Sizes S, M and L.|Tamanhos P, M e G.', 14, 0],
      [0, 'Jean tiro alto|High-rise jeans|Jeans cintura alta', 'Tallas 6 a 14.|Sizes 6 to 14.|Tamanhos 36 ao 44.', 28, 0],
      [1, 'Camiseta básica|Basic tee|Camiseta básica', 'Algodón, varios colores.|Cotton, several colors.|Algodão, várias cores.', 10, 0],
      [1, 'Pantalón chino|Chino pants|Calça chino', 'Corte recto.|Straight fit.|Corte reto.', 25, 0],
      [2, 'Cinturón de cuero|Leather belt|Cinto de couro', 'Hebilla metálica.|Metal buckle.|Fivela metálica.', 9, 0]] },
  tienda: { name: 'Tienda y variedades|General store|Loja de variedades', kind: 'productos', agenda: 0, step: 30, hours: H(MS, '08:00', '19:00'), color: '#0f766e',
    tag: 'Todo en un solo lugar|Everything in one place|Tudo em um só lugar',
    desc: 'Mira el catálogo y pide por WhatsApp. Entregamos a domicilio.|Browse the catalog and order on WhatsApp.|Veja o catálogo e peça pelo WhatsApp.',
    cats: ['Hogar|Home|Casa', 'Tecnología|Tech|Tecnologia', 'Regalos|Gifts|Presentes'],
    items: [[0, 'Set de vasos|Glass set|Conjunto de copos', 'Set x6 de vidrio.|Set of 6 glasses.|Conjunto com 6 copos.', 9, 0],
      [0, 'Lámpara de mesa|Table lamp|Luminária de mesa', 'Luz cálida, bajo consumo.|Warm light, low energy.|Luz quente, baixo consumo.', 14, 0],
      [1, 'Audífonos|Headphones|Fones de ouvido', 'Inalámbricos, con estuche.|Wireless, with case.|Sem fio, com estojo.', 15, 0],
      [1, 'Cargador rápido|Fast charger|Carregador rápido', 'Compatible con la mayoría.|Fits most phones.|Compatível com a maioria.', 8, 0],
      [2, 'Caja de regalo|Gift box|Caixa de presente', 'Lista para regalar.|Ready to gift.|Pronta para presentear.', 12, 0]] },
};

const ORDER = ['barberia', 'peluqueria', 'unas', 'spa', 'consultorio', 'restaurante', 'cafeteria', 'ropa', 'tienda'];
const ICON = { barberia: 'scissors', peluqueria: 'sparkles', unas: 'brush', spa: 'leaf', consultorio: 'pulse', restaurante: 'utensils', cafeteria: 'coffee', ropa: 'shirt', tienda: 'bag' };
const list = (lang = 'es') => ORDER.map((id) => ({ id, name: L(T[id].name, lang), kind: T[id].kind, agenda: !!T[id].agenda, icon: ICON[id] }));
const has = (id) => Object.prototype.hasOwnProperty.call(T, id);

// Crea categorías, ejemplos, horario y agenda del negocio. Ejecutar dentro de la misma operación que el INSERT del negocio.
function apply(shopId, id, { lang = 'es', currency = 'USD' } = {}) {
  if (!has(id)) return null;
  const t = T[id], l = lang === 'en' || lang === 'pt' ? lang : 'es', ts = now();
  const catIds = t.cats.map((c, i) => run('INSERT INTO categories(shop_id,name,sort) VALUES (?,?,?)', shopId, L(c, l), i).lastInsertRowid);
  t.items.forEach((it, i) => run('INSERT INTO products(shop_id,category_id,name,description,price_cents,active,sort,duration,sample,created_at) VALUES (?,?,?,?,?,1,?,?,1,?)',
    shopId, catIds[it[0]], L(it[1], l), L(it[2], l), priceCents(it[3], currency), i, it[4] || null, ts));
  run('UPDATE shops SET kind=?, tagline=?, description=?, hours=?, color=?, agenda_on=?, agenda_step=? WHERE id=?', t.kind, L(t.tag, l), L(t.desc, l), JSON.stringify(t.hours), t.color, t.agenda ? 1 : 0, t.step, shopId);
  return { products: t.items.length, categories: t.cats.length };
}
// Borra solo los ejemplos que el negocio no ha tocado a mano (marcados como sample) y las categorías que quedan vacías.
function clearSamples(shopId) {
  const n = run('DELETE FROM products WHERE shop_id=? AND sample=1', shopId).changes;
  run('DELETE FROM categories WHERE shop_id=? AND id NOT IN (SELECT category_id FROM products WHERE shop_id=? AND category_id IS NOT NULL)', shopId, shopId);
  return n;
}
const samples = (shopId) => one('SELECT COUNT(*) c FROM products WHERE shop_id=? AND sample=1', shopId).c;

module.exports = { ICON, ORDER, T, L, list, has, apply, clearSamples, samples, priceCents, RATE };
