// Ubicación de estadios: ayudantes de búsqueda. Fuentes con coordenadas oficiales primero (Wikidata, Wikipedia); el mapa (Overpass) y
// la ciudad quedan como respaldo en sports.js. Cada función devuelve { lat, lon } o null; los errores de red se lanzan para que quien llama los cuente.
const UA = { 'User-Agent': 'WorbitaBot/1.0 (consulta de estadios)' }

// palabras genéricas (no distinguen un estadio de otro) y «débiles» (solo desempatan)
const GENERIC = /^(stadium|stadion|stade|stadio|estadio|estadi|estadium|estadio|arena|municipal|national|nacional|de|del|la|el|los|las|di|du|des|the|fc|cf|cd|sc|park|ground|sports|sport|center|centre|campo|complex|complejo|ciudad|deportiva|football|futbol)$/
const WEAK = /^(soccer|field|fields|university|college|memorial|athletic|athletics|community|high|school|complex|stadium|centre|center|sports|sport|football|futbol|baseball|softball|pitch|park|ground|grounds)$/
// «U-M» = «um»
const vTok = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\b([a-z])[-.&]([a-z])\b/g, '$1$2').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
const km = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lon - a.lon), h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)) }

// elige, de una lista [[nombres separados por |, tipo, lat, lon]], el sitio que mejor coincide con el nombre del estadio (y está más cerca de `near`)
function osmPick(name, list, near) {
  // «Maloney Field at Laird Q. Cagan Stadium»: se prueba el nombre completo y cada parte
  const variants = [name, ...String(name).split(/\s+(?:at|@|-|–|en)\s+|,/i)].map(x => x.trim()).filter(Boolean)
  let best = null, bestS = 0
  for (const [names, type, lat, lon] of list || []) {
    const cands = String(names).split('|').map(vTok)
    for (const v of variants) {
      const all = vTok(v).filter(w => !GENERIC.test(w) || WEAK.test(w)), strong = all.filter(w => !WEAK.test(w) && (w.length >= 3 || /^[a-z]{2}$/.test(w))), weak = [...all.filter(w => WEAK.test(w)), ...vTok(v).filter(w => /^\d+$/.test(w))]
      if (!strong.length) continue
      for (const c of cands) { const have = new Set(c)
        const sm = strong.filter(w => have.has(w)).length; if (!sm) continue
        const ratio = sm / strong.length; if (ratio < 0.5) continue
        const sc = ratio + 0.15 * weak.filter(w => have.has(w)).length + (type === 'stadium' ? 0.1 : 0) - (near ? Math.min(km({ lat, lon }, near), 30) / 300 : 0)
        if (sc > bestS) { bestS = sc; best = { lat, lon } } }
    }
  }
  return best
}

const claimCoord = c => { const v = c?.P625?.[0]?.mainsnak?.datavalue?.value; return v && Number.isFinite(+v.latitude) && Number.isFinite(+v.longitude) ? { lat: +v.latitude, lon: +v.longitude } : null }
const claimIds = (c, p) => (c?.[p] || []).filter(x => x.rank !== 'deprecated').map(x => x.mainsnak?.datavalue?.value?.id).filter(Boolean)

// fetchFn y la URL base se reciben para poder probar sin red
function finders({ fetchFn = fetch, wikidataUrl = process.env.WIKIDATA_URL || 'https://www.wikidata.org/w/api.php', isCountry = () => false } = {}) {
  const getJson = async (url, params) => { const r = await fetchFn(url + '?' + new URLSearchParams({ format: 'json', ...params }), { headers: UA, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error('consulta ' + r.status); return r.json() }
  const wd = params => getJson(wikidataUrl, params)

  // Estadio local de un EQUIPO (propiedad «estadio local» de Wikidata): sirve cuando el proveedor no trae estadio o trae un nombre raro.
  // Con `venueName` (el nombre que dio el proveedor) se exige que coincida el nombre o que quede cerca de la ciudad; sin él, solo se acepta si no hay duda.
  async function teamHomeVenue(team, { near = null, venueName = '', maxKm = 150 } = {}) {
    const country = isCountry(team), qs = country ? [team + ' national football team', 'selección de fútbol de ' + team] : [team]
    const bad = /women|femen|youth|juvenil|reserve|\bu-?\d{2}\b|\b(ii|iii)\b/i
    const found = []
    for (const q of qs) for (const lang of ['es', 'en']) {
      const sr = await wd({ action: 'wbsearchentities', search: q, language: lang, uselang: lang, type: 'item', limit: '8' })
      const cands = (sr.search || []).filter(x => /football|fútbol|futbol|soccer|selección|national team|club/i.test(x.description || '') && !bad.test((x.description || '') + ' ' + (x.label || '')))
      if (!cands.length) continue
      const ents = await wd({ action: 'wbgetentities', ids: cands.map(x => x.id).join('|'), props: 'claims' })
      for (const c of cands) for (const vid of claimIds(ents.entities?.[c.id]?.claims, 'P115')) if (!found.some(f => f.vid === vid)) found.push({ team: c.id, vid })
      if (found.length) break
    }
    if (!found.length) return null
    const ve = await wd({ action: 'wbgetentities', ids: found.map(f => f.vid).join('|'), props: 'claims|labels|aliases', languages: 'es|en' })
    const venues = found.map(f => { const e = ve.entities?.[f.vid], pt = claimCoord(e?.claims); if (!pt) return null
      const names = [...Object.values(e.labels || {}).map(l => l.value), ...Object.values(e.aliases || {}).flat().map(a => a.value)]
      return { ...pt, names: names.join('|') } }).filter(Boolean)
    if (!venues.length) return null
    // con nombre del proveedor: coincide el nombre, o es el estadio de ese equipo y queda a menos de 25 km de la ciudad indicada
    if (venueName) {
      const byName = osmPick(venueName, venues.map(v => [v.names, 'stadium', v.lat, v.lon]), near)
      if (byName) return byName
      const close = near ? venues.filter(v => km(v, near) <= 25).sort((a, b) => km(a, near) - km(b, near))[0] : null
      return close ? { lat: close.lat, lon: close.lon } : null
    }
    // sin nombre: el más cercano a la ciudad (hasta maxKm); sin ciudad, solo si hay un único estadio posible
    if (near) { const s = venues.sort((a, b) => km(a, near) - km(b, near))[0]; return km(s, near) <= maxKm ? { lat: s.lat, lon: s.lon } : null }
    return venues.length === 1 ? { lat: venues[0].lat, lon: venues[0].lon } : null
  }

  // Artículos de Wikipedia (español e inglés) con coordenadas: búsqueda por texto, más tolerante con el nombre que la de Wikidata
  async function wikipediaVenue(name, { near = null, city = '', maxKm = 80 } = {}) {
    for (const lang of ['es', 'en']) {
      const d = await getJson(`https://${lang}.wikipedia.org/w/api.php`, { action: 'query', generator: 'search', gsrsearch: (name + ' ' + (city || '')).trim(), gsrlimit: '6', prop: 'coordinates', colimit: '6' })
      const list = Object.values(d.query?.pages || {}).filter(p => p.coordinates?.[0] && Number.isFinite(+p.coordinates[0].lat)).map(p => [p.title, 'stadium', +p.coordinates[0].lat, +p.coordinates[0].lon])
      const h = osmPick(name, list, near)
      if (h && (!near || km(h, near) <= maxKm)) return h
    }
    return null
  }
  return { teamHomeVenue, wikipediaVenue }
}

module.exports = { GENERIC, WEAK, vTok, norm, km, osmPick, finders }
