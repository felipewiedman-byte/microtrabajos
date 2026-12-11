'use strict';
// Menús con cantidades: cada comida es una receta base (alimentos y porciones) que se escala para que el día
// sume la meta de calorías de la persona. Valores aproximados de tablas de composición de alimentos
// (porciones cocidas); sirven de guía, no reemplazan a un nutricionista. Puro, sin base de datos.

// g: kcal por 100 g | u: kcal por unidad/porción. n = nombre; s/p = singular/plural (unidades); w = solo enteros.
const F = {
  arroz: { t: 'g', k: 130, n: 'arroz blanco cocido' }, lentejas: { t: 'g', k: 116, n: 'lentejas cocidas' }, frijoles: { t: 'g', k: 127, n: 'frijoles cocidos' },
  pasta: { t: 'g', k: 158, n: 'pasta cocida' }, papa: { t: 'g', k: 87, n: 'papa cocida' }, yuca: { t: 'g', k: 160, n: 'yuca cocida' }, platano: { t: 'g', k: 120, n: 'plátano maduro al horno' },
  ahuyama: { t: 'g', k: 45, n: 'ahuyama cocida' }, pollo: { t: 'g', k: 165, n: 'pechuga de pollo cocida' }, carne: { t: 'g', k: 200, n: 'carne de res magra cocida' },
  pescado: { t: 'g', k: 128, n: 'pescado (tilapia) al horno' }, atun: { t: 'g', k: 116, n: 'atún en agua' }, queso: { t: 'g', k: 265, n: 'queso fresco', mx: 60 },
  aguacate: { t: 'g', k: 160, n: 'aguacate', mx: 100 }, yogur: { t: 'g', k: 61, n: 'yogur natural' }, granola: { t: 'g', k: 450, n: 'granola' }, avena: { t: 'g', k: 389, n: 'avena en hojuelas (en seco)' },
  nueces: { t: 'g', k: 600, n: 'nueces o almendras', mx: 40 }, mani: { t: 'g', k: 567, n: 'maní sin sal', mx: 40 }, fruta: { t: 'g', k: 55, n: 'fruta picada' },
  ensalada: { t: 'g', k: 20, n: 'ensalada de lechuga, tomate y pepino' }, verdura: { t: 'g', k: 35, n: 'verduras cocidas' }, sopaV: { t: 'g', k: 30, n: 'sopa de verduras' },
  huevo: { t: 'u', k: 72, s: 'huevo', p: 'huevos', w: 1, mx: 3 }, arepa: { t: 'u', k: 140, s: 'arepa mediana', p: 'arepas medianas', mx: 3 }, pan: { t: 'u', k: 75, s: 'tajada de pan', p: 'tajadas de pan', w: 1, mx: 4 },
  leche: { t: 'u', k: 146, s: 'taza de leche (240 ml)', p: 'tazas de leche (240 ml)', mx: 2 }, banano: { t: 'u', k: 105, s: 'banano', p: 'bananos' }, manzana: { t: 'u', k: 95, s: 'manzana', p: 'manzanas' },
  mandarina: { t: 'u', k: 40, s: 'mandarina', p: 'mandarinas', w: 1 }, cafe: { t: 'u', k: 2, s: 'taza de café sin azúcar', p: 'tazas de café sin azúcar', fixed: 1 }, aceite: { t: 'u', k: 45, s: 'cucharadita de aceite', p: 'cucharaditas de aceite', fixed: 1 },
};
// Recetas base: [alimento, cantidad, escalable]. how = cómo prepararlo en una línea.
const M = {
  d: [
    { n: 'Huevos revueltos con arepa', how: 'Revuelve los huevos con tomate y cebolla en poco aceite y acompaña con la arepa a la plancha.', i: [['huevo', 2, 1], ['arepa', 2, 1], ['verdura', 60, 0], ['cafe', 1, 0]] },
    { n: 'Avena con leche y banano', how: 'Cocina la avena con la leche 5 minutos, endulza con el banano en rodajas y canela.', i: [['avena', 40, 1], ['leche', 1, 1], ['banano', 1, 1]] },
    { n: 'Pan con huevo y fruta', how: 'Huevo cocido o al sartén sobre el pan y la fruta picada al lado.', i: [['pan', 2, 1], ['huevo', 1, 1], ['fruta', 150, 1], ['cafe', 1, 0]] },
    { n: 'Yogur con granola y fruta', how: 'Mezcla todo en un vaso o tazón y come de inmediato para que la granola quede crocante.', i: [['yogur', 200, 1], ['granola', 30, 1], ['fruta', 100, 1]] },
    { n: 'Arepa con queso y aguacate', how: 'Abre la arepa caliente y rellena con el queso y el aguacate en láminas.', i: [['arepa', 2, 1], ['queso', 40, 1], ['aguacate', 60, 1], ['cafe', 1, 0]] },
    { n: 'Calentado liviano', how: 'Calienta el arroz con los frijoles en una sartén y sirve con el huevo.', i: [['arroz', 100, 1], ['frijoles', 100, 1], ['huevo', 1, 1], ['aceite', 1, 0]] },
    { n: 'Changua sencilla', how: 'Hierve la leche con agua y cebolla larga, abre el huevo dentro y sirve con el pan.', i: [['leche', 1, 1], ['huevo', 1, 1], ['pan', 1, 1], ['verdura', 30, 0]] },
    { n: 'Batido de banano y avena', how: 'Licúa todo con una taza de agua o hielo y bébelo sin colar.', i: [['leche', 1, 1], ['banano', 1, 1], ['avena', 30, 1]] },
  ],
  a: [
    { n: 'Lentejas con arroz y ensalada', how: 'Cocina las lentejas con zanahoria, cebolla y ajo; sirve con el arroz y la ensalada aliñada con limón.', i: [['lentejas', 200, 1], ['arroz', 160, 1], ['ensalada', 100, 0], ['aceite', 1, 0]] },
    { n: 'Pollo guisado con papa y arroz', how: 'Dora el pollo, agrega tomate y cebolla, la papa en cubos y deja cocer 25 minutos.', i: [['pollo', 120, 1], ['papa', 120, 1], ['arroz', 100, 1], ['verdura', 80, 0]] },
    { n: 'Frijoles con arroz, plátano y ensalada', how: 'Frijoles cocidos con hogao, plátano maduro al horno sin aceite y la ensalada fresca.', i: [['frijoles', 150, 1], ['arroz', 100, 1], ['platano', 80, 1], ['ensalada', 80, 0]] },
    { n: 'Arroz con pollo y vegetales', how: 'Sofríe el pollo en cubos, agrega arroz, caldo y las verduras, y cocina tapado 20 minutos.', i: [['arroz', 150, 1], ['pollo', 100, 1], ['verdura', 100, 0], ['aceite', 1, 0]] },
    { n: 'Pasta con atún y verduras', how: 'Mezcla la pasta cocida con el atún escurrido, las verduras salteadas y un chorrito de limón.', i: [['pasta', 150, 1], ['atun', 80, 1], ['verdura', 80, 0], ['aceite', 1, 0]] },
    { n: 'Pescado al horno con papa y ensalada', how: 'Hornea el pescado con limón, ajo y sal 15 minutos a 200 °C; sirve con papa cocida y ensalada.', i: [['pescado', 140, 1], ['papa', 150, 1], ['ensalada', 100, 0]] },
    { n: 'Sancocho sencillo', how: 'Hierve el pollo con papa, yuca, plátano verde y cilantro hasta que todo esté blando.', i: [['pollo', 100, 1], ['papa', 100, 1], ['yuca', 80, 1], ['sopaV', 200, 0]] },
    { n: 'Carne desmechada con arroz y ahuyama', how: 'Desmecha la carne cocida y guísala con hogao; acompaña con arroz y ahuyama en cubos.', i: [['carne', 100, 1], ['arroz', 120, 1], ['ahuyama', 100, 0], ['ensalada', 80, 0]] },
    { n: 'Sopa de lentejas con pan', how: 'Cocina las lentejas en caldo con verduras picadas hasta espesar y sirve con el pan.', i: [['lentejas', 220, 1], ['pan', 2, 1], ['verdura', 80, 0]] },
  ],
  m: [
    { n: 'Manzana con nueces', how: 'Come la manzana con las nueces o almendras a un lado.', i: [['manzana', 1, 1], ['nueces', 20, 1]] },
    { n: 'Yogur con fruta', how: 'Yogur natural con la fruta picada encima.', i: [['yogur', 150, 1], ['fruta', 100, 1]] },
    { n: 'Pan con queso', how: 'Tajada de pan tostada con el queso fresco.', i: [['pan', 1, 1], ['queso', 30, 1]] },
    { n: 'Banano con maní', how: 'Banano en rodajas con el maní por encima.', i: [['banano', 1, 1], ['mani', 20, 1]] },
    { n: 'Huevo cocido con mandarinas', how: 'Huevo cocido 10 minutos y las mandarinas peladas.', i: [['huevo', 1, 1], ['mandarina', 2, 1]] },
    { n: 'Arepa pequeña con queso', how: 'Media arepa a la plancha con queso derretido.', i: [['arepa', 1, 1], ['queso', 20, 1]] },
  ],
  c: [
    { n: 'Sopa de verduras con pollo desmenuzado', how: 'Cocina las verduras en caldo, agrega el pollo cocido desmenuzado y la papa en cubos.', i: [['pollo', 80, 1], ['papa', 80, 1], ['sopaV', 250, 0]] },
    { n: 'Arepa con queso y huevo', how: 'Arepa a la plancha rellena de queso con un huevo al sartén sin mucho aceite.', i: [['arepa', 1, 1], ['queso', 30, 1], ['huevo', 1, 1]] },
    { n: 'Tortilla de verduras con arroz', how: 'Bate los huevos con las verduras picadas y cocina en sartén antiadherente; sirve con arroz.', i: [['huevo', 2, 1], ['verdura', 100, 0], ['arroz', 80, 1]] },
    { n: 'Crema de ahuyama con pan', how: 'Licúa la ahuyama cocida con caldo y cebolla, calienta y sirve con el pan.', i: [['ahuyama', 250, 0], ['pan', 1, 1], ['queso', 20, 1]] },
    { n: 'Sándwich de pollo con ensalada', how: 'Pollo desmechado con un poco de yogur y mostaza entre el pan, con ensalada al lado.', i: [['pan', 2, 1], ['pollo', 80, 1], ['ensalada', 60, 0]] },
    { n: 'Fruta con yogur y granola', how: 'Fruta picada con el yogur y la granola por encima.', i: [['fruta', 150, 1], ['yogur', 150, 1], ['granola', 25, 1]] },
    { n: 'Pescado con papa y ensalada', how: 'Pescado a la plancha con limón; acompaña con papa cocida y ensalada.', i: [['pescado', 120, 1], ['papa', 100, 1], ['ensalada', 100, 0]] },
    { n: 'Ensalada de atún con aguacate', how: 'Mezcla el atún con la ensalada y el aguacate en cubos; come con una tajada de pan.', i: [['atun', 80, 1], ['aguacate', 50, 1], ['ensalada', 120, 0], ['pan', 1, 1]] },
  ],
};

const kcalOf = (key, q) => { const f = F[key]; return f.t === 'g' ? f.k * q / 100 : f.k * q; };
function round(key, q) {
  const f = F[key];
  if (f.t === 'g') return Math.max(10, Math.round(q / 5) * 5 >= 100 ? Math.round(q / 10) * 10 : Math.round(q / 5) * 5);
  if (f.w) return Math.max(1, Math.round(q));
  return Math.max(0.5, Math.round(q * 2) / 2);
}
const num = (q) => String(q).replace('.', ',');
function label(key, q) {
  const f = F[key];
  if (f.t === 'g') return `${q} g de ${f.n}`;
  return `${num(q)} ${q === 1 ? f.s : f.p}`;
}

// Escala una receta base para sumar ~target kcal. Devuelve { n, how, text, kcal }.
function build(tpl, target) {
  const fixed = tpl.i.filter((x) => !x[2]).reduce((s, x) => s + kcalOf(x[0], x[1]), 0);
  const base = tpl.i.filter((x) => x[2]).reduce((s, x) => s + kcalOf(x[0], x[1]), 0);
  const s = base ? Math.min(4.5, Math.max(0.4, (target - fixed) / base)) : 1;
  const items = tpl.i.map(([k, q, sc]) => { let nq = sc ? round(k, q * s) : q; if (F[k].mx) { const cap = round(k, F[k].mx * Math.max(1, s / 2)); if (nq > cap) nq = cap; } return [k, nq]; });
  const kcal = Math.round(items.reduce((t, [k, q]) => t + kcalOf(k, q), 0) / 5) * 5;
  return { n: tpl.n, how: tpl.how, kcal, items, text: items.map(([k, q]) => label(k, q)).join(', ') };
}

const pick = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
// Comidas del día n con la meta kcal. slots: [['d', 0.25], ...] ; desfases distintos para que no se repitan los platos.
const NAMES = { d: 'Desayuno', a: 'Almuerzo', m: 'Merienda', c: 'Cena' };
function day(n, kcal, slots, offsets = { d: 0, a: 0, m: 0, c: 3 }) {
  const meals = slots.map(([k, f]) => ({ slot: k, name: NAMES[k], ...build(pick(M[k], n - 1 + (offsets[k] || 0)), Math.round(kcal * f)) }));
  const total = meals.reduce((t, m) => t + m.kcal, 0);
  return { meals, total, foods: meals.reduce((a, m) => a.concat(m.items), []), text: meals.map((m) => `${m.name} (≈ ${m.kcal} kcal): ${m.n}. ${m.text}. ${m.how}`).join(' ') };
}

// Suma ingredientes de varios días (listas [[clave, cantidad]]) y los devuelve como [{ name, quantity }] para la lista de compras.
function shopping(foodLists) {
  const tot = {};
  foodLists.forEach((l) => l.forEach(([k, q]) => { tot[k] = (tot[k] || 0) + q; }));
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  return Object.keys(tot).map((k) => {
    const f = F[k], q = tot[k];
    if (f.t === 'g') return { name: cap(f.n), quantity: q >= 1000 ? num(Math.round(q / 100) / 10) + ' kg' : Math.round(q / 10) * 10 + ' g' };
    const r = Math.ceil(q);
    return { name: cap(r === 1 ? f.s : f.p), quantity: String(r) };
  }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

module.exports = { F, M, build, day, kcalOf, pick, shopping };
