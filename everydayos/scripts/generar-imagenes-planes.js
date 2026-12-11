'use strict';
// Genera una ilustración SVG por plan en public/img/planes/<clave>.svg (sin internet ni CDN).
// Uso: node scripts/generar-imagenes-planes.js
const fs = require('fs');
const path = require('path');
const packs = require('../lib/packs');
const meta = require('../lib/storemeta');

const ICONS = {
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M9.500 10v8M14.500 10v8M19 10v8M3 20h18"/>',
  plane: '<path d="M3 12l18-8-7 17-3-7-8-2z"/>',
  suitcase: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5a1.500 1.500 0 011.500-1.500h3A1.500 1.500 0 0115 5v2M3 13h18"/>',
  box: '<path d="M3 7.500L12 3l9 4.500v9L12 21l-9-4.500v-9zM3 7.500L12 12l9-4.500M12 12v9"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9z"/>',
  cart: '<circle cx="9" cy="20" r="1.500"/><circle cx="18" cy="20" r="1.500"/><path d="M2 3h3l2.500 12h11L21 7H6"/>',
  utensils: '<path d="M7 3v7a2 2 0 002 2v9M9 3v6M5 3v6M17 3c-1.500 2-2 4-2 7a2 2 0 002 2v9"/>',
  pot: '<path d="M4 10h16v6a4 4 0 01-4 4H8a4 4 0 01-4-4v-6zM2 10h20M9 6c0-1.500 1-1.500 1-3M14 6c0-1.500 1-1.500 1-3"/>',
  moon: '<path d="M20 14.500A8.500 8.500 0 119.500 4 7 7 0 0020 14.500z"/>',
  chat: '<path d="M4 5h16a1 1 0 011 1v10a1 1 0 01-1 1h-8l-5 4v-4H4a1 1 0 01-1-1V6a1 1 0 011-1z"/>',
  handshake: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.500 8.500l-2 5-5 2 2-5 5-2z"/>',
  tools: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900L7 7M17 17l2.100 2.100M19.100 4.900L17 7M7 17l-2.100 2.100"/>',
  dumbbell: '<path d="M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12"/>',
  heart: '<path d="M12 21s-7-4.400-9.500-8.500C.800 9 2 5 6 5c2 0 3.500 1.200 4 2 .5-.8 2-2 4-2 4 0 5.200 4 3.500 7.500C19 16.600 12 21 12 21z"/>',
  flame: '<path d="M12 3c3 4 6 7 6 10.500a6 6 0 01-12 0C6 10 9 7 12 3z"/>',
  book: '<path d="M4 5.500A2.500 2.500 0 016.500 3H12v16H6.500A2.500 2.500 0 004 16.500v-11zM20 5.500A2.500 2.500 0 0017.500 3H12v16h5.500a2.500 2.500 0 012.500 2.500v-16z"/>',
  coins: '<circle cx="12" cy="12" r="9"/><path d="M14.500 9c-.5-1-1.500-1.500-2.500-1.500-1.500 0-2.500.8-2.500 2s1 1.800 2.500 2 2.500.8 2.500 2-1 2-2.500 2c-1 0-2-.5-2.500-1.500M12 6v1.500M12 16.500V18"/>',
  chart: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="M9 11l3 3 8-8M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2h9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  phone: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>',
  family: '<circle cx="8" cy="7" r="3"/><circle cx="17" cy="9" r="2.200"/><path d="M2 20c0-3.300 2.700-6 6-6s6 2.700 6 6M14.500 20c0-2.300 1.500-4.500 4-4.500s3 1.500 3 4.500"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.6.5 1 1.200 1 2.100h5c0-.9.400-1.600 1-2.100A6 6 0 0012 3z"/>',
  pen: '<path d="M4 20l1-4L17 4l3 3L8 19l-4 1z"/>',
  leaf: '<path d="M5 19C5 9 11 4 20 4c0 9-5 15-15 15zM5 19l7-7"/>',
  bed: '<path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 00-3-3h-8v6"/><circle cx="6.500" cy="11" r="1.500"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6l8-3z"/>',
};
// Palabra clave en la clave del plan -> icono (la primera que coincida gana).
const RULES = [
  [/tarjeta/, 'card'], [/banco|negocia/, 'handshake'], [/deuda|credito|historial/, 'bank'],
  [/mudanza/, 'box'], [/viaje|escapada|maleta/, 'suitcase'], [/familia|hogar|pareja/, 'family'],
  [/casa|limpie|orden|cocina-un/, 'home'], [/mercado|compras|hormiga/, 'cart'], [/cena/, 'moon'], [/desayuno|menu|dieta/, 'utensils'], [/calorias|quema/, 'flame'],
  [/whatsapp|ingles|idioma/, 'chat'], [/cliente|emprender|negocio|empleo/, 'handshake'], [/proyecto/, 'tools'], [/rueda|vida/, 'compass'], [/meta|plan-anual|objetiv/, 'target'],
  [/fuerza|hiit|espalda|estir|correr|camin|ejercicio|plancha/, 'dumbbell'], [/corazon|salud|digest|energia/, 'heart'], [/vista|detox|pantalla/, 'eye'], [/sueno|dormir/, 'bed'],
  [/estudi|lectura|leer|aprend|curso/, 'book'], [/enfoque|foco|manana|productiv/, 'sun'], [/habito|agua|gratitud/, 'check'],
  [/presupuesto|ahorro|reto|fondo|alcancia|plancha-fin|503020|ingresos|auditoria/, 'coins'],
];
const SECTION_TYPE = { Ahorro: 'finanzas', Deudas: 'finanzas', Finanzas: 'finanzas', Fitness: 'fitness', 'Hábitos': 'habitos', Aprendizaje: 'estudios', 'Alimentación': 'nutricion', 'Familia y hogar': 'hogar', Proyectos: 'trabajo', Viajes: 'viajes', Objetivos: 'objetivos' };
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

function svg(pk) {
  const m = meta[pk.type] || meta[SECTION_TYPE[pk.section]] || meta.otro;
  const icon = ICONS[(RULES.find((r) => r[0].test(pk.key)) || [0, { Ahorro: 'coins', Deudas: 'bank', Finanzas: 'coins', Fitness: 'dumbbell', 'Hábitos': 'check', Aprendizaje: 'book', 'Alimentación': 'utensils', 'Familia y hogar': 'home', Proyectos: 'tools', Viajes: 'suitcase', Objetivos: 'target' }[pk.section] || 'check'])[1]];
  const h = hash(pk.key), a = h % 360, r1 = 50 + (h >> 3) % 60, r2 = 40 + (h >> 7) % 70;
  const x1 = 250 + (h >> 5) % 130, y1 = 20 + (h >> 9) % 80, x2 = 20 + (h >> 11) % 140, y2 = 150 + (h >> 13) % 70;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${pk.title.replace(/[<&"]/g, '')}">
<defs><linearGradient id="g" gradientTransform="rotate(${a % 60 + 110})"><stop offset="0" stop-color="${m.c1}"/><stop offset="1" stop-color="${m.c2}"/></linearGradient>
<pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="#fff" stroke-opacity=".09"/></pattern></defs>
<rect width="400" height="240" fill="url(#g)"/><rect width="400" height="240" fill="url(#p)"/>
<circle cx="${x1}" cy="${y1}" r="${r1}" fill="#fff" fill-opacity=".10"/><circle cx="${x2}" cy="${y2}" r="${r2}" fill="#fff" fill-opacity=".08"/>
<circle cx="200" cy="92" r="58" fill="#fff" fill-opacity=".16"/>
<g transform="translate(154 46) scale(3.800)" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icon}</g></svg>
`;
}

const dir = path.join(__dirname, '..', 'public', 'img', 'planes');
fs.mkdirSync(dir, { recursive: true });
packs.PACKS.forEach((pk) => fs.writeFileSync(path.join(dir, pk.key + '.svg'), svg(pk)));
console.log(packs.PACKS.length + ' imágenes en public/img/planes');
