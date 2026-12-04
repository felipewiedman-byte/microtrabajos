import RULES from '../server/cat-rules.json'
// Las mismas reglas que aplica el servidor (server/cat-rules.json): aquí solo sirven para avisar antes de enviar.
export const PUB_CATS = Object.entries(RULES).map(([id, r]) => [id, r.label])
export const catRule = cat => RULES[cat] || { title: 3, text: 0, hint: 'Cuéntalo en pocas palabras' }
// lo que todavía falta para poder publicar (lista de frases cortas)
export function missing(cat, { title, text, hasMedia, when }) {
  const r = catRule(cat), t = title.trim().length, x = text.trim().length, out = []
  if (t < r.title) out.push(`título (${t}/${r.title})`)
  if (r.text && x < r.text) out.push(`descripción (${x}/${r.text})`)
  if (r.media && !hasMedia) out.push('foto o video')
  if (r.mediaOrText && !hasMedia && x < r.mediaOrText) out.push(`foto o descripción (${x}/${r.mediaOrText})`)
  if (r.when && !when) out.push('fecha y hora')
  return out
}
// «datetime-local» («2026-12-05T20:00») → milisegundos, o null
export const whenMs = v => { const n = v ? new Date(v).getTime() : NaN; return Number.isFinite(n) ? n : null }
// mínimo para el selector de fecha: ahora, en hora local
export const nowLocal = () => { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16) }
export const whenTxt = ms => new Date(ms).toLocaleString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
