'use strict';
// Captura rápida: convierte una frase escrita como se habla ("almuerzo 18 mil", "ayer taxi 12.500",
// "me pagaron 2 millones") en un movimiento con monto, tipo, categoría, descripción y fecha.
// Lógica pura (sin base de datos): se prueba sola. Si algo no se entiende, la pantalla pide confirmar antes de guardar.

const D = require('./dates');
const { norm } = require('./health');

const MULT = { mil: 1e3, k: 1e3, luca: 1e3, lucas: 1e3, millon: 1e6, millones: 1e6, palo: 1e6, palos: 1e6 };
// Número con o sin separadores de miles, con símbolo $ y multiplicador opcional.
const AMOUNT_RE = /(\$\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)\s*(millones|mill[oó]n|mil|k|lucas?|palos?)?(?![\p{L}\d])/giu;
const DATE_NUM_RE = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/;
const DATE_WORDS = [
  [/\b(ante\s?ayer|antier|antes de ayer)\b/i, -2],
  [/\bayer\b/i, -1],
  [/\bhoy\b/i, 0],
];
const MONTHLY_RE = /\b(todos los meses|cada mes|mensual(?:mente)?|fijo)\b/i;
const AGO_RE = /\bhace\s+(\d{1,2})\s+d[ií]as?\b/i;

const INCOME_RE = /\b(ingreso|ingres[eé]|recib[ií]|cobr[eé]|me pagaron|me pag[oó]|me consignaron|me depositaron|me giraron|salario|sueldo|n[oó]mina|quincena|vend[ií]|gan[eé]|honorarios|comisi[oó]n|reembolso|bono)\b/i;

// [categoría, palabras que la identifican]. El orden decide en caso de empate.
const EXPENSE_CATS = [
  ['Mercado', ['mercado', 'supermercado', 'super', 'exito', 'd1', 'ara', 'olimpica', 'jumbo', 'carulla', 'verduras', 'frutas', 'plaza', 'tienda']],
  ['Comida', ['almuerzo', 'desayuno', 'cena', 'comida', 'restaurante', 'cafe', 'tinto', 'domicilio', 'rappi', 'pizza', 'hamburguesa', 'empanada', 'snack', 'helado', 'antojo', 'onces', 'cerveza', 'bar', 'pan']],
  ['Transporte', ['taxi', 'uber', 'didi', 'indriver', 'cabify', 'bus', 'metro', 'transmilenio', 'gasolina', 'tanque', 'peaje', 'parqueadero', 'pasaje', 'moto']],
  ['Salud', ['medico', 'doctor', 'drogueria', 'farmacia', 'droga', 'medicina', 'medicamentos', 'examen', 'odontologo', 'dentista', 'eps', 'cita', 'gimnasio', 'gym']],
  ['Arriendo', ['arriendo', 'alquiler', 'administracion']],
  ['Servicios', ['luz', 'agua', 'gas', 'internet', 'celular', 'energia', 'telefono', 'recibo', 'factura']],
  ['Entretenimiento', ['cine', 'netflix', 'spotify', 'disney', 'youtube', 'streaming', 'juego', 'concierto', 'fiesta', 'salida', 'paseo', 'viaje']],
  ['Educación', ['curso', 'universidad', 'colegio', 'matricula', 'libro', 'libros', 'clase', 'clases', 'pension']],
  ['Ropa', ['ropa', 'camisa', 'zapatos', 'tenis', 'pantalon', 'vestido', 'chaqueta']],
  ['Mascotas', ['perro', 'gato', 'veterinario', 'mascota', 'concentrado']],
  ['Hogar', ['aseo', 'mueble', 'reparacion', 'plomero', 'electrodomestico', 'decoracion', 'ferreteria']],
  ['Regalos', ['regalo', 'cumpleanos']],
];
const INCOME_CATS = [
  ['Salario', ['salario', 'sueldo', 'nomina', 'quincena']],
  ['Ventas', ['vendi', 'venta', 'ventas', 'cliente']],
];
const CATEGORIES = { gasto: EXPENSE_CATS.map((c) => c[0]).concat('Otros'), ingreso: INCOME_CATS.map((c) => c[0]).concat('Otros ingresos') };

function pickCategory(textNorm, list, fallback) {
  const words = new Set();
  textNorm.split(' ').forEach((w) => { words.add(w); if (w.length > 3) { words.add(w.replace(/s$/, '')); words.add(w.replace(/es$/, '')); } }); // plurales: cafes -> cafe
  for (const [cat, keys] of list) if (keys.some((k) => (k.includes(' ') ? textNorm.includes(k) : words.has(k)))) return { category: cat, guessed: false };
  return { category: fallback, guessed: true };
}

function parseAmount(raw) {
  let s = String(raw).replace(/[^\d.,]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  return parseFloat(s);
}

/**
 * parseQuick(texto, hoy) -> { ok:true, type, amount, category, description, date, guessed } | { ok:false, error }
 * guessed: la categoría no se reconoció (la pantalla la resalta para que el usuario la elija).
 */
function parseQuick(input, today) {
  const original = String(input || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (original.length < 2) return { ok: false, error: 'Escribe algo como: almuerzo 18 mil' };
  let rest = original;
  let date = today, removed = [];
  const monthly = MONTHLY_RE.test(rest);
  if (monthly) rest = rest.replace(MONTHLY_RE, ' ');

  // Fecha: palabras ("ayer", "hace 3 días") o dd/mm. Se quita del texto para no confundirla con el monto.
  const ago = AGO_RE.exec(rest);
  if (ago) { date = D.addDays(today, -Number(ago[1])); removed.push(ago[0]); rest = rest.replace(ago[0], ' '); }
  else {
    const hit = DATE_WORDS.find(([re]) => re.test(rest));
    if (hit) { date = D.addDays(today, hit[1]); const m = hit[0].exec(rest)[0]; removed.push(m); rest = rest.replace(m, ' '); }
    else {
      const m = DATE_NUM_RE.exec(rest);
      if (m) {
        const day = Number(m[1]), mon = Number(m[2]);
        let year = m[3] ? Number(m[3]) : Number(today.slice(0, 4));
        if (year < 100) year += 2000;
        const iso = `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const real = new Date(iso + 'T00:00:00Z');
        if (day >= 1 && mon >= 1 && mon <= 12 && !Number.isNaN(real.getTime()) && real.getUTCDate() === day && iso <= today) { date = iso; rest = rest.replace(m[0], ' '); }
      }
    }
  }

  // Monto: se prefiere el que lleva "$", "mil", "k" o "millones"; si no, el mayor ("2 cafés 8000" -> 8000).
  const cands = [];
  let m;
  AMOUNT_RE.lastIndex = 0;
  while ((m = AMOUNT_RE.exec(rest))) {
    let v = parseAmount(m[2]);
    const unit = m[3] ? norm(m[3]) : '';
    if (unit) v *= MULT[unit] || MULT[unit.replace(/s$/, '')] || 1;
    if (Number.isFinite(v) && v >= 1 && v <= 9999999999) cands.push({ v: Math.round(v * 100) / 100, strong: !!(m[1] || unit), text: m[0] });
  }
  if (!cands.length) return { ok: false, error: 'No encontré el valor. Escribe, por ejemplo: almuerzo 18 mil' };
  const pool = cands.some((c) => c.strong) ? cands.filter((c) => c.strong) : cands;
  const best = pool.reduce((a, b) => (b.v > a.v ? b : a));
  rest = rest.replace(best.text, ' ');

  const type = INCOME_RE.test(original) ? 'ingreso' : 'gasto';
  const tn = norm(original.replace(best.text, ' ').replace(MONTHLY_RE, ' '));
  const { category, guessed } = type === 'ingreso' ? pickCategory(tn, INCOME_CATS, 'Otros ingresos') : pickCategory(tn, EXPENSE_CATS, 'Otros');

  // Descripción: lo que queda, sin muletillas del inicio ("gasté", "pagué", "en", "de").
  let desc = rest.replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '');
  for (let i = 0; i < 3; i++) desc = desc.replace(/^(gast[eé]|pagu[eé]|compr[eé]|recib[ií]|cobr[eé]|me pagaron|en|de|por|un|una|el|la)\s+/i, '');
  desc = desc.replace(/\s+(en|de|por)$/i, '').trim();
  if (desc) desc = desc.charAt(0).toUpperCase() + desc.slice(1);
  return { ok: true, type, amount: best.v, category, description: (desc || category).slice(0, 255), date, guessed, monthly };
}

module.exports = { parseQuick, CATEGORIES, pickCategory, EXPENSE_CATS, INCOME_CATS };
