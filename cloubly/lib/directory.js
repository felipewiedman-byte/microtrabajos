// Directorio público: lista los negocios activos por país, ciudad y rubro. Incluye las tiendas de demostración
// (marcadas is_demo=1) para que el directorio nunca se vea vacío; la vista las etiqueta como "Demo".
// El directorio es gratuito a propósito (es el imán de usuarios); no filtra por plan como el sitemap.
const { all } = require('./db');
const Countries = require('./countries');
const Tpl = require('./templates');
const S = require('./shop');
const Rv = require('./reviews');

const BASE = "FROM shops s JOIN users u ON u.id=s.user_id WHERE s.status='active' AND u.status='active'";

function citySlug(city) { return S.slugify(city); }

// Países con al menos un negocio, con el total y ordenados por cantidad.
function countries() {
  const rows = all(`SELECT country, COUNT(*) n ${BASE} AND country<>'' GROUP BY country`);
  return rows.map((r) => ({ code: r.country, name: (Countries.get(r.country) || {}).name || r.country, n: r.n }))
    .filter((c) => c.name).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

// Rubros con negocios, en todo el directorio o dentro de un país. Mantiene el orden editorial de Tpl.ORDER.
function sectors(country) {
  const rows = all(`SELECT sector, COUNT(*) n ${BASE} AND sector<>'' ${country ? 'AND country=?' : ''} GROUP BY sector`, ...(country ? [country] : []));
  const n = Object.fromEntries(rows.map((r) => [r.sector, r.n]));
  return Tpl.ORDER.filter((id) => n[id]).map((id) => ({ id, name: Tpl.L(Tpl.T[id].name, 'es'), icon: Tpl.ICON[id], n: n[id] }));
}

// Igual que sectors(), pero siempre devuelve las categorías completas (aunque tengan 0 negocios): así el directorio
// se ve como un directorio real desde el primer día, no solo lo que ya tiene contenido.
function sectorsAll(country) {
  const rows = all(`SELECT sector, COUNT(*) n ${BASE} AND sector<>'' ${country ? 'AND country=?' : ''} GROUP BY sector`, ...(country ? [country] : []));
  const n = Object.fromEntries(rows.map((r) => [r.sector, r.n]));
  return Tpl.ORDER.map((id) => ({ id, name: Tpl.L(Tpl.T[id].name, 'es'), icon: Tpl.ICON[id], n: n[id] || 0 }));
}

// Ciudades con negocios dentro de un país. Varias grafías de la misma ciudad ("Bogotá"/"bogota") se agrupan por su slug;
// se muestra la grafía más usada.
function cities(country) {
  const rows = all(`SELECT city, COUNT(*) n ${BASE} AND country=? AND city<>'' GROUP BY city`, country);
  const by = new Map();
  for (const r of rows) {
    const slug = citySlug(r.city); if (!slug) continue;
    const e = by.get(slug) || { slug, name: r.city, n: 0, best: 0 };
    e.n += r.n; if (r.n > e.best) { e.best = r.n; e.name = r.city; }
    by.set(slug, e);
  }
  return [...by.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

// Negocios de un país, opcionalmente filtrados por ciudad (su slug) y/o rubro. Trae la reseña resumida de cada uno.
function shops(country, { city, sector } = {}) {
  const rows = all(`SELECT s.id, s.slug, s.name, s.tagline, s.city, s.address, s.whatsapp, s.sector, s.logo, s.cover, s.color, s.lang, s.lat, s.lng, s.is_demo
    ${BASE} AND country=? ${sector ? 'AND sector=?' : ''} ORDER BY s.id DESC`, ...(sector ? [country, sector] : [country]));
  const filtered = city ? rows.filter((s) => citySlug(s.city) === city) : rows;
  return filtered.map((s) => ({ ...s, rv: Rv.summary(s.id) }));
}

// Búsqueda libre: por texto (nombre del negocio, su frase corta, o el nombre de su rubro en es/en/pt) y, si se da,
// una ciudad (coincide por slug, acentos y mayúsculas aparte). Sin país: busca en todo el directorio.
function search(q, cityText) {
  const text = String(q || '').trim().toLowerCase();
  const citySl = cityText ? citySlug(cityText) : '';
  const rows = all(`SELECT s.id, s.slug, s.name, s.tagline, s.city, s.address, s.whatsapp, s.country, s.sector, s.logo, s.cover, s.color, s.lang, s.lat, s.lng, s.is_demo
    ${BASE} ORDER BY s.id DESC LIMIT 500`);
  const bySector = (id) => Tpl.has(id) ? [Tpl.L(Tpl.T[id].name, 'es'), Tpl.L(Tpl.T[id].name, 'en'), Tpl.L(Tpl.T[id].name, 'pt')].join(' ').toLowerCase() : '';
  const matches = rows.filter((s) => {
    if (citySl && citySlug(s.city) !== citySl) return false;
    if (!text) return true;
    return (s.name + ' ' + s.tagline + ' ' + bySector(s.sector)).toLowerCase().includes(text);
  });
  return matches.map((s) => ({ ...s, rv: Rv.summary(s.id) }));
}

module.exports = { citySlug, countries, sectors, sectorsAll, cities, shops, search };
