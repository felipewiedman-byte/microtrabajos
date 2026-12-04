// Prueba cada fuente de ubicación de estadios con datos reales.  Uso:
//   node probar-estadio.js "Estadio Marcelo Tinoco" "Danlí" "Real España"
// (nombre del estadio, ciudad y equipo local; la ciudad y el equipo son opcionales). Muestra qué coordenadas da cada fuente y un enlace al mapa para comprobarlas.
const { finders } = require('./venues')
const [name = '', city = '', home = ''] = process.argv.slice(2)
if (!name && !home) { console.log('Uso: node probar-estadio.js "Estadio" "Ciudad" "Equipo local"'); process.exit(1) }
const F = finders()
const show = (fuente, r) => console.log(`${fuente.padEnd(22)} ${r ? `${r.lat}, ${r.lon}  https://www.google.com/maps?q=${r.lat},${r.lon}` : '— sin resultado'}`)
const run = async (fuente, fn) => { try { show(fuente, await fn()) } catch (e) { console.log(`${fuente.padEnd(22)} ERROR de red: ${e.message}`) } }
;(async () => {
  if (name) await run('Wikipedia', () => F.wikipediaVenue(name, { city }))
  if (home) await run('Wikidata (equipo)', () => F.teamHomeVenue(home, { venueName: name }))
})()
