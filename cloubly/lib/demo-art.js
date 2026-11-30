// Ilustraciones planas para las tiendas de demostración: se dibujan con los mismos iconos de línea de la plataforma
// (sin fotos ni emojis) y se guardan como WebP. Sirven de imagen de ejemplo hasta que el negocio sube las suyas.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ICONS } = require('./icons');
const { DATA_DIR } = require('./db');

let sharp = null; try { sharp = require('sharp'); } catch { /* sin sharp no hay ilustraciones: la demo muestra el icono gris */ }
const UP = path.join(DATA_DIR, 'uploads');

function hsl(hex, dh = 0, s = null, l = null) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, sat = 0; const lig = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; sat = lig > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return `hsl(${Math.round((h + dh + 360) % 360)} ${Math.round((s ?? sat) * 100)}% ${Math.round((l ?? lig) * 100)}%)`;
}
const glyph = (name, size, x, y, color, w = 1.6) => `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.box}</g>`;
const save = async (svg, w, h) => {
  const name = crypto.randomBytes(14).toString('hex') + '.webp';
  await sharp(Buffer.from(svg)).resize(w, h).webp({ quality: 82 }).toFile(path.join(UP, name));
  return name;
};

// Imagen de producto o servicio: fondo degradado suave, tarjeta blanca y el icono grande en el color de la marca.
async function product(color, icon, variant = 0) {
  if (!sharp) return null;
  const a = hsl(color, variant * 14, .55, .93), b = hsl(color, variant * 14 + 22, .5, .84), fg = hsl(color, variant * 14, null, .30);
  return save(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <filter id="s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#0b1220" flood-opacity=".14"/></filter></defs>
    <rect width="600" height="600" fill="url(#g)"/><circle cx="90" cy="100" r="140" fill="#fff" opacity=".35"/><circle cx="540" cy="520" r="170" fill="#fff" opacity=".28"/>
    <rect x="150" y="150" width="300" height="300" rx="72" fill="#fff" filter="url(#s)"/>${glyph(icon, 160, 220, 220, fg, 1.5)}</svg>`, 600, 600);
}
// Portada ancha con iconos grandes de fondo.
async function cover(color, icon) {
  if (!sharp) return null;
  const a = hsl(color, 0, null, .34), b = hsl(color, 24, null, .20);
  return save(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="400" viewBox="0 0 1600 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="1600" height="400" fill="url(#g)"/>${glyph(icon, 360, 1080, 20, '#fff', .9).replace('fill="none"', 'fill="none" opacity=".16"')}${glyph(icon, 220, 760, 190, '#fff', .9).replace('fill="none"', 'fill="none" opacity=".10"')}${glyph(icon, 260, 120, 110, '#fff', .9).replace('fill="none"', 'fill="none" opacity=".12"')}</svg>`, 1600, 400);
}
async function logo(color, icon) {
  if (!sharp) return null;
  return save(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect width="256" height="256" fill="${hsl(color, 0, null, .32)}"/>${glyph(icon, 130, 63, 63, '#fff', 1.7)}</svg>`, 256, 256);
}
const exists = (name) => !!name && fs.existsSync(path.join(UP, name));
module.exports = { exists, product, cover, logo, available: () => !!sharp };
