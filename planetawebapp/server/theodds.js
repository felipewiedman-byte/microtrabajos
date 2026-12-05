// Cuotas de varias casas (The Odds API): mejor cuota 1X2 / ganador por partido y deporte.
// La llave se pone en el admin (Integraciones → The Odds API). Gasta créditos: ver MINUTES y MAXKEYS.
const BASE = 'https://api.the-odds-api.com/v4'
const MINUTES = 720, MAXKEYS = 8, DAILY = 15   // 1 región = 1 crédito: refresco cada 12 h, máx. 8 competiciones y 15 créditos al día (≈450 al mes)
// liga de ESPN → clave de The Odds API
const SOCCER = { 'eng.1': 'soccer_epl', 'eng.2': 'soccer_efl_champ', 'esp.1': 'soccer_spain_la_liga', 'esp.2': 'soccer_spain_segunda_division', 'ita.1': 'soccer_italy_serie_a', 'ita.2': 'soccer_italy_serie_b', 'ger.1': 'soccer_germany_bundesliga', 'ger.2': 'soccer_germany_bundesliga2', 'fra.1': 'soccer_france_ligue_one', 'fra.2': 'soccer_france_ligue_two', 'ned.1': 'soccer_netherlands_eredivisie', 'por.1': 'soccer_portugal_primeira_liga', 'bel.1': 'soccer_belgium_first_div', 'tur.1': 'soccer_turkey_super_league', 'sco.1': 'soccer_spl', 'mex.1': 'soccer_mexico_ligamx', 'usa.1': 'soccer_usa_mls', 'arg.1': 'soccer_argentina_primera_division', 'bra.1': 'soccer_brazil_campeonato', 'chi.1': 'soccer_chile_campeonato', 'uefa.champions': 'soccer_uefa_champs_league', 'uefa.europa': 'soccer_uefa_europa_league', 'uefa.europa.conf': 'soccer_uefa_europa_conference_league', 'conmebol.libertadores': 'soccer_conmebol_copa_libertadores', 'conmebol.sudamericana': 'soccer_conmebol_copa_sudamericana' }
const OTHER = { baloncesto: ['basketball_nba', 'basketball_wnba', 'basketball_ncaab', 'basketball_euroleague'], hockey: ['icehockey_nhl'], beisbol: ['baseball_mlb'], 'futbol-americano': ['americanfootball_nfl', 'americanfootball_ncaaf'], nfl: ['americanfootball_nfl'], mma: ['mma_mixed_martial_arts'] }
const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\b(fc|cf|sc|ac|cd|club|de|the|afc|ud|sd|fk|sk)\b/g, '').replace(/[^a-z0-9]/g, '')
const same = (a, b) => { a = norm(a); b = norm(b); return !!a && !!b && (a === b || (a.length > 3 && b.includes(a)) || (b.length > 3 && a.includes(b))) }

module.exports = ({ db, secret }) => {
  const cache = new Map()   // clave → { t, ev: [] }
  let active = null, activeT = 0
  const key = () => secret('theoddsapi', 'key')
  const get = async path => { const r = await fetch(BASE + path + (path.includes('?') ? '&' : '?') + 'apiKey=' + encodeURIComponent(key()), { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('odds ' + r.status); return r.json() }
  const keysFor = rows => {
    const ks = new Set()
    for (const r of rows) {
      const sp = r.sport || 'futbol'
      if (sp === 'futbol') { if (SOCCER[r.slug]) ks.add(SOCCER[r.slug]) } else if (sp === 'tenis') ks.add('tennis')
      else for (const k of OTHER[sp] || []) ks.add(k)
    }
    return [...ks]
  }
  const pri = (rows, ks) => { const c = {}; for (const r of rows) for (const k of keysFor([r])) c[k] = (c[k] || 0) + 1; return ks.sort((a, b) => (c[b] || 0) - (c[a] || 0)) }
  const today = () => new Date().toISOString().slice(0, 10)
  function spend() {   // tope diario guardado en la base: no se pasa aunque se reinicie el servidor
    let u = { d: today(), n: 0 }
    try { const r = db.prepare("SELECT value FROM settings WHERE key = 'oddsUse'").get(); if (r) { const j = JSON.parse(r.value); if (j.d === u.d) u = j } } catch {}
    if (u.n >= DAILY) return false
    u.n++; try { db.prepare("INSERT INTO settings (key, value) VALUES ('oddsUse', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(u)) } catch {}
    return true
  }
  async function activeKeys() {   // la lista de deportes no gasta créditos
    if (active && Date.now() - activeT < 6 * 3600e3) return active
    const l = await get('/sports'); active = new Set(l.filter(x => x.active).map(x => x.key)); activeT = Date.now(); return active
  }
  async function load(k) {
    const c = cache.get(k); if (c && Date.now() - c.t < MINUTES * 60e3) return c.ev
    if (!spend()) return c?.ev || []
    let ev = []
    try { ev = await get(`/sports/${k}/odds?regions=eu&markets=h2h&oddsFormat=decimal`) } catch { ev = c?.ev || [] }
    cache.set(k, { t: Date.now(), ev }); return ev
  }
  // devuelve { h, d, a, bk:{h,d,a}, n } con la mejor cuota de cada resultado entre las casas
  function best(e) {
    const o = { h: 0, d: 0, a: 0 }, bk = {}, books = new Set()
    for (const b of e.bookmakers || []) { const m = (b.markets || []).find(x => x.key === 'h2h'); if (!m) continue; books.add(b.key)
      for (const x of m.outcomes || []) { const w = same(x.name, e.home_team) ? 'h' : same(x.name, e.away_team) ? 'a' : /draw|empate/i.test(x.name) ? 'd' : ''; if (w && x.price > o[w]) { o[w] = x.price; bk[w] = b.title } } }
    return o.h && o.a ? { h: +o.h.toFixed(2), d: o.d ? +o.d.toFixed(2) : null, a: +o.a.toFixed(2), bk, n: books.size, prov: 'varias casas' } : null
  }
  async function forRows(rows) {   // rows: filas de match_archive no terminadas
    if (!key()) return {}
    let ks = pri(rows, keysFor(rows)).slice(0, MAXKEYS), avail
    try { avail = await activeKeys() } catch { return {} }
    const evs = []
    for (const k of ks) {
      if (k === 'tennis') { for (const t of [...avail].filter(x => x.startsWith('tennis_')).slice(0, 2)) evs.push(...await load(t)); continue }
      if (avail.has(k)) evs.push(...await load(k))
    }
    const out = {}
    for (const r of rows) {
      const ok = (e, h, a) => same(e.home_team, h) && same(e.away_team, a) && Math.abs(Date.parse(e.commence_time) - r.kickoff) < 12 * 3600e3
      let e = evs.find(x => ok(x, r.home, r.away)), sw = false
      if (!e) { e = evs.find(x => ok(x, r.away, r.home)); sw = !!e }
      const b = e && best(e); if (!b) continue
      out[Math.abs(r.id)] = sw ? { ...b, h: b.a, a: b.h, bk: { h: b.bk.a, d: b.bk.d, a: b.bk.h } } : b
    }
    return out
  }
  return { has: () => !!key(), forRows, _test: { best, same, keysFor } }
}
