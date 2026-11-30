// Temas visuales del catálogo. Cada tema cambia tipografía, fondos, bordes, tarjetas y botones (el CSS vive en shop.css bajo
// body.shop[data-theme="…"]); el color de marca del negocio y el del precio se mantienen. Clásico y Minimal son gratis;
// los demás requieren la función "themes" del plan (Admin → Planes).
const THEMES = {
  clasico: { name: 'Clásico', desc: 'Limpio y equilibrado. Funciona para cualquier negocio.', free: true, p: { bg: '#ffffff', card: '#ffffff', ink: '#0b1220', line: '#e5e7eb', font: 'Poppins, system-ui, sans-serif', r: 14, price: '#dc2626' } },
  minimal: { name: 'Minimal', desc: 'Sin sombras, bordes finos y mucho aire.', free: true, p: { bg: '#ffffff', card: '#ffffff', ink: '#111827', line: '#d1d5db', font: 'Poppins, system-ui, sans-serif', r: 4, price: '#111827' } },
  luxury: { name: 'Luxury', desc: 'Negro profundo con detalles dorados. Joyería, barberías premium, restaurantes y boutiques.', free: false, p: { bg: '#0c0c0e', card: '#18181c', ink: '#f4efe6', line: '#18181c', font: 'Poppins, system-ui, sans-serif', r: 16, price: '#d4b06a' } },
  glass: { name: 'Glass', desc: 'Cristal esmerilado sobre un fondo con degradado de tu color. Moderno y ligero.', free: false, p: { bg: 'linear-gradient(135deg,#dbeafe,#fce7f3)', card: 'rgba(255,255,255,.72)', ink: '#1e293b', line: 'rgba(255,255,255,.8)', font: 'Poppins, system-ui, sans-serif', r: 16, price: '#e11d48' } },
  oscuro: { name: 'Oscuro', desc: 'Fondo oscuro con acentos de tu color. Barberías, tecnología y vida nocturna.', free: false, p: { bg: '#0b1220', card: '#121a2b', ink: '#f1f5f9', line: '#1f2a44', font: 'Poppins, system-ui, sans-serif', r: 12, price: '#ef4444' } },
  vivo: { name: 'Vivo', desc: 'Redondeado y alegre, con fondo tintado. Uñas, ropa, mascotas y heladerías.', free: false, p: { bg: '#fff7fb', card: '#ffffff', ink: '#1f1033', line: '#f3d9ea', font: 'Poppins, system-ui, sans-serif', r: 24, price: '#e11d74' } },
};
const ORDER = ['clasico', 'minimal', 'luxury', 'glass', 'oscuro', 'vivo'];
const has = (id) => Object.prototype.hasOwnProperty.call(THEMES, id);
const HEX = /^#[0-9a-fA-F]{6}$/;
// Tema que realmente se aplica: si el negocio perdió la función (cambió de plan), vuelve a Clásico sin borrar su elección.
const effective = (shop, canThemes) => { const id = has(shop.theme) ? shop.theme : 'clasico'; return THEMES[id].free || canThemes ? id : 'clasico'; };
const priceColor = (shop, canThemes) => canThemes && HEX.test(shop.price_color || '') ? shop.price_color : '';
const HERO = { dark: 'Oscuro', vivid: 'Color vivo', light: 'Claro' };
// Colores listos para escoger como color de marca (variedad sin tener que buscar el código).
const SWATCHES = ['#7c3aed', '#6366f1', '#2563eb', '#0ea5e9', '#0d9488', '#16a34a', '#84cc16', '#eab308', '#f97316', '#ef4444', '#e11d74', '#a21caf', '#78350f', '#111827'];
const COVER = { normal: 'Normal', slim: 'Baja', none: 'Sin portada' };
module.exports = { THEMES, ORDER, has, HEX, effective, priceColor, COVER, HERO, SWATCHES };
