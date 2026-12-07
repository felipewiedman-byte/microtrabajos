'use strict';
// Cálculos automáticos de bienestar: calorías de una comida escrita en lenguaje normal y calorías quemadas
// por una actividad. Lógica pura (sin base de datos ni servicios externos): se prueba sola y no tiene costo.
// Son ESTIMACIONES con valores promedio; el usuario siempre puede escribir su propio número.

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ./\s]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- Comidas: kcal por porción habitual ----------
// [nombres que se reconocen, kcal por unidad]. Las entradas más largas se prueban primero ("platano frito" antes que "platano").
const FOODS = [
  [['huevo', 'huevos'], 78], [['arepa'], 180], [['queso'], 80], [['pan'], 80], [['tostada'], 90], [['arroz'], 205],
  [['frijol', 'frijoles', 'fríjoles'], 230], [['lenteja', 'lentejas'], 230], [['garbanzo', 'garbanzos'], 270],
  [['pollo', 'pechuga'], 250], [['carne', 'res', 'bistec'], 280], [['cerdo', 'chicharron'], 320], [['pescado', 'mojarra', 'tilapia'], 200],
  [['atun'], 130], [['pasta', 'espagueti', 'espaguetis', 'spaghetti'], 220], [['papa', 'papas'], 130], [['yuca'], 160],
  [['platano frito', 'patacon', 'tostones'], 200], [['platano'], 120], [['banano', 'banana'], 105], [['manzana'], 95], [['naranja'], 62],
  [['mango'], 200], [['aguacate'], 240], [['fresas', 'fresa'], 50], [['papaya'], 120], [['sandia'], 90],
  [['leche'], 120], [['cafe con leche'], 60], [['cafe', 'tinto'], 5], [['jugo'], 110], [['gaseosa', 'cola', 'refresco'], 140],
  [['cerveza'], 150], [['vino'], 125], [['aguardiente', 'ron', 'whisky'], 100], [['avena'], 150], [['yogur', 'yogurt'], 120],
  [['cereal'], 150], [['granola'], 200], [['empanada'], 250], [['pizza'], 285], [['hamburguesa'], 500], [['perro caliente', 'perro'], 300],
  [['papas fritas'], 365], [['ensalada'], 60], [['sopa', 'caldo'], 150], [['sancocho'], 350], [['bandeja paisa'], 1100], [['tamal'], 400],
  [['ajiaco'], 450], [['chocolate'], 150], [['galleta', 'galletas'], 70], [['helado'], 200], [['torta', 'pastel', 'ponque'], 350],
  [['mantequilla'], 36], [['aceite'], 120], [['azucar'], 16], [['miel'], 60], [['nueces', 'almendras', 'mani', 'cacahuates'], 160],
  [['proteina', 'batido'], 120], [['tortilla'], 150], [['sandwich', 'sanduche'], 350], [['hotdog'], 300], [['salchicha'], 140],
  [['jamon'], 60], [['tocino', 'bacon'], 90], [['lechuga', 'tomate', 'cebolla', 'zanahoria', 'verduras', 'verdura'], 25],
  [['dona', 'donut'], 250], [['arepa de huevo'], 300], [['changua'], 180], [['calentado'], 550], [['fruta', 'frutas'], 80],
];
// Palabras de comida "general": solo se usan si no se reconoció nada más.
const GENERIC = [[['almuerzo corriente', 'almuerzo'], 650], [['desayuno'], 400], [['cena'], 500], [['merienda', 'snack'], 200]];

const NUM_WORDS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, media: 0.5, medio: 0.5 };

function compile(list) {
  const rows = [];
  list.forEach(([names, kcal]) => names.forEach((n) => rows.push({ name: norm(n), kcal })));
  return rows.sort((a, b) => b.name.length - a.name.length);
}
const FOOD_ROWS = compile(FOODS), GENERIC_ROWS = compile(GENERIC);

function matchRows(text, rows) {
  let rest = ' ' + text + ' ';
  const found = [];
  for (const r of rows) {
    const re = new RegExp('(^|\\s)(' + r.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(s|es)?(?=\\s|$)', 'g');
    let m;
    while ((m = re.exec(rest))) {
      const before = rest.slice(0, m.index).trim().split(' ');
      let qty = 1, k = before.length - 1;
      // cantidad: "2 huevos", "dos arepas", "media taza", "1.5 platos"; se admite un relleno ("2 de", "una porcion de")
      for (let hops = 0; hops < 3 && k >= 0; hops++, k--) {
        const w = before[k];
        if (/^\d+([.,]\d+)?$/.test(w)) { qty = parseFloat(w.replace(',', '.')); break; }
        if (/^\d+\/\d+$/.test(w)) { const [a, b] = w.split('/').map(Number); qty = b ? a / b : 1; break; }
        if (NUM_WORDS[w] !== undefined) { qty = NUM_WORDS[w]; break; }
        if (!['de', 'porcion', 'porciones', 'plato', 'platos', 'taza', 'tazas', 'vaso', 'vasos', 'rebanada', 'rebanadas', 'cucharada', 'cucharadas'].includes(w)) break;
      }
      qty = Math.min(Math.max(qty, 0.25), 20);
      found.push({ name: r.name, qty, kcal: Math.round(r.kcal * qty) });
      rest = rest.slice(0, m.index) + ' ' + ' '.repeat(m[0].length - 1) + rest.slice(m.index + m[0].length);
      re.lastIndex = 0;
    }
  }
  return found;
}

// "2 huevos, arepa con queso y café" -> { kcal, items }. kcal es null si no se reconoció nada.
function estimateMeal(text) {
  const t = norm(text);
  if (!t) return { kcal: null, items: [] };
  let items = matchRows(t, FOOD_ROWS);
  if (!items.length) items = matchRows(t, GENERIC_ROWS);
  if (!items.length) return { kcal: null, items: [] };
  return { kcal: items.reduce((s, i) => s + i.kcal, 0), items };
}

// ---------- Actividad: MET (equivalente metabólico) ----------
const ACTIVITIES = [
  [['saltar cuerda', 'soga'], 11], [['correr', 'trotar', 'carrera', 'running', 'trote'], 9.8], [['hiit', 'crossfit', 'funcional', 'tabata'], 8],
  [['escalar', 'escalada'], 8], [['remo', 'remar'], 7], [['futbol', 'microfutbol', 'futsal'], 7], [['tenis', 'padel'], 7],
  [['bicicleta', 'ciclismo', 'ciclar', 'spinning', 'pedalear'], 7.5], [['natacion', 'nadar'], 6], [['baloncesto', 'basquet', 'basket'], 6.5],
  [['senderismo', 'caminata larga', 'montana', 'trekking'], 6], [['baile', 'bailar', 'zumba', 'aerobicos', 'aerobicos'], 5.5],
  [['pesas', 'fuerza', 'gimnasio', 'gym', 'musculacion', 'entrenamiento'], 5], [['eliptica'], 5], [['caminadora', 'banda'], 4.5],
  [['caminata rapida', 'caminar rapido'], 4.3], [['caminar', 'caminata', 'paseo', 'pasos'], 3.5], [['pilates'], 3], [['yoga'], 2.5],
  [['estiramiento', 'estirar', 'movilidad', 'stretching'], 2.3], [['abdominales', 'plancha', 'core'], 4], [['voleibol', 'voley'], 4],
];
const ACT_ROWS = compile(ACTIVITIES);
const DEFAULT_MET = 4.5; // actividad no reconocida: esfuerzo moderado

// Minutos a partir de un número (campo "duración") o del texto ("30 minutos", "1 hora", "1h 30", "45 min").
function parseMinutes(text, number) {
  const n = Number(number);
  if (Number.isFinite(n) && n > 0) return n;
  const t = norm(text);
  let mins = 0;
  const h = /(\d+([.,]\d+)?)\s*(horas?|hrs?|h)\b/.exec(t);
  const m = /(\d+)\s*(minutos?|mins?|min|m)\b/.exec(t);
  if (h) mins += parseFloat(h[1].replace(',', '.')) * 60;
  if (m) mins += parseInt(m[1], 10);
  // Un número suelto ("3 días", "4 series") NO son minutos: sin unidad de tiempo no se inventa la duración.
  return mins > 0 ? mins : 0;
}

// kcal = MET x peso(kg) x horas. Sin peso se usa 70 kg y se avisa que es genérico.
function estimateBurn(text, minutes, weightKg) {
  const t = norm(text);
  const mins = parseMinutes(t, minutes);
  if (!mins) return { kcal: null, met: null, minutes: 0, known: false, usedWeight: null };
  const hit = matchRows(t, ACT_ROWS)[0];
  const met = hit ? (ACTIVITIES.find(([names]) => names.some((n) => norm(n) === hit.name)) || [0, DEFAULT_MET])[1] : DEFAULT_MET;
  const w = Number(weightKg) > 20 && Number(weightKg) < 400 ? Number(weightKg) : 70;
  return { kcal: Math.round(met * w * (mins / 60)), met, minutes: Math.round(mins), known: !!hit, usedWeight: w, defaultWeight: !(Number(weightKg) > 20 && Number(weightKg) < 400) };
}

module.exports = { estimateMeal, estimateBurn, parseMinutes, norm };
