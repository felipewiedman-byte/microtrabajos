// Calidad de las publicaciones: reglas por categoría (server/cat-rules.json, las mismas que ve el formulario) y filtros de texto.
// El servidor es quien decide; el formulario solo avisa antes para no hacer perder tiempo.
const RULES = require('./cat-rules.json')

const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim()

// devuelve el mensaje de error o null si la publicación está bien
function check({ cat, title, text, hasMedia, startsAt, now }) {
  const r = RULES[cat], t = String(title || '').trim(), x = String(text || '').trim()
  if (t.length < (r ? r.title : 3)) return `El título es muy corto: escribe al menos ${r ? r.title : 3} caracteres.`
  if (r) {
    if (r.text && x.length < r.text) return `Cuenta un poco más: la descripción necesita al menos ${r.text} caracteres (${r.hint.toLowerCase()}).`
    if (r.media && !hasMedia) return 'Esta categoría necesita una foto o un video.'
    if (r.mediaOrText && !hasMedia && x.length < r.mediaOrText) return `Añade una foto o cuenta un poco más (mínimo ${r.mediaOrText} caracteres).`
    if (r.when) {
      if (!Number.isFinite(startsAt) || startsAt < now - 30 * 60e3 || startsAt > now + 180 * 864e5) return 'Elige cuándo es: una fecha y hora que no haya pasado y que sea de los próximos 6 meses.'
    }
  }
  const letters = t.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '')
  if (letters.length >= 8 && letters === letters.toUpperCase()) return 'Escribe el título normal, sin todo en MAYÚSCULAS.'
  if ((t.match(/[!¡?¿]/g) || []).length > 4) return 'Demasiados signos de exclamación o interrogación en el título.'
  if (/^(https?:\/\/|www\.)\S+$/i.test(t)) return 'El título no puede ser solo un enlace.'
  if (!/[a-zñ]{3}/.test(plain(t))) return 'El título necesita palabras, no solo números o símbolos.'
  const words = plain(t + ' ' + x).split(' ').filter(Boolean)
  if (words.length >= 6 && new Set(words).size / words.length < 0.4) return 'El texto parece repetitivo. Cuéntalo con más detalle.'
  if (x && plain(x) === plain(t)) return 'La descripción repite el título. Añade qué, dónde y cuándo.'
  return null
}

module.exports = { RULES, check, plain }
