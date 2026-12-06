// Entrada rápida: convierte un mensaje corto ("almuerzo 18000", "tarea llamar al banco mañana")
// en una acción. Es pura (sin red ni base de datos) para poder probarla a fondo.
const { parseMoney, localToday } = require('./dues');

const CATS = [
  ['Comida', /(almuerzo|desayuno|cena|comida|mercado|restaurante|pizza|caf[eé]|domicilio|snack|super)/],
  ['Transporte', /(taxi|uber|bus|gasolina|transporte|pasaje|metro|moto|parqueadero|peaje)/],
  ['Servicios', /(luz|agua|gas|internet|celular|plan de datos|servicio|arriendo|administraci[oó]n)/],
  ['Salud', /(medic|droguer|farmacia|doctor|cita m[eé]dica|salud|gym|gimnasio)/],
  ['Ocio', /(cine|netflix|spotify|salida|fiesta|juego|ocio|bar|concierto)/],
  ['Ropa', /(ropa|zapato|camisa|pantal[oó]n|tenis)/],
];

const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function categorize(text) {
  const t = strip(text);
  for (const [name, re] of CATS) if (re.test(t)) return name;
  return 'Otro';
}

// Busca el monto: el primer número del mensaje (admite 18000, 18.000, 18k, $ 1.200.000).
function findAmount(text) {
  const m = text.match(/\$?\s*\d[\d.,]*\s*(k|mil)?\b/i);
  if (!m) return null;
  let raw = m[0].replace(/[$\s]/g, '');
  const mult = /k$|mil$/i.test(raw) ? 1000 : 1;
  raw = raw.replace(/k$|mil$/i, '');
  const n = parseMoney(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return { value: Math.round(n * mult), text: m[0] };
}

function parseMessage(input, today = localToday()) {
  const text = clean(String(input || '').slice(0, 400));
  if (!text) return { kind: 'unknown' };
  const low = strip(text);
  const first = low.split(' ')[0].replace(/^\//, '').replace(/@.*$/, '');

  if (['start', 'ayuda', 'help', 'menu'].includes(first) && !/\d{4,}/.test(low.slice(first.length))) {
    if (first !== 'start' || low.split(' ').length === 1) return { kind: 'ayuda' };
  }
  if (first === 'start' || first === 'vincular') {
    const code = (text.split(' ')[1] || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return code ? { kind: 'vincular', code } : { kind: 'ayuda' };
  }
  if (['hoy', 'resumen'].includes(first)) return { kind: 'hoy' };
  if (['facturas', 'factura', 'vencimientos'].includes(first) && text.split(' ').length === 1) return { kind: 'facturas' };
  if (['desvincular', 'salir'].includes(first)) return { kind: 'desvincular' };

  if (first === 'tarea' || first === 'pendiente' || first === 'recordar') {
    let rest = clean(text.slice(text.indexOf(' ') + 1 || text.length));
    if (!rest || rest === text) return { kind: 'unknown', hint: 'tarea' };
    let due = null;
    if (/\b(ma[nñ]ana)\b/i.test(rest)) { due = addDays(today, 1); rest = clean(rest.replace(/\bma[nñ]ana\b/i, '')); }
    else if (/\bhoy\b/i.test(rest)) { due = today; rest = clean(rest.replace(/\bhoy\b/i, '')); }
    if (!rest) return { kind: 'unknown', hint: 'tarea' };
    return { kind: 'tarea', title: rest.slice(0, 200), due };
  }

  let type = 'gasto';
  let body = text;
  if (['ingreso', 'ingrese', 'cobre', 'gane', 'recibi'].includes(first)) { type = 'ingreso'; body = text.slice(first.length); }
  else if (['gasto', 'gaste', 'pague', 'compre'].includes(first)) { body = text.slice(first.length); }
  else if (text.startsWith('+')) { type = 'ingreso'; body = text.slice(1); }
  else if (text.startsWith('-')) { body = text.slice(1); }

  const amt = findAmount(body);
  if (!amt) return { kind: 'unknown', hint: 'monto' };
  const description = clean(body.replace(amt.text, ' ').replace(/^(de|en|por|un|una)\s+/i, '')).slice(0, 200);
  const category = type === 'ingreso' ? (/salario|sueldo|nomina/.test(strip(description)) ? 'Salario' : 'Ingreso') : categorize(description);
  return { kind: 'movimiento', type, amount: amt.value, category, description: description || null };
}

module.exports = { parseMessage, categorize, findAmount };
