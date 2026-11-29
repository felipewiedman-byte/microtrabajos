// Temas visuales del catálogo. Cada tema cambia tipografía, fondos, bordes, tarjetas y botones (el CSS vive en shop.css bajo
// body.shop[data-theme="…"]); el color de marca del negocio y el del precio se mantienen. Clásico y Minimal son gratis;
// los demás requieren la función "themes" del plan (Admin → Planes).
const THEMES = {
  clasico: { name: 'Clásico', desc: 'Limpio y equilibrado. Funciona para cualquier negocio.', free: true, p: { bg: '#ffffff', card: '#ffffff', ink: '#0b1220', line: '#e5e7eb', font: 'system-ui, sans-serif', r: 14, price: '#dc2626' } },
  minimal: { name: 'Minimal', desc: 'Sin sombras, bordes finos y mucho aire.', free: true, p: { bg: '#ffffff', card: '#ffffff', ink: '#111827', line: '#d1d5db', font: 'system-ui, sans-serif', r: 4, price: '#111827' } },
  elegante: { name: 'Elegante', desc: 'Títulos con serif y fondo cálido. Ideal para spa, joyería y restaurantes.', free: false, p: { bg: '#faf7f2', card: '#fffdf9', ink: '#2a2118', line: '#e6dccd', font: 'Georgia, serif', r: 3, price: '#8a5a1f' } },
  oscuro: { name: 'Oscuro', desc: 'Fondo oscuro con acentos de tu color. Barberías, tecnología y vida nocturna.', free: false, p: { bg: '#0b1220', card: '#121a2b', ink: '#f1f5f9', line: '#1f2a44', font: 'system-ui, sans-serif', r: 12, price: '#ef4444' } },
  vivo: { name: 'Vivo', desc: 'Redondeado y alegre, con fondo tintado. Uñas, ropa, mascotas y heladerías.', free: false, p: { bg: '#fff7fb', card: '#ffffff', ink: '#1f1033', line: '#f3d9ea', font: 'ui-rounded, "Segoe UI", system-ui, sans-serif', r: 24, price: '#e11d74' } },
};
const ORDER = ['clasico', 'minimal', 'elegante', 'oscuro', 'vivo'];
const has = (id) => Object.prototype.hasOwnProperty.call(THEMES, id);
const HEX = /^#[0-9a-fA-F]{6}$/;
// Tema que realmente se aplica: si el negocio perdió la función (cambió de plan), vuelve a Clásico sin borrar su elección.
const effective = (shop, canThemes) => { const id = has(shop.theme) ? shop.theme : 'clasico'; return THEMES[id].free || canThemes ? id : 'clasico'; };
const priceColor = (shop, canThemes) => canThemes && HEX.test(shop.price_color || '') ? shop.price_color : '';
const COVER = { normal: 'Normal', slim: 'Baja', none: 'Sin portada' };
module.exports = { THEMES, ORDER, has, HEX, effective, priceColor, COVER };
