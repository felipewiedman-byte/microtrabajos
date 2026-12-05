// Archivo y portal de resultados: cada partido que pasa por la web se guarda y queda como página propia (permanente), fuera del mapa.
//   /partidos                 hoy: en vivo, resultados y próximos, agrupados por liga
//   /partidos/AAAA-MM-DD      todos los partidos de ese día
//   /ligas                    todas las ligas, por región
//   /liga/eng.1               tabla de posiciones y resultados de esa liga
//   /partido/e123-equipo-vs-equipo   marcador, goles, tarjetas, estadísticas, alineaciones y tabla (e = ESPN, s = SportAPI)
// HTML generado en el servidor (rápido, sin JavaScript, bueno para buscadores). Todo texto externo se escapa.
const ESPN = require('./espn')
// ligas y torneos en español: slug → [nombre, región]
const LG = {
  'eng.1': ['Premier League', 'Europa'], 'esp.1': ['LaLiga', 'Europa'], 'ita.1': ['Serie A', 'Europa'], 'ger.1': ['Bundesliga', 'Europa'], 'fra.1': ['Ligue 1', 'Europa'], 'por.1': ['Primeira Liga', 'Europa'], 'ned.1': ['Eredivisie', 'Europa'],
  'bel.1': ['Liga de Bélgica', 'Europa'], 'tur.1': ['Superliga de Turquía', 'Europa'], 'sco.1': ['Premiership de Escocia', 'Europa'], 'rus.1': ['Liga de Rusia', 'Europa'], 'gre.1': ['Superliga de Grecia', 'Europa'],
  'col.1': ['Liga BetPlay', 'Sudamérica'], 'arg.1': ['Liga Profesional Argentina', 'Sudamérica'], 'bra.1': ['Brasileirão Serie A', 'Sudamérica'], 'chi.1': ['Primera División de Chile', 'Sudamérica'], 'per.1': ['Liga 1 de Perú', 'Sudamérica'],
  'uru.1': ['Primera División de Uruguay', 'Sudamérica'], 'ecu.1': ['LigaPro de Ecuador', 'Sudamérica'], 'par.1': ['Primera División de Paraguay', 'Sudamérica'], 'bol.1': ['Liga de Bolivia', 'Sudamérica'], 'ven.1': ['Liga FUTVE de Venezuela', 'Sudamérica'],
  'mex.1': ['Liga MX', 'Norte y Centroamérica'], 'usa.1': ['MLS', 'Norte y Centroamérica'], 'sau.1': ['Liga Profesional Saudí', 'Asia y Oceanía'], 'jpn.1': ['J1 League', 'Asia y Oceanía'], 'kor.1': ['K League 1', 'Asia y Oceanía'], 'chn.1': ['Superliga China', 'Asia y Oceanía'], 'aus.1': ['A-League', 'Asia y Oceanía'],
  'uefa.champions': ['UEFA Champions League', 'Torneos de clubes'], 'uefa.europa': ['UEFA Europa League', 'Torneos de clubes'], 'uefa.europa.conf': ['UEFA Conference League', 'Torneos de clubes'], 'uefa.super_cup': ['Supercopa de la UEFA', 'Torneos de clubes'],
  'conmebol.libertadores': ['Copa Libertadores', 'Torneos de clubes'], 'conmebol.sudamericana': ['Copa Sudamericana', 'Torneos de clubes'], 'concacaf.champions': ['Concacaf Champions Cup', 'Torneos de clubes'], 'caf.champions': ['CAF Champions League', 'Torneos de clubes'], 'afc.champions': ['AFC Champions League', 'Torneos de clubes'],
  'fifa.world': ['Copa Mundial de la FIFA', 'Selecciones'], 'fifa.friendly': ['Amistosos internacionales', 'Selecciones'], 'fifa.worldq.conmebol': ['Eliminatorias Sudamericanas', 'Selecciones'], 'fifa.worldq.uefa': ['Eliminatorias UEFA', 'Selecciones'], 'fifa.worldq.concacaf': ['Eliminatorias Concacaf', 'Selecciones'],
  'fifa.worldq.afc': ['Eliminatorias Asiáticas', 'Selecciones'], 'fifa.worldq.caf': ['Eliminatorias Africanas', 'Selecciones'], 'uefa.nations': ['UEFA Nations League', 'Selecciones'], 'concacaf.nations.league': ['Concacaf Nations League', 'Selecciones'], 'concacaf.gold': ['Copa Oro', 'Selecciones'],
  'caf.nations': ['Copa Africana de Naciones', 'Selecciones'], 'caf.nations_qual': ['Clasificatorias Copa Africana', 'Selecciones'], 'afc.asian.cup': ['Copa Asiática', 'Selecciones'], 'conmebol.america': ['Copa América', 'Selecciones'], 'uefa.euro': ['Eurocopa', 'Selecciones'], 'club.friendly': ['Amistosos de clubes', 'Torneos de clubes']
}
const REGION_BY_PREFIX = { eng: 'Europa', esp: 'Europa', ita: 'Europa', ger: 'Europa', fra: 'Europa', por: 'Europa', ned: 'Europa', bel: 'Europa', tur: 'Europa', sco: 'Europa', rus: 'Europa', gre: 'Europa', aut: 'Europa', sui: 'Europa', den: 'Europa', swe: 'Europa', nor: 'Europa', pol: 'Europa', ukr: 'Europa', cro: 'Europa', cze: 'Europa', srb: 'Europa', rou: 'Europa', hun: 'Europa',
  col: 'Sudamérica', arg: 'Sudamérica', bra: 'Sudamérica', chi: 'Sudamérica', per: 'Sudamérica', uru: 'Sudamérica', ecu: 'Sudamérica', par: 'Sudamérica', bol: 'Sudamérica', ven: 'Sudamérica', mex: 'Norte y Centroamérica', usa: 'Norte y Centroamérica', can: 'Norte y Centroamérica', crc: 'Norte y Centroamérica', gua: 'Norte y Centroamérica', hon: 'Norte y Centroamérica', slv: 'Norte y Centroamérica',
  sau: 'Asia y Oceanía', jpn: 'Asia y Oceanía', kor: 'Asia y Oceanía', chn: 'Asia y Oceanía', aus: 'Asia y Oceanía', ind: 'Asia y Oceanía', idn: 'Asia y Oceanía', afc: 'Asia y Oceanía', caf: 'África', rsa: 'África', egy: 'África', mar: 'África', fifa: 'Selecciones', uefa: 'Europa', conmebol: 'Sudamérica', concacaf: 'Norte y Centroamérica', club: 'Torneos de clubes' }
// países en español (solo para mostrar; los nombres originales se guardan tal cual)
const TEAM_ES = { Brazil: 'Brasil', Argentina: 'Argentina', Spain: 'España', Germany: 'Alemania', France: 'Francia', England: 'Inglaterra', Italy: 'Italia', Portugal: 'Portugal', Netherlands: 'Países Bajos', Belgium: 'Bélgica', Croatia: 'Croacia', Switzerland: 'Suiza', Denmark: 'Dinamarca', Sweden: 'Suecia', Norway: 'Noruega', Poland: 'Polonia', Austria: 'Austria', Turkey: 'Turquía', Greece: 'Grecia', Scotland: 'Escocia', Wales: 'Gales', Ireland: 'Irlanda', 'Northern Ireland': 'Irlanda del Norte', Ukraine: 'Ucrania', Russia: 'Rusia', Serbia: 'Serbia', Hungary: 'Hungría', 'Czech Republic': 'Rep. Checa', Czechia: 'Rep. Checa', Romania: 'Rumanía', Slovakia: 'Eslovaquia', Slovenia: 'Eslovenia', Iceland: 'Islandia', Finland: 'Finlandia',
  Mexico: 'México', 'United States': 'Estados Unidos', USA: 'Estados Unidos', Canada: 'Canadá', 'Costa Rica': 'Costa Rica', Panama: 'Panamá', Honduras: 'Honduras', Jamaica: 'Jamaica', 'El Salvador': 'El Salvador', Guatemala: 'Guatemala', Haiti: 'Haití', Cuba: 'Cuba', Colombia: 'Colombia', Uruguay: 'Uruguay', Chile: 'Chile', Peru: 'Perú', Ecuador: 'Ecuador', Paraguay: 'Paraguay', Bolivia: 'Bolivia', Venezuela: 'Venezuela',
  Japan: 'Japón', 'South Korea': 'Corea del Sur', 'Korea Republic': 'Corea del Sur', China: 'China', Australia: 'Australia', 'New Zealand': 'Nueva Zelanda', 'Saudi Arabia': 'Arabia Saudita', Iran: 'Irán', Iraq: 'Irak', Qatar: 'Catar', 'United Arab Emirates': 'Emiratos Árabes', Jordan: 'Jordania', Lebanon: 'Líbano', Palestine: 'Palestina', Syria: 'Siria', Oman: 'Omán', Kuwait: 'Kuwait', Bahrain: 'Baréin', Yemen: 'Yemen', Thailand: 'Tailandia', Vietnam: 'Vietnam', Malaysia: 'Malasia', Singapore: 'Singapur', Indonesia: 'Indonesia', India: 'India', Uzbekistan: 'Uzbekistán', Kyrgyzstan: 'Kirguistán', 'Kyrgyz Republic': 'Kirguistán', Tajikistan: 'Tayikistán', Brunei: 'Brunéi', Bangladesh: 'Bangladés', Pakistan: 'Pakistán',
  Morocco: 'Marruecos', Egypt: 'Egipto', Algeria: 'Argelia', Tunisia: 'Túnez', Nigeria: 'Nigeria', Ghana: 'Ghana', Senegal: 'Senegal', Cameroon: 'Camerún', 'Ivory Coast': 'Costa de Marfil', 'South Africa': 'Sudáfrica', Zambia: 'Zambia', Malawi: 'Malaui', Lesotho: 'Lesoto', Gabon: 'Gabón', Burundi: 'Burundi', Ethiopia: 'Etiopía', Mozambique: 'Mozambique', Tanzania: 'Tanzania', 'South Sudan': 'Sudán del Sur', Kenya: 'Kenia', Uganda: 'Uganda', Angola: 'Angola', Namibia: 'Namibia', Botswana: 'Botsuana', Zimbabwe: 'Zimbabue', Tahiti: 'Tahití', 'Cook Islands': 'Islas Cook' }
const LABEL_ES = { 'FG%': 'Tiros de campo (%)', 'FG': 'Tiros de campo', '3PT': 'Triples', '3PT%': 'Triples (%)', 'FT': 'Tiros libres', 'FT%': 'Tiros libres (%)', 'Rebounds': 'Rebotes', 'Offensive Rebounds': 'Rebotes ofensivos', 'Defensive Rebounds': 'Rebotes defensivos', 'Turnovers': 'Pérdidas', 'Steals': 'Robos', 'Blocks': 'Bloqueos', 'Points in Paint': 'Puntos en la pintura', 'Fast Break Points': 'Puntos de contraataque', 'Largest Lead': 'Mayor ventaja', 'Team Turnovers': 'Pérdidas del equipo', 'Total Turnovers': 'Pérdidas totales', 'Technical Fouls': 'Faltas técnicas', 'Shots on Goal': 'Tiros a puerta', 'Power Play': 'Superioridad', 'Hits': 'Golpes', 'Faceoff Win %': 'Salidas ganadas (%)', 'Penalty Minutes': 'Minutos de castigo', 'Giveaways': 'Pérdidas del disco', 'Takeaways': 'Recuperaciones', 'Total Yards': 'Yardas totales', 'Passing Yards': 'Yardas por pase', 'Rushing Yards': 'Yardas por tierra', 'First Downs': 'Primeros intentos', 'Third Down Efficiency': 'Tercer intento', 'Sacks': 'Capturas', 'Penalties': 'Penales', 'Fumbles Lost': 'Balones perdidos', 'Runs': 'Carreras', 'Errors': 'Errores', 'Aces': 'Aces', 'Double Faults': 'Dobles faltas', '1st Serve %': 'Primer servicio (%)', 'Break Points Won': 'Puntos de quiebre ganados', 'Total Points Won': 'Puntos totales ganados', 'Winners': 'Golpes ganadores', 'Unforced Errors': 'Errores no forzados', 'Significant Strikes': 'Golpes significativos', 'Takedowns': 'Derribos', 'Knockdowns': 'Caídas', 'Submission Attempts': 'Intentos de sumisión', 'On Target %': 'Tiros a puerta (%)', 'Penalty Goals': 'Goles de penal', 'Penalty Kicks Taken': 'Penales cobrados', 'Cross %': 'Centros precisos (%)', 'Crosses': 'Centros', 'Accurate Crosses': 'Centros precisos', 'Long Balls %': 'Pelotas largas (%)', 'Long Balls': 'Pelotas largas', 'Accurate Long Balls': 'Pelotas largas precisas', 'Tackle %': 'Entradas ganadas (%)', 'Tackles': 'Entradas', 'Effective Tackles': 'Entradas efectivas', 'Interceptions': 'Intercepciones', 'Clearances': 'Despejes', 'Effective Clearances': 'Despejes efectivos', 'Shot Assists': 'Pases de tiro', 'Goals': 'Goles', 'Assists': 'Asistencias', 'Fouls': 'Faltas', 'Corner Kicks': 'Córners', 'Won Corners': 'Córners', 'Possession': 'Posesión', 'Shots': 'Tiros', 'Shots on Target': 'Tiros a puerta', 'Saves': 'Atajadas', 'Offsides': 'Fuera de lugar', 'Yellow Cards': 'Tarjetas amarillas', 'Red Cards': 'Tarjetas rojas', 'Pass Completion %': 'Pases completos (%)', 'Passes': 'Pases', 'Total Passes': 'Pases', 'Blocked Shots': 'Tiros bloqueados', 'Shot Blocks': 'Tiros bloqueados', 'Duels Won': 'Duelos ganados', 'Aerials Won': 'Duelos aéreos ganados', 'Big Chances': 'Ocasiones claras', 'Chances Created': 'Ocasiones creadas', 'Dribbles': 'Regates', 'Throw Ins': 'Saques de banda', 'Goal Kicks': 'Saques de meta', 'Expected Goals': 'Goles esperados', 'xG': 'Goles esperados' }
const SP = {
  baloncesto: { es: 'Baloncesto', lg: [['basketball', 'nba', 'NBA'], ['basketball', 'wnba', 'WNBA'], ['basketball', 'mens-college-basketball', 'NCAA Baloncesto']] },
  beisbol: { es: 'Béisbol', lg: [['baseball', 'mlb', 'MLB']] },
  hockey: { es: 'Hockey', lg: [['hockey', 'nhl', 'NHL']] },
  nfl: { es: 'Fútbol americano', lg: [['football', 'nfl', 'NFL'], ['football', 'college-football', 'NCAA Fútbol americano']] },
  tenis: { es: 'Tenis', lg: [['tennis', 'atp', 'ATP'], ['tennis', 'wta', 'WTA']] },
  mma: { es: 'MMA', lg: [['mma', 'ufc', 'UFC']] }
}
const SPN = { futbol: ['Fútbol', '#2fb59a'], baloncesto: ['Baloncesto', '#f59e0b'], beisbol: ['Béisbol', '#3b82f6'], hockey: ['Hockey', '#06b6d4'], nfl: ['NFL', '#b45309'], tenis: ['Tenis', '#84cc16'], mma: ['MMA', '#ef4444'] }
// estado en vivo de otros deportes, en español (ESPN lo manda en inglés: «3rd», «Bot 7th», «7:55 - 1st»)
const infoEs = (sport, t) => {
  let x = String(t || '').trim(); if (!x) return ''
  if (sport === 'tenis') { const m = /^(\d+)(?:st|nd|rd|th)$/.exec(x); if (m) return 'Set ' + m[1] }
  const ord = { Top: 'Alta', Bot: 'Baja', Mid: 'Mitad', End: 'Fin', Halftime: 'Descanso', Final: 'Final', Delayed: 'Demorado', Postponed: 'Aplazado', Suspended: 'Suspendido', OT: 'Prórroga' }
  x = x.replace(/(\d+)(?:st|nd|rd|th)\b/g, '$1.º').replace(/\b(Top|Bot|Mid|End|Halftime|Final|Delayed|Postponed|Suspended|OT)\b/g, w => ord[w])
  return x.slice(0, 24)
}
const STAT_ES = { possessionPct: ['Posesión (%)', 1], totalShots: ['Tiros', 2], shotsOnTarget: ['Tiros a puerta', 3], blockedShots: ['Tiros bloqueados', 9], wonCorners: ['Córners', 4], foulsCommitted: ['Faltas', 5], yellowCards: ['Tarjetas amarillas', 6], redCards: ['Tarjetas rojas', 7], offsides: ['Fuera de lugar', 8], saves: ['Atajadas', 10], totalPasses: ['Pases', 11], accuratePasses: ['Pases precisos', 12], passPct: ['Precisión de pases (%)', 13], effectiveTackles: ['Entradas efectivas', 14], totalTackles: ['Entradas', 14], interceptions: ['Intercepciones', 15], effectiveClearance: ['Despejes efectivos', 16], totalClearance: ['Despejes', 16] }

module.exports = function matches({ db, S, now, broadcast }) {
  // versión del script del portal: cambia en cada reinicio, así ni el navegador ni Cloudflare sirven una copia vieja de /portal.js
  const BUILD = Date.now().toString(36)
  db.exec(`CREATE TABLE IF NOT EXISTS match_archive (
    id INTEGER PRIMARY KEY, mkey TEXT UNIQUE, day TEXT NOT NULL, kickoff INTEGER NOT NULL, status TEXT,
    league TEXT, slug TEXT, country TEXT, venue TEXT, city TEXT, home TEXT, away TEXT, hl TEXT, al TEXT,
    gh INTEGER, ga INTEGER, el INTEGER, ev TEXT, updated INTEGER);
    CREATE INDEX IF NOT EXISTS match_archive_day ON match_archive(day, kickoff);
    CREATE INDEX IF NOT EXISTS match_archive_slug ON match_archive(slug, kickoff);
    CREATE INDEX IF NOT EXISTS match_archive_ko ON match_archive(kickoff);`)
  for (const c of ['eid INTEGER', 'detail TEXT', 'fetched INTEGER', "sport TEXT DEFAULT 'futbol'", 'info TEXT']) { try { db.exec('ALTER TABLE match_archive ADD COLUMN ' + c) } catch { /* ya existe */ } }
  try { db.exec('CREATE INDEX IF NOT EXISTS match_archive_sport_day ON match_archive(sport, day); CREATE INDEX IF NOT EXISTS match_archive_home ON match_archive(home, kickoff); CREATE INDEX IF NOT EXISTS match_archive_away ON match_archive(away, kickoff); CREATE INDEX IF NOT EXISTS match_archive_eid ON match_archive(eid); CREATE INDEX IF NOT EXISTS match_archive_status ON match_archive(status, kickoff); CREATE INDEX IF NOT EXISTS match_archive_venue ON match_archive(venue)') } catch { /* sin la columna todavía */ }
  // las listas no necesitan el «detalle» (alineaciones y estadísticas, puede pesar decenas de KB por partido): solo se lee al abrir un partido
  const COLS = 'id, mkey, day, kickoff, status, league, slug, country, venue, city, home, away, hl, al, gh, ga, el, ev, updated, sport, info, eid'
  const LIVE = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT', 'SUSP'], DONE = ['FT', 'AET', 'PEN', 'AWD', 'WO']
  const tz = () => S().dailyTZ || 'America/Bogota'
  const dayOf = ms => new Date(ms).toLocaleDateString('en-CA', { timeZone: tz() })
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const img = u => { u = String(u || ''); const f = /^https:\/\/media\.api-sports\.io\/football\/(players|teams)\/(\d+)\.png$/.exec(u); if (f) return '/fp/' + f[1][0] + '/' + f[2]; const e = /^https:\/\/a\.espncdn\.com\/i\/headshots\/soccer\/players\/full\/(\d+)\.png$/.exec(u); if (e) return '/fp/e/' + e[1]; return /^(https:\/\/|\/uploads\/[a-f0-9]{24}\.(png|jpg|webp)$)/.test(u) ? u : '' }
  const slugify = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
  const tn = n => { const x = String(n || ''); if (TEAM_ES[x]) return TEAM_ES[x]; const m = /^(.+?)( (?:W|U\d{2}|Women))$/.exec(x); return m && TEAM_ES[m[1]] ? TEAM_ES[m[1]] + m[2] : x }
  const lgName = r => (LG[r.slug] && LG[r.slug][0]) || r.league || 'Otros partidos'
  const lgRegion = slug => (LG[slug] && LG[slug][1]) || REGION_BY_PREFIX[String(slug).split('.')[0]] || 'Otras ligas'
  const matchUrl = r => `/partido/${r.id < 0 ? 'e' + -r.id : 's' + r.id}-${slugify(r.home + ' vs ' + r.away)}`
  const hhmm = ms => new Date(ms).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz() })
  const longDay = day => { const t = new Date(day + 'T12:00:00Z').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); return t.charAt(0).toUpperCase() + t.slice(1) }
  // posicionamiento en Google: título y descripción pensados para lo que la gente busca, y datos estructurados completos del partido
  const seoOf = (r, fut) => {
    const L = lgName(r), a = tn(r.home), b = tn(r.away), sc = r.gh == null ? '' : `${r.gh}-${r.ga}`, ven = r.venue ? `, estadio ${r.venue}` : ''
    if (isLive(r)) return { t: `${a} ${sc} ${b} EN VIVO · ${L}`, d: `${a} ${sc} ${b} en vivo (${L}): marcador minuto a minuto${fut ? ', goles, tarjetas' : ''} y estadísticas. ${longDay(r.day).toLowerCase()}.` }
    if (isDone(r)) return { t: `${a} ${sc} ${b}: resultado${fut ? ', goles y estadísticas' : ' y estadísticas'} · ${L}`, d: `Resultado final ${a} ${sc} ${b} (${L}), ${longDay(r.day).toLowerCase()}. ${fut ? 'Goles, tarjetas, alineaciones y estadísticas del partido.' : 'Marcador y estadísticas del partido.'}` }
    return { t: `${a} vs ${b}: hora, alineaciones y cara a cara · ${L}`, d: `${a} vs ${b} (${L}), ${longDay(r.day).toLowerCase()}${ven}. Hora del partido, alineaciones, últimos partidos y cara a cara.` }
  }
  const ldOf = (r, ld = {}) => {
    const L = lgName(r), a = tn(r.home), b = tn(r.away), cfg = SP[r.sport] || {}, url = '__ORIGIN__' + matchUrl(r)
    Object.assign(ld, { '@context': 'https://schema.org', '@type': 'SportsEvent', name: `${a} vs ${b}`, url, startDate: new Date(r.kickoff).toISOString(), sport: cfg.es || 'Fútbol', inLanguage: 'es', description: seoOf(r, !r.sport || r.sport === 'futbol').d,
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', eventStatus: r.status === 'PST' ? 'https://schema.org/EventPostponed' : ['CANC', 'ABD'].includes(r.status) ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
      homeTeam: { '@type': 'SportsTeam', name: a }, awayTeam: { '@type': 'SportsTeam', name: b }, competitor: [{ '@type': 'SportsTeam', name: a }, { '@type': 'SportsTeam', name: b }] })
    ld.location = { '@type': 'Place', name: r.venue || L, address: r.city || r.country || r.venue || L }
    if (r.slug) ld.superEvent = { '@type': 'SportsEvent', name: L }
    const bc = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Partidos', item: '__ORIGIN__/partidos' }, ...(r.slug ? [{ '@type': 'ListItem', position: 2, name: L, item: '__ORIGIN__/liga/' + r.slug }] : []), { '@type': 'ListItem', position: r.slug ? 3 : 2, name: `${a} vs ${b}`, item: url }] }
    return `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script><script type="application/ld+json">${JSON.stringify(bc).replace(/</g, '\\u003c')}</script>`
  }

  // ---- guardar ----
  const up = db.prepare(`INSERT INTO match_archive (id, mkey, day, kickoff, status, league, slug, country, venue, city, home, away, hl, al, gh, ga, el, ev, updated, eid)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(mkey) DO UPDATE SET status = excluded.status, league = CASE WHEN excluded.league != '' THEN excluded.league ELSE match_archive.league END,
      slug = CASE WHEN excluded.slug != '' THEN excluded.slug ELSE match_archive.slug END, country = CASE WHEN excluded.country != '' THEN excluded.country ELSE match_archive.country END,
      venue = CASE WHEN excluded.venue != '' THEN excluded.venue ELSE match_archive.venue END, city = CASE WHEN excluded.city != '' THEN excluded.city ELSE match_archive.city END,
      hl = CASE WHEN excluded.hl != '' THEN excluded.hl ELSE match_archive.hl END, al = CASE WHEN excluded.al != '' THEN excluded.al ELSE match_archive.al END,
      gh = excluded.gh, ga = excluded.ga, el = excluded.el, ev = CASE WHEN length(excluded.ev) > 2 THEN excluded.ev ELSE match_archive.ev END,
      eid = COALESCE(excluded.eid, match_archive.eid), kickoff = excluded.kickoff, day = excluded.day, updated = excluded.updated`)
  // f = partido en el formato interno de la web; mkey = día + equipos (así el mismo partido de ESPN y de SportAPI es un solo registro)
  // ESPN guarda el escudo de cada equipo en una dirección fija por número de equipo (si no existe, el navegador lo cambia por las iniciales)
  const espnLogo = (f, t) => f.fixture.id < 0 && /^\d{1,8}$/.test(String(t?.id || '')) ? `https://a.espncdn.com/i/teamlogos/soccer/500/${t.id}.png` : ''
  // marcador en vivo: cuando cambia el marcador, el minuto o el estado se avisa al instante (mensaje de ~100 bytes) y el navegador solo cambia esos números
  const qOldS = db.prepare('SELECT status, gh, ga, el FROM match_archive WHERE mkey = ?')
  const pushScore = (id, old, gh, ga, st, el) => {
    if (!broadcast || !old) return
    if (old.gh === gh && old.ga === ga && old.status === st && (old.el ?? null) === (el ?? null)) return
    broadcast({ type: 'score', id, gh, ga, st, el, ch: old.status !== st ? 1 : 0 })
  }
  function save(f, mkey) {
    if (S().partidosOn === false) return
    const ko = f.fixture.timestamp * 1000, g = f.goals || {}
    const ev = JSON.stringify((f.events || []).slice(-60).map(e => ({ t: e.time?.elapsed || 0, x: e.time?.extra || 0, type: e.type || '', d: e.detail || '', team: e.team?.name || '', p: e.player?.name || '', a: e.assist?.name || '' })))
    const oldS = qOldS.get(mkey)
    up.run(f.fixture.id, mkey, dayOf(ko), ko, f.fixture.status?.short || '', String(f.league?.name === 'Fútbol' ? '' : f.league?.name || ''), String(f.league?.slug || ''), String(f.league?.country || ''),
      String(f.fixture.venue?.name || ''), String(f.fixture.venue?.city || ''), f.teams.home.name, f.teams.away.name, img(f.teams.home.logo || f.teams.home.src || espnLogo(f, f.teams.home)), img(f.teams.away.logo || f.teams.away.src || espnLogo(f, f.teams.away)), g.home ?? null, g.away ?? null, f.fixture.status?.elapsed ?? null, ev, now(), f.fixture.id < 0 ? -f.fixture.id : null)
    pushScore(f.fixture.id, oldS, g.home ?? null, g.away ?? null, f.fixture.status?.short || '', f.fixture.status?.elapsed ?? null)
  }
  // un partido que quedó «en juego» sin que llegara el dato final (el proveedor dejó de mandarlo) se da por terminado
  function finalizeOld() { db.prepare(`UPDATE match_archive SET status = 'FT' WHERE status IN (${LIVE.map(() => '?').join(',')}) AND kickoff < ?`).run(...LIVE, now() - 5 * 3600e3) }
  // ligas importantes (las del catálogo y las principales de ESPN): su página se conserva más tiempo; el resto, menos. De cada partido borrado queda una nota mínima para llevar el enlace viejo a su liga (no un error 404).
  const IMP = [...new Set([...Object.keys(LG), ...ESPN.TOP])]
  db.exec('CREATE TABLE IF NOT EXISTS match_gone (id INTEGER PRIMARY KEY, slug TEXT, sport TEXT, day TEXT)')
  function purgeOld() {
    const clamp = v => Math.max(7, Math.min(3650, Math.round(+v) || 0)), d1 = clamp(S().archiveDays) || 40, d2 = Math.max(d1, clamp(S().archiveDaysTop) || 365)
    const t1 = now() - d1 * 864e5, t2 = now() - d2 * 864e5, ph = IMP.map(() => '?').join(','), w = `(((kickoff < ? AND NOT (sport = 'futbol' AND slug IN (${ph}))) OR kickoff < ?) AND id NOT IN (SELECT mid FROM match_cards WHERE shared = 1))`
    db.prepare(`INSERT OR REPLACE INTO match_gone (id, slug, sport, day) SELECT id, slug, sport, day FROM match_archive WHERE ${w}`).run(t1, ...IMP, t2)
    db.prepare(`DELETE FROM match_archive WHERE ${w}`).run(t1, ...IMP, t2)
    try { db.prepare('DELETE FROM post_gone WHERE ko < ?').run(now() - 5 * 365 * 864e5) } catch { /* sin tabla */ }   // los enlaces compartidos del mapa se conservan años
    db.prepare("DELETE FROM match_gone WHERE day < ?").run(dayOf(now() - 5 * 365 * 864e5))
  }
  // al ocultar una liga o un equipo desde el panel también salen del archivo
  function hide(slugs, teamsNorm, norm) { let n = 0; for (const r of db.prepare('SELECT id, slug, home, away FROM match_archive').all()) if ((r.slug && slugs.has(r.slug)) || teamsNorm.has(norm(r.home)) || teamsNorm.has(norm(r.away))) { db.prepare('DELETE FROM match_archive WHERE id = ?').run(r.id); n++ } return n }
  setTimeout(() => { try { finalizeOld(); purgeOld() } catch { /* nada */ } }, 20e3).unref()
  setInterval(() => { try { finalizeOld(); purgeOld() } catch { /* nada */ } }, 3600e3).unref()

  // ---- estadísticas y alineaciones de un partido (ESPN): se piden al abrir la página y se guardan ----
  const detCache = new Map()
  // las visitas a páginas de partidos viejos no pueden disparar miles de consultas a ESPN: tope global por minuto
  let vWin = 0, vN = 0; const visitCall = () => { const m = Math.floor(Date.now() / 60e3); if (m !== vWin) { vWin = m; vN = 0 } return ++vN <= 40 }
  async function detail(r) {
    const eid = r.eid || (r.sport && r.sport !== 'futbol' && r.id <= -5e9 ? -r.id - 5e9 : null); if (!eid) return null
    let d = null; try { d = r.detail ? JSON.parse(r.detail) : null } catch { /* nada */ }
    const done = DONE.includes(r.status), age = now() - (r.fetched || 0)
    if (d && d.src === 'af' && (done || age < 8 * 60e3)) return d   // lo trajo API-Football: ESPN no lo pisa
    if (d && (done ? (d.stats?.length && d.rec && d.v === 2) : age < 60e3 && d.v === 2)) return d
    if (!d && done && age < 6 * 3600e3 && r.fetched) return null   // ya se intentó y ESPN no tiene datos de este partido
    const k = r.id, hit = detCache.get(k); if (hit && Date.now() - hit.t < (done ? 600e3 : 45e3)) return hit.p
    if (!visitCall()) return d   // demasiadas consultas este minuto: se muestra lo que ya hay
    const p = (async () => { try { const v = await Promise.race([(r.sport && r.sport !== 'futbol') ? ESPN.summaryPath(r.slug, eid) : ESPN.summary(r.slug, eid), new Promise((_, no) => setTimeout(() => no(new Error('tarda')), 5000))]); if (!(v.stats?.length || v.lineups?.home?.players?.length || v.lineups?.away?.players?.length) && d && d.src === 'af') return d   // ESPN sigue vacío: se conserva lo de API-Football
      db.prepare('UPDATE match_archive SET detail = ?, fetched = ? WHERE id = ?').run(JSON.stringify(v), now(), r.id); if (v.evs?.length && String(r.ev || '[]').length <= 2) db.prepare('UPDATE match_archive SET ev = ? WHERE id = ?').run(JSON.stringify(v.evs.map(e => ({ t: e.time.elapsed, x: e.time.extra, type: e.type, d: e.detail, team: e.team.name, p: e.player.name, a: '' }))), r.id); return v } catch { db.prepare('UPDATE match_archive SET fetched = ? WHERE id = ?').run(now(), r.id); return d } finally { setTimeout(() => detCache.delete(k), 30e3) } })()
    detCache.set(k, { t: Date.now(), p }); if (detCache.size > 300) detCache.delete(detCache.keys().next().value)
    return p
  }


  // ---- pronósticos con puntos: ranking y reglas ----
  const PRED = require('./pred')({ db, S, now, DONE, LIVE, detail })
  function predPage() {
    if (!PRED.on()) return null
    const av = u => `<span class="av" style="background:hsl(${(+u.hue || 160) % 360} 45% 40%)">${img(u.avatar) ? `<img src="${esc(img(u.avatar))}" alt="" loading="lazy">` : esc(String(u.name || '?').trim().slice(0, 1).toUpperCase())}</span>`
    const medal = ['#e3b341', '#9aa4ad', '#c47a3a'], table = rows => rows.length ? `<table class="tb rk2"><thead><tr><th>#</th><th class="tn">Jugador</th><th>PJ</th><th>Aciertos</th><th>Fallos</th><th>PTS</th></tr></thead><tbody>${rows.map((u, i) => `<tr${i < 3 ? ' class="top"' : ''}><td class="rk" style="${i < 3 ? 'border-left-color:' + medal[i] : ''}">${i + 1}</td><td class="tn"><div class="pl">${av(u)}<span class="pn">${esc(u.name)}<small>@${esc(u.handle)}</small></span></div></td><td>${u.n}</td><td class="okc">${u.ok}</td><td class="fc">${u.fail}</td><td class="p">${u.pts}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Todavía nadie suma puntos aquí. Pronostica un partido y sé el primero.</div>'
    const open = db.prepare("SELECT " + COLS + " FROM match_archive WHERE sport = 'futbol' AND kickoff > ? AND kickoff < ? AND status NOT IN ('FT','AET','PEN','PST','CANC','ABD','AWD','WO') ORDER BY (CASE WHEN slug IN (" + ESPN.TOP.map(() => '?').join(',') + ") THEN 0 ELSE 1 END), kickoff LIMIT 14").all(now(), now() + 36 * 3600e3, ...ESPN.TOP)
    const pts = PRED.POINTS, lb = PRED.LABEL
    const body = `<style>@media(max-width:900px){.tabs{overflow:hidden!important;display:flex!important}.tabs label{flex:1;text-align:center;padding:9px 4px;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}</style><div class="hrow"><h1>Pronósticos</h1><span class="sub">Juega con puntos: gratis, sin dinero ni premios</span></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin:0 0 12px">${[['1', 'Elige un partido', 'De la lista de abajo'], ['2', 'Pronostica antes de que empiece', 'Resultado, marcador, goles, tarjetas'], ['3', 'Suma puntos y sube', 'Compite en el ranking semanal']].map(x => `<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:#ffffff0d"><b style="flex:none;width:28px;height:28px;border-radius:50%;background:#2563eb;display:flex;align-items:center;justify-content:center">${x[0]}</b><span style="min-width:0"><b style="display:block;font-size:13px">${x[1]}</b><small style="opacity:.7">${x[2]}</small></span></div>`).join('')}</div>${S().leaguesOn === true ? '<div class="lg-banner"><div class="grow"><b>🏆 Ligas de amigos</b><span>Crea tu liga, invita con un código y compite por quién pronostica mejor. También duelos 1 contra 1.</span></div><a href="/partidos/amigos">Jugar con amigos</a></div>' : ''}
<input class="f" type="radio" name="pr" id="pr-w" checked><input class="f" type="radio" name="pr" id="pr-a"><input class="f" type="radio" name="pr" id="pr-m">
<div class="g2"><main>
<div class="box"><div class="tabs"><label for="pr-w">Ranking de la semana</label><label for="pr-a">Ranking general</label><label for="pr-m">Mis pronósticos</label></div>
<div class="rp" id="pp-w">${table(PRED.top('week'))}</div><div class="rp" id="pp-a">${table(PRED.top('all'))}</div>
<div class="rp" id="pp-m"><div id="pr-mine" class="empty">Cargando…</div></div></div>
<div class="box"><h4>Partidos para pronosticar</h4>${open.length ? open.map(x => { const cb = (u, n) => `<span style="width:26px;height:26px;border-radius:50%;background:#ffffff1a;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;overflow:hidden;flex:none">${img(u) ? `<img src="${esc(img(u))}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:contain">` : esc(String(n).slice(0, 2).toUpperCase())}</span>`; return `<a href="${esc(matchUrl(x))}" style="display:grid;grid-template-columns:64px minmax(0,1fr) auto;align-items:center;gap:10px"><span style="font-weight:700;color:#7dd3fc">${esc(hhmm(x.kickoff))}</span><span style="display:flex;align-items:center;gap:8px;min-width:0;white-space:nowrap;overflow:hidden">${cb(x.hl, tn(x.home))}<b style="overflow:hidden;text-overflow:ellipsis">${esc(tn(x.home))}</b><i style="opacity:.6;font-style:normal">vs</i><b style="overflow:hidden;text-overflow:ellipsis">${esc(tn(x.away))}</b>${cb(x.al, tn(x.away))}<small style="opacity:.7;overflow:hidden;text-overflow:ellipsis">${esc(lgName(x))}</small></span><em style="font-style:normal;padding:5px 12px;border-radius:999px;background:#2563eb;color:#fff;font-size:12px;white-space:nowrap">Pronosticar ›</em></a>` }).join('') : '<div class="empty">No hay partidos abiertos por ahora. Vuelve más tarde.</div>'}</div>
</main><aside class="side"><div class="box"><h4>Cómo se ganan puntos</h4><div class="rules">${['res', 'score', 'tg', 'tc', 'pen', 'red'].map(k => `<div><span><i class="ri ri-${k}">${require('./preview').ic({ res: 'trofeo', score: 'estrella', tg: 'futbol', tc: 'tarjeta', pen: 'futbol', red: 'tarjeta' }[k], 15)}</i>${esc(lb[k])}</span><b>+${pts[k]}</b></div>`).join('')}</div></div>
<div class="box"><h4>Reglas</h4><div class="empty" style="text-align:left;color:var(--tx)">Eliges antes de que empiece el partido; después ya no se puede cambiar. Los puntos se reparten solos cuando termina el partido. Si ESPN no publica los datos de una opción (por ejemplo tarjetas en una liga menor), esa opción se anula: no suma ni resta.<br><br>Solo hay puntos y ranking. No se apuesta dinero ni se entregan premios.</div></div></aside></div>`
    return { status: 200, cache: 30, html: shell({ title: 'Pronósticos de fútbol: juega con puntos y sube en el ranking', desc: 'Pronostica el resultado, el marcador, las tarjetas y los penales de los partidos de fútbol. Gana puntos y compite en el ranking, gratis y sin dinero.', path: '/partidos/pronosticos', body, nav: 'j', kw: ['pronósticos de fútbol', 'quiniela', 'predicciones de fútbol'] }) }
  }

  // ---- enlaces del mapa que NO se pierden: cuando termina el partido su publicación del mapa se borra, pero el enlace /p/123 que ya se compartió sigue mostrando la misma imagen y lleva a la página permanente del partido ----
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS post_gone (post_id INTEGER PRIMARY KEY, h TEXT, a TEXT, ko INTEGER, title TEXT, txt TEXT, city TEXT, country TEXT);
      CREATE TRIGGER IF NOT EXISTS post_gone_keep BEFORE DELETE ON posts WHEN OLD.match IS NOT NULL BEGIN
        INSERT OR REPLACE INTO post_gone (post_id, h, a, ko, title, txt, city, country) VALUES (OLD.id, json_extract(OLD.match, '$.h'), json_extract(OLD.match, '$.a'), json_extract(OLD.match, '$.ko'), OLD.title, OLD.text, OLD.city, OLD.country);
      END`)
  } catch { /* sin publicaciones del mapa en esta base */ }
  // la publicación del mapa de un partido y su página permanente comparten UNA sola imagen y una sola dirección
  function postMatch(postId) {
    try {
      const fx = db.prepare('SELECT id FROM sport_fixtures WHERE post_id = ?').get(+postId), r = fx && qRow.get(fx.id); if (!r) return null
      const c = db.prepare('SELECT at FROM match_cards WHERE mid = ?').get(r.id)
      return { mid: r.id, tok: r.id < 0 ? 'e' + -r.id : 's' + r.id, url: matchUrl(r), cur: cardK(r), card: c ? { at: c.at } : null }
    } catch { return null }
  }
  function goneInfo(id) {
    let g; try { g = db.prepare('SELECT * FROM post_gone WHERE post_id = ?').get(+id) } catch { return null }
    if (!g || !g.h || !g.a || !g.ko) return null
    const same = require('./fill').sameTeam; let url = null, og = ''
    for (const r of db.prepare('SELECT * FROM match_archive WHERE kickoff BETWEEN ? AND ? ORDER BY ABS(kickoff - ?) LIMIT 80').all(g.ko - 8 * 3600e3, g.ko + 8 * 3600e3, g.ko))
      if ((same(r.home, g.h) && same(r.away, g.a)) || (same(r.home, g.a) && same(r.away, g.h))) { url = matchUrl(r); const c = db.prepare('SELECT at FROM match_cards WHERE mid = ?').get(r.id); if (c) og = `/og/m/${r.id < 0 ? 'e' + -r.id : 's' + r.id}.jpg?v=${Math.floor(c.at / 1000)}`; break }   // si el mapa no guardó su imagen, se usa la tarjeta del partido
    return { url, og, title: g.title || `${g.h} vs ${g.a}`, text: g.txt || '', city: g.city || '', country: g.country || '' }
  }

  // ---- completar con otra fuente (API-Football) los partidos donde ESPN no trae detalle ----
  const FILL = require('./fill')
  db.exec('CREATE TABLE IF NOT EXISTS fill_log (mid INTEGER PRIMARY KEY, tries INTEGER DEFAULT 0, last INTEGER DEFAULT 0, ok INTEGER DEFAULT 0, afid INTEGER)')
  const qFillLog = db.prepare('SELECT * FROM fill_log WHERE mid = ?')
  // partidos de fútbol de ayer y hoy, en juego o terminados hace poco, sin detalle útil; primero los de Colombia y los que están en vivo
  function fillCandidates(limit = 8) {
    const rows = db.prepare("SELECT * FROM match_archive WHERE sport = 'futbol' AND kickoff > ? AND kickoff < ? ORDER BY kickoff DESC LIMIT 400").all(now() - 30 * 3600e3, now() + 10 * 60e3), out = []
    for (const r of rows) {
      const live = LIVE.includes(r.status), done = DONE.includes(r.status); if (!live && !done) continue
      let d = null; try { d = r.detail ? JSON.parse(r.detail) : null } catch { /* nada */ }
      const lg = qFillLog.get(r.id) || { tries: 0, last: 0, ok: 0 }
      if (live) { if (!FILL.isEmpty(d) && d.src !== 'af') continue; const soloJugadas = d && d.src === 'af' && !(d.stats?.length) && !(d.lineups?.home?.players?.length) && !(d.lineups?.away?.players?.length); if (now() - lg.last < (soloJugadas ? 40 : 18) * 60e3 || lg.tries >= 6) continue }   // en vivo: cada 18 min; si solo trae jugadas (sin titulares ni estadísticas), cada 40
      else if (FILL.isEmpty(d)) { if (lg.ok || lg.tries >= 2 || now() - lg.last < 20 * 60e3) continue }   // terminado sin datos: se intenta 1 o 2 veces
      else if (d && d.src === 'af' && !d.fin && now() - lg.last > 5 * 60e3) { /* actualización final al terminar: una sola vez */ }
      else continue
      out.push({ row: r, live, pri: (/^col\./.test(r.slug) ? 0 : LG[r.slug] ? 1 : 2) * 2 + (live ? 0 : 1), afid: lg.afid || null })
    }
    return out.sort((a, b) => a.pri - b.pri).slice(0, limit)
  }
  // fotos: partidos de fútbol en vivo o recién terminados con alineación de ESPN a los que aún no se les completó la foto de cada jugador
  db.exec('CREATE TABLE IF NOT EXISTS photo_log (mid INTEGER PRIMARY KEY, tries INTEGER DEFAULT 0, last INTEGER DEFAULT 0)')
  const qPhLog = db.prepare('SELECT * FROM photo_log WHERE mid = ?')
  function photoCandidates(limit = 3) {
    const rows = db.prepare("SELECT * FROM match_archive WHERE sport = 'futbol' AND kickoff > ? AND kickoff < ? ORDER BY kickoff DESC LIMIT 300").all(now() - 20 * 3600e3, now() + 10 * 60e3), out = []
    for (const r of rows) {
      if (!LIVE.includes(r.status) && !DONE.includes(r.status)) continue
      let d = null; try { d = r.detail ? JSON.parse(r.detail) : null } catch { /* nada */ }
      if (!d || d.phx || d.src === 'af' || !((d.lineups?.home?.players?.length || 0) + (d.lineups?.away?.players?.length || 0))) continue
      const lg = qPhLog.get(r.id) || { tries: 0, last: 0 }; if (lg.tries >= 3 || now() - lg.last < 15 * 60e3) continue
      out.push({ row: r, d, pri: (/^col\./.test(r.slug) ? 0 : LG[r.slug] ? 1 : 2) * 2 + (LIVE.includes(r.status) ? 0 : 1) })
    }
    return out.sort((x, y) => x.pri - y.pri).slice(0, limit)
  }
  function photoSave(mid, d, ok) {
    const o = qPhLog.get(mid) || { tries: 0 }; db.prepare('INSERT OR REPLACE INTO photo_log (mid, tries, last) VALUES (?, ?, ?)').run(mid, o.tries + 1, now())
    if (ok) { d.phx = 1; db.prepare('UPDATE match_archive SET detail = ? WHERE id = ?').run(JSON.stringify(d), mid) }
  }
  // partidos de ejemplo para la prueba del panel: primero los de Colombia
  const fillSample = (n = 4) => db.prepare("SELECT * FROM match_archive WHERE sport = 'futbol' AND kickoff > ? AND kickoff < ? ORDER BY CASE WHEN slug LIKE 'col.%' THEN 0 ELSE 1 END, kickoff DESC LIMIT ?").all(now() - 30 * 3600e3, now() + 6 * 3600e3, n)
  const fillInfo = mid => qFillLog.get(mid) || null
  const fillReset = ids => { for (const i of ids) db.prepare('DELETE FROM fill_log WHERE mid = ?').run(i) }
  function fillMark(mid, ok, afid) { const o = qFillLog.get(mid) || { tries: 0 }; db.prepare('INSERT OR REPLACE INTO fill_log (mid, tries, last, ok, afid) VALUES (?, ?, ?, ?, ?)').run(mid, o.tries + 1, now(), ok ? 1 : (o.ok || 0), afid || o.afid || null) }
  function fillSave(mid, d) {
    const r = qRow.get(mid); if (!r) return
    d.fin = DONE.includes(r.status)   // si ya terminó, esta es la versión final y no se vuelve a pedir
    db.prepare('UPDATE match_archive SET detail = ?, fetched = ? WHERE id = ?').run(JSON.stringify(d), now(), mid)
    if (d.evs?.length && String(r.ev || '[]').length <= 2) db.prepare('UPDATE match_archive SET ev = ? WHERE id = ?').run(JSON.stringify(d.evs.map(e => ({ t: e.time.elapsed, x: e.time.extra, type: e.type, d: e.detail, team: e.team.name, p: e.player.name, a: '' }))), mid)
    fillMark(mid, true)
  }
  // ---- tarjeta de cada partido para la vista previa al compartir el enlace (la dibuja el navegador y el servidor la guarda) ----
  db.exec('CREATE TABLE IF NOT EXISTS match_cards (mid INTEGER PRIMARY KEY, key TEXT, url TEXT, k TEXT, at INTEGER)')
  try { db.exec('ALTER TABLE match_cards ADD COLUMN shared INTEGER NOT NULL DEFAULT 0') } catch { /* ya existe */ }
  // un partido que alguien COMPARTIÓ se guarda para siempre (su página y su imagen): ya quedó registrado en Google, Facebook y WhatsApp
  const markShared = mid => { try { return db.prepare('UPDATE match_cards SET shared = 1 WHERE mid = ?').run(mid).changes > 0 } catch { return false } }
  const cardK = r => `v6-${r.gh ?? ''}-${r.ga ?? ''}-${r.status}`
  const qCardK = db.prepare('SELECT gh, ga, status FROM match_archive WHERE id = ?'), qCard = db.prepare('SELECT url, k, at FROM match_cards WHERE mid = ?'), qRow = db.prepare('SELECT * FROM match_archive WHERE id = ?')
  const cardKey = id => { const r = qCardK.get(id); return r ? cardK(r) : null }
  // permiso para subir la tarjeta: solo lo tiene quien abrió la página (se firma con una clave que cambia al reiniciar y vale entre 6 y 12 horas)
  const CSEC = require('crypto').randomBytes(32), cbucket = () => Math.floor(now() / (6 * 3600e3))
  const cardTok = (mid, k, b) => require('crypto').createHmac('sha256', CSEC).update(mid + '|' + k + '|' + b).digest('hex').slice(0, 24)
  const cardTokOk = (mid, k, t) => typeof t === 'string' && t.length === 24 && (t === cardTok(mid, k, cbucket()) || t === cardTok(mid, k, cbucket() - 1))
  const cardOf = r => { const c = qCard.get(r.id), tok = (r.id < 0 ? 'e' + -r.id : 's' + r.id), k = cardK(r); return { id: tok, k, t: cardTok(r.id, k, cbucket()), need: !c || c.k !== k, og: c ? `/og/m/${tok}.jpg?v=${Math.floor(c.at / 1000)}` : '' } }   // siempre la dirección fija del sitio (redirige a la imagen vigente): así las redes y Google nunca guardan un enlace que luego se borra
  const cardPayload = r => { const c = cardOf(r), sp = r.sport && r.sport !== 'futbol'; return { id: c.id, k: c.k, t: c.t, need: c.need, m: { sp: r.sport || 'futbol', h: tn(r.home), a: tn(r.away), hl: img(r.hl), al: img(r.al), gh: r.gh, ga: r.ga, st: r.status, el: sp ? null : r.el, info: sp ? infoEs(r.sport, r.info) : '', ko: r.kickoff, league: lgName(r), venue: r.venue || '' }, city: r.city || '', link: '__HOST__' } }
  const cardPayloadById = id => { const r = qRow.get(id); return r ? cardPayload(r) : null }
  // ---- presentación: portal compacto, sobrio y denso (claro por defecto; oscuro automático si el equipo lo usa) ----
  const stLabel = r => (r.sport && r.sport !== 'futbol') ? (LIVE.includes(r.status) ? (infoEs(r.sport, r.info) || 'VIVO') : DONE.includes(r.status) ? 'FIN' : r.status === 'PST' ? 'APL' : hhmm(r.kickoff)) : LIVE.includes(r.status) ? (r.status === 'HT' ? 'ENT' : (r.el ? r.el + "'" : 'VIVO')) : DONE.includes(r.status) ? (r.status === 'PEN' ? 'FIN·P' : r.status === 'AET' ? 'FIN·PR' : 'FIN') : r.status === 'PST' ? 'APL' : hhmm(r.kickoff)
  const isLive = r => LIVE.includes(r.status), isDone = r => DONE.includes(r.status)
  const hex = c => /^#?[0-9a-f]{6}$/i.test(String(c || '')) ? '#' + String(c).replace('#', '') : ''
  const ICON = { ball: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 6.2 3.3 2.4-1.3 3.9H10l-1.3-3.9L12 8.2Z" fill="currentColor"/></svg>' }
  db.exec('CREATE TABLE IF NOT EXISTS match_logos (slug TEXT PRIMARY KEY, url TEXT)')
  const LOGOS = new Map(db.prepare('SELECT slug, url FROM match_logos').all().map(r => [r.slug, r.url])), triedLogo = new Map()
  let warming = false, lastWarm = 0
  async function warmLogos() {
    if (warming || now() - lastWarm < 600e3) return; warming = true; lastWarm = now()
    try {
      const miss = db.prepare("SELECT DISTINCT slug FROM match_archive WHERE slug != '' AND sport = 'futbol'").all().map(r => r.slug).filter(x => !LOGOS.has(x) && !(triedLogo.get(x) > now() - 6 * 3600e3)).slice(0, 80)
      for (let i = 0; i < miss.length; i += 4) await Promise.all(miss.slice(i, i + 4).map(async slug => {
        triedLogo.set(slug, now())
        try {
          const r = await espnFetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(slug)}/scoreboard?limit=1`, { headers: { 'User-Agent': 'Mozilla/5.0 (escudos de ligas)' }, signal: AbortSignal.timeout(6000) })
          if (!r.ok) return
          const lg = (await r.json())?.leagues?.[0], l = (lg?.logos || []).find(x => (x.rel || []).includes('default')) || lg?.logos?.[0], u = String(l?.href || '')
          if (/^https:\/\/[a-z0-9.-]*espncdn\.com\//i.test(u)) { LOGOS.set(slug, u); db.prepare('INSERT OR REPLACE INTO match_logos (slug, url) VALUES (?, ?)').run(slug, u) }
        } catch { /* se intenta después */ }
      }))
    } catch { /* nada */ } finally { warming = false }
  }
  setTimeout(() => warmLogos().catch(() => {}), 50e3).unref(); setInterval(() => warmLogos().catch(() => {}), 3 * 3600e3).unref()
  const badge = (slug, label) => { if (slug && LOGOS.get(slug)) return `<span class="bd lgo"><img src="${esc(LOGOS.get(slug))}" alt="" loading="lazy" width="18" height="18"></span>`; if (!slug) return `<span class="bd" style="background:#7a8699;color:#fff">${ICON.ball.replace('class="ic"', 'class="ic" style="color:#fff"')}</span>`; let h = 0; for (const ch of slug || label || '') h = (h * 31 + ch.charCodeAt(0)) % 360; const w = String(label || '?').replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(x => x.length > 1 || /\d/.test(x)); const ini = ((w[0] || '?')[0] + ((w[1] || '')[0] || (w[0] || '?')[1] || '')).toUpperCase(); return `<span class="bd" style="background:hsl(${h} 45% 36%)">${esc(ini)}</span>` }
  const THEME_L = '--bg:#eff0f2;--sf:#fff;--tx:#14171a;--mu:#64748b;--ln:rgba(15,23,42,.07);--lk:#0b5cab;--lv:#e11d48;--win:#12805c;--soft:#f3f5f9;--sel:#1d2024;--selx:#fff;--hl:rgba(0,0,0,.06);--sh:0 1px 3px rgba(15,23,42,.08)'
  const THEME_D = '--bg:#0e0f11;--sf:#17191c;--tx:#ececec;--mu:#9097a0;--ln:rgba(255,255,255,.07);--lk:#8cc0ff;--lv:#ff4d6a;--win:#3ecf8e;--soft:rgba(255,255,255,.05);--sel:#ececec;--selx:#0e0f11;--hl:rgba(255,255,255,.08);--sh:0 1px 3px rgba(0,0,0,.45)'
  const CSS = `
:root{color-scheme:light dark;${THEME_L};--r:6px}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){${THEME_D}}
}
:root[data-theme=dark]{color-scheme:dark;${THEME_D}}
:root[data-theme=light]{color-scheme:light}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-padding-top:60px}
body{margin:0;background:var(--bg);color:var(--tx);font:13.5px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0}
.w{max-width:1400px;margin:0 auto;padding:0 14px}
.top{background:var(--sf);position:sticky;top:0;z-index:30;box-shadow:var(--sh)}
.top .w{display:flex;align-items:center;gap:14px;height:58px}
.brand{display:flex;align-items:center;flex:none}
.brand img{height:30px;max-width:150px;width:auto;object-fit:contain;display:block}
.brand .dk{display:none}
.brand b{font-size:16px}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]) .brand .lt{display:none}
:root:not([data-theme=light]) .brand .dk{display:block}
}
:root[data-theme=dark] .brand .lt{display:none}
:root[data-theme=dark] .brand .dk{display:block}
:root[data-theme=light] .brand .lt{display:block}
:root[data-theme=light] .brand .dk{display:none}
.top nav{display:flex;gap:2px}
.top nav a{padding:7px 12px;font-weight:600;font-size:13px;color:var(--mu);border-radius:var(--r)}
.top nav a:hover{color:var(--tx);background:var(--soft)}
.top nav a.on{color:var(--selx);background:var(--sel)}
.srch{flex:1;max-width:340px;margin-left:auto;min-width:0}
.srch input{width:100%;height:34px;border:0;border-radius:var(--r);background:var(--soft);color:var(--tx);padding:0 12px;font:inherit;outline:0}
.srch input:focus{box-shadow:0 0 0 2px var(--lk)}
.ib{width:34px;height:34px;border-radius:var(--r);background:var(--soft);display:grid;place-items:center;flex:none;font-size:15px}
.ib:hover{background:var(--ln)}
.pg{padding:10px 0 40px}
h1{font-size:18px;margin:0;font-weight:700}
h2{font-size:11px;margin:14px 0 6px;color:var(--mu);font-weight:700;letter-spacing:.9px;text-transform:uppercase}
.mu{color:var(--mu)}
.sub{color:var(--mu);font-size:12.5px}
.hrow{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:8px}
.bar2{display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:none;padding:2px 0;margin-bottom:10px}
.bar2::-webkit-scrollbar{display:none}
.bar2>*{flex:none}
.bar2 .sp{width:1px;height:16px;background:var(--ln);margin:0 6px}
.bar2 .rt{margin-left:auto;display:flex;gap:4px}
.bar2 a,.bar2 label,.bar2 button,.tabs label{padding:5px 10px;border-radius:var(--r);background:var(--sf);font-size:12px;font-weight:600;color:var(--mu);white-space:nowrap;cursor:pointer;line-height:1.2;box-shadow:var(--sh)}
.bar2 a.on{background:var(--sel);color:var(--selx)}
.bar2 a:hover,.bar2 label:hover,.bar2 button:hover{color:var(--tx)}
.bar2 .lvl b{color:var(--lv)}
input.f{position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none}
body:has(#f-all:checked) label[for=f-all],body:has(#f-live:checked) label[for=f-live],body:has(#f-fin:checked) label[for=f-fin],body:has(#f-nxt:checked) label[for=f-nxt]{background:var(--sel);color:var(--selx)}
body:has(#f-live:checked) .mx:not(.lv),body:has(#f-fin:checked) .mx:not(.fn),body:has(#f-nxt:checked) .mx:not(.nx){display:none}
body:has(#f-live:checked) .lg:not(:has(.mx.lv)),body:has(#f-live:checked) .bk:not([data-b=live]),body:has(#f-fin:checked) .bk:not([data-b=fin]),body:has(#f-nxt:checked) .bk:not([data-b=nx]){display:none}
body:has(#f-fin:checked) .lg:not(:has(.mx.fn)),body:has(#f-nxt:checked) .lg:not(:has(.mx.nx)){display:none}
body:has(#f-fin:checked) .livebox,body:has(#f-nxt:checked) .livebox{display:none}
.livebox{margin-bottom:12px}
.livebox h2{margin:0 0 6px;color:var(--lv);display:flex;align-items:center;gap:6px;font-size:12px}
.livebox h2 i{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--lv);animation:pl 1.4s infinite}
@keyframes pl{50%{opacity:.25}}
.lcs{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}
.lc{display:block;background:var(--sf);border-radius:8px;padding:10px 12px;box-shadow:var(--sh)}
.lc:hover{background:var(--soft)}
.mcard{position:relative;display:flex!important;flex-direction:column;align-items:center;gap:6px;border:0!important;outline:0;border-radius:12px;overflow:hidden;color:#fff!important;text-decoration:none;padding:10px 12px 8px!important;background-size:cover!important;background-position:center!important;box-shadow:none!important;transition:transform .15s}
.lcs .lc.mcard{flex:0 0 340px!important;width:340px!important;max-width:none!important;min-width:0}
.mbig .lcs .lc.mcard{flex:0 0 440px!important;width:440px!important;padding:16px 16px 12px!important;gap:8px}
@media(max-width:700px){.lcs .lc.mcard,.mbig .lcs .lc.mcard{flex:none!important;width:auto!important;max-width:100%!important}.mbig .lcs .lc.mcard:nth-child(n+5){display:none!important}}
.mcard:hover{transform:translateY(-2px)}
.mml{display:flex;align-items:center;justify-content:center;gap:5px;font-size:9.5px;font-weight:700;letter-spacing:.7px;text-transform:uppercase;color:#cfd6dc;max-width:100%}.mml em{font-style:normal;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mml .tg{font-size:9px}
.mrow{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:start;gap:8px;width:100%}
.mtm{min-width:0;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center}
.mtm img,.mtm .lo{width:40px!important;height:40px!important;object-fit:contain;display:grid;place-items:center;border-radius:50%;margin:0;font-size:13px}.mtm .lo{box-shadow:0 2px 6px #000a}
.mbig .mtm img,.mbig .mtm .lo{width:60px!important;height:60px!important;font-size:18px}
.mtm em{font-style:normal;font-weight:700;font-size:12px;line-height:1.2;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mbig .mtm em{font-size:14px}
.mcard.fn .mtm:not(.w) em{opacity:.6}
.mev{display:block;max-width:100%;min-height:13px;font-size:10px;color:#dfe5e9;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mbig .mev{font-size:11px}
.mmid{display:flex;flex-direction:column;align-items:center;gap:3px;padding-top:6px}
.msc{font-size:26px;font-weight:800;letter-spacing:1px;line-height:1;color:#fff;white-space:nowrap}.mvs{font-size:18px;font-weight:800;color:#cfd6dc}
.mbig .msc{font-size:36px}.mbig .mvs{font-size:24px}
.mst{font-size:9.5px;font-weight:700;color:#cfd6dc;white-space:nowrap}.mst.lv{color:#ff6b6b;display:flex;align-items:center;gap:4px}
.mst.lv i{width:5px;height:5px;border-radius:50%;background:#ff6b6b;animation:pl 1.4s infinite}.mst.nx{color:#7fe0bf;font-size:11px}
.mvn{font-size:10px;color:#9aa5b0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.motd{margin:20px 0;border-radius:16px;overflow:hidden;background-size:cover;background-position:center;color:#fff;padding:18px 20px 20px}
.mo-h{text-align:center;font-size:10.5px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#cfd6dc;margin-bottom:12px}
.mo-r{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:16px;align-items:start;color:#fff!important;text-decoration:none}
.mo-t{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0;text-align:center}
.mo-t img,.mo-t .lo{width:84px!important;height:84px!important;object-fit:contain;display:grid;place-items:center;border-radius:50%;font-size:24px}
.mo-t b{font-size:16px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mo-t ul{list-style:none;margin:0;padding:0;font-size:11.5px;color:#dfe5e9;line-height:1.6}.mo-t ul b{font-size:11.5px;color:#fff}
.mo-m{display:flex;flex-direction:column;align-items:center;gap:6px;padding-top:18px}
.mo-s{font-size:46px;font-weight:800;line-height:1;letter-spacing:2px}.mo-s.vs{font-size:30px;color:#cfd6dc}
.mo-st{font-size:11px;font-weight:700;color:#cfd6dc}.mo-st.lv{color:#ff6b6b}.mo-m small{font-size:11px;color:#9aa5b0}
.mo-go{margin-top:6px;font-size:12px;font-weight:700;padding:7px 14px;border-radius:999px;background:#ffffff1f}
.lp{max-width:1280px;margin:0 auto 18px;border-radius:16px;overflow:hidden;background:radial-gradient(ellipse at 50% 0,#2c3a3a,#1a2222 70%);color:#fff;padding:14px 14px 10px}
.lp-hd{font-size:10.5px;color:#cfd6dc;letter-spacing:.8px;text-transform:uppercase;font-weight:700;text-align:center;margin-bottom:6px}.lp-hd a{color:#7fe0bf;margin-left:8px;text-transform:none;letter-spacing:0}
.lp-g{display:grid;grid-template-columns:160px minmax(0,1fr) 160px;gap:14px;align-items:start}
.lp-x{background:#0f1a17;border:1px solid #ffffff12;border-radius:10px;padding:10px 8px;font-family:'Barlow Condensed','Arial Narrow',system-ui,sans-serif;text-transform:uppercase}
.lp-x h4{margin:0 0 8px;font-size:15px;font-weight:800;letter-spacing:1px;line-height:1;color:#7fe0bf}
.lp-x ol{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.lp-x li{display:flex;align-items:stretch;font-size:11px;font-weight:600;line-height:1;border-radius:4px;overflow:hidden}.lp-x li b{flex:none;width:22px;display:grid;place-items:center;background:#ffffff14;color:#7fe0bf;padding:4px 0;font-weight:700}
.lp-x li span{flex:1;background:#ffffff0a;color:#e9eef2;padding:4px 7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lp-x h5{margin:10px 0 4px;font-size:12px;font-weight:700;color:#9fb5a6;letter-spacing:.8px}.lp-x .sbs{display:grid;grid-template-columns:1fr;gap:2px;font-size:10px;color:#b9c4bf;text-transform:none;font-family:system-ui,sans-serif}
.lp-x .na{font-size:11px;color:#9fb5a6;text-transform:none;font-family:system-ui,sans-serif;margin:0}
.lp-top{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:12px}
.lp-tm{display:flex;align-items:center;gap:12px;min-width:0}.lp-tm>div{min-width:0}.lp-tm.a{flex-direction:row-reverse;text-align:right}
.lp-tm img,.lp-tm .ph,.lp-tm .lo{width:64px;height:64px;object-fit:contain;flex:none;display:grid;place-items:center;border-radius:50%;font-size:20px}.lp-tm .ph{border-radius:50%;background:#ffffff1a}
.lp-tm b{font-family:'Barlow Condensed','Arial Narrow',system-ui,sans-serif;font-size:clamp(16px,2vw,28px);font-weight:800;text-transform:uppercase;line-height:1.05;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}
.lp-tm small{display:block;font-size:12px;font-weight:700;text-transform:uppercase;color:#c9d3cc;margin-top:3px}
.lp-sc{text-align:center;padding:0 6px}.lp-sc b{display:flex;align-items:center;gap:14px;font-size:54px;font-weight:900;line-height:1}.lp-sc b i{width:2px;height:44px;background:#fff8}
.lp-sc small{display:block;font-size:13px;font-weight:800;margin-top:6px;color:#fff}
.lp-tl{position:relative;height:92px;margin:6px 6% 0}
.lp-tl .tl-pg{transition:width 1s linear}.lp-tl .tl-now{position:absolute;margin-left:-6px;margin-top:-5px;transition:left 1s linear}.lp-tl .tl-now i{display:block;width:12px;height:12px;border-radius:50%;background:#7fe0bf;box-shadow:0 0 0 0 #7fe0bfaa;animation:tlp 1.6s infinite}.lp-tl .tl-now b{position:absolute;left:50%;top:-15px;transform:translateX(-50%);font-size:10px;color:#7fe0bf;font-weight:800}@keyframes tlp{70%{box-shadow:0 0 0 9px #7fe0bf00}100%{box-shadow:0 0 0 0 #7fe0bf00}}
.lp-tl .tl-ln{position:absolute;left:0;right:0;top:46px;height:2px;background:#ffffff40}.lp-tl .tl-pg{position:absolute;left:0;top:46px;height:2px;background:#7fe0bf}
.lp-tl .tl-ht{position:absolute;top:8px;bottom:8px;width:1px;background:#ffffff59;left:50%}
.lp-tl .tl-dt{position:absolute;top:42px;width:9px;height:9px;margin-left:-4.5px;border-radius:50%;background:#9aa5ad}
.lp-tl .tl-fl{position:absolute;top:24px;margin-left:-1px;width:2px;height:20px;background:#ffffff80}.lp-tl .tl-fl:after{content:'';position:absolute;left:2px;top:0;border-left:11px solid var(--c,#ffd34d);border-top:5px solid transparent;border-bottom:5px solid transparent}
.lp-tl .tl-ev{position:absolute;transform:translateX(-50%);display:flex;align-items:center;gap:4px;font-size:10px;color:#e9eef2;white-space:nowrap}
.lp-tl .tl-ev.h{top:0}.lp-tl .tl-ev.a{top:62px}.lp-tl .tl-ev i{width:9px;height:13px;border-radius:2px;flex:none}.lp-tl .tl-ev i.y{background:#f4d03f}.lp-tl .tl-ev i.r{background:#e74c3c}
.lp-tl .tl-ev em{font-style:normal;color:#aab3bb}
.lp-f{position:relative;margin-top:4px}.lp svg{display:block;width:100%;height:auto}.lp-3d{position:absolute;left:0;top:0;width:100%;height:100%;z-index:1;display:block}.l3d .lp-f svg{visibility:hidden}.l3d .lp-ov,.l3d .lp-cf{z-index:3}.lp-tk{position:absolute;left:0;right:0;bottom:0;height:20px;overflow:hidden;background:#000a;z-index:4;pointer-events:none;font:400 11px/20px system-ui,sans-serif;color:#e9eef2}.lp-tk[hidden]{display:none}.lp-tk>div{display:flex;width:max-content;animation:lptk 22s linear infinite}.lp-tk span{white-space:nowrap;padding-right:14px}.lp-tk s{text-decoration:none;margin:0 10px;color:#7fe0bf}.lp-tk i{display:inline-block;width:7px;height:10px;border-radius:1px;vertical-align:-1px}.lp-tk i.y{background:#f4d03f}.lp-tk i.r{background:#e74c3c}@keyframes lptk{to{transform:translateX(-50%)}}.lp-tk{height:13px!important;font-size:9px!important;line-height:13px!important}.lp-tk i{width:5px!important;height:7px!important}.l3d .lp-cc,.l3d .lp-tg{bottom:18px!important}.lp-tg{font-size:11px!important;padding:2px 5px!important;border-radius:5px!important}.lp-cc button{font-size:11px!important;width:20px!important;height:20px!important;padding:0!important}.rf-top{top:4px!important;left:5px!important}.rf-top .v,.rf-top span.v{font-size:9px!important;padding:1px 5px!important;font-weight:400!important;opacity:.85}.lp-tk{height:16px!important;font-size:10px!important;line-height:16px!important}.l3d .lp-cc,.l3d .lp-tg{bottom:22px!important}.lp-tk i{width:6px!important;height:8px!important}.l3d .lp-cc,.l3d .lp-tg{bottom:26px!important;top:auto!important}.lp-tg{font-size:16px!important;padding:3px 8px!important;line-height:1!important}.lp-cc{position:absolute;left:8px;bottom:8px;z-index:4;display:flex;gap:3px;opacity:.5;transition:opacity .2s}.lp-cc:hover{opacity:1}.lp-cc button{width:24px;height:24px;background:#071230d9;color:#fff;border:1px solid #ffffff40;border-radius:2px;font:600 13px system-ui,sans-serif;line-height:1;padding:0;cursor:pointer}.lp-cc button:hover{background:#0c1b3f}.lp-tg{position:absolute;right:8px;bottom:8px;z-index:4;background:#071230d9;color:#fff;border:1px solid #ffffff40;border-radius:2px;font:600 11px system-ui,sans-serif;padding:5px 9px;cursor:pointer}
.lp .pl{transition:transform 2.2s ease-in-out}.lp .bl{transition:transform 1.5s ease-in-out}.lp .bs{transition:transform 1.5s linear;transform-origin:0px -6px}
.lp-ov{position:absolute;inset:0;display:grid;place-items:start center;padding-top:4%;pointer-events:none;opacity:0;transition:opacity .3s}.lp-ov.on{opacity:1}
.lp-ov div{padding:10px 18px;border-radius:12px;background:#000b;text-align:center;font-weight:800}.lp-ov.on div{animation:lpgol .7s cubic-bezier(.2,1.6,.4,1)}@keyframes lpgol{0%{transform:scale(.3)}100%{transform:scale(1)}}
.lp-cf{position:absolute;inset:0;pointer-events:none;overflow:hidden}.lp-cf i{position:absolute;top:-4%;width:7px;height:11px;border-radius:2px;animation:lpcf 2.8s ease-in forwards}@keyframes lpcf{to{transform:translate3d(var(--dx),620px,0) rotate(var(--r));opacity:.9}}
.lp .rf .rcard,.lp .rf .ar-up{display:none}.lp .rf.card .rcard{display:inline}.lp .rf.up .ar-up{display:inline}.lp .rf.up .ar-dn{display:none}
.lp .pl.cel .fig{animation:lpjump .55s ease-in-out infinite alternate}.lp .pl.sad .fig{opacity:.55}@keyframes lpjump{to{transform:translateY(-9px)}}
@media(prefers-reduced-motion:reduce){.lp .pl.cel .fig{animation:none}}
.lp.off .pl,.lp.off .bl,.lp.off .bs,.lp.off .pl.cel .fig,.lp.off .tl-now i{transition:none;animation:none}
.lp.lite .pl>ellipse,.lp.lite .bl>ellipse{display:none}.lp.lite .pl.cel .fig{animation:none}.lp.lite .pl{transition:transform 1.6s linear}
.lp.crowd .nm{opacity:0}.lp .nm{transition:opacity .4s}
@media(max-width:900px){.lp .nm{display:none}}
@media(prefers-reduced-motion:reduce){.lp-cf{display:none}.lp-ov.on div{animation:none}}.lp-ov b{display:block;font-size:34px;color:#ffd34d;letter-spacing:2px}.lp-ov span{font-size:13px}
.lp-c{font-size:10.5px;color:#9fb5a6;text-align:center;padding:4px 10px 0}
@media(max-width:900px){.lp{padding:10px 8px 8px}.lp-g{grid-template-columns:1fr 1fr;gap:8px}.lp-g>.lp-m{grid-column:1/-1;order:-1}.lp-top{gap:6px}.lp-tm{gap:6px;flex-direction:column;text-align:center}.lp-tm.a{flex-direction:column;text-align:center}.lp-tm img,.lp-tm .ph,.lp-tm .lo{width:34px;height:34px;font-size:12px}.lp-tm b{font-size:14px;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.lp-tm small{font-size:9.5px}.lp-sc b{font-size:30px;gap:8px}.lp-sc b i{height:24px}.lp-sc small{font-size:11px}.lp-tl{margin:2px 0 0;height:84px}.lp-tl .tl-ev span{display:none}.lp-x{padding:8px 6px}.lp-x h4{font-size:16px}.lp-x li{font-size:10.5px}.lp-x li b{width:20px}.lp-x .sbs{grid-template-columns:1fr;font-size:10px}}
@media(prefers-reduced-motion:reduce){.lp .pl,.lp .bl{transition:none}}
.betb:empty,.betbox:empty{display:none}
.spons{margin:0 0 10px;padding:8px 12px;border-radius:12px;background:var(--sf);text-align:center;font-size:13px;color:var(--mu)}.spons a{color:inherit;text-decoration:none}.spons b{color:var(--tx)}
.betb{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;margin-top:2px}
.bet-go{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 12px;border-radius:999px;background:var(--bc,#1f8a4c);color:#fff;font-size:11.5px;font-weight:700;border:0;cursor:pointer;white-space:nowrap}
.bet-go:hover{filter:brightness(1.12)}.bet-18{font-size:9.5px;color:#aab3bb;white-space:nowrap}
.betbox{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;padding:10px;margin:0 0 10px;border-radius:12px;background:var(--sf)}.betbox .bet-18{color:var(--mu)}
.lgt{margin:22px 0}.lgt h2{font-size:12px;letter-spacing:.8px;text-transform:uppercase;margin:0 0 10px;color:var(--tx,#e8ecf0)}
.lgt-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}
.lgt-i{display:flex;flex-direction:column;align-items:center;gap:7px;padding:16px 10px 12px;border-radius:12px;background-size:cover;background-position:center;color:#fff!important;text-decoration:none;min-width:0;text-align:center;transition:transform .15s}
.lgt-i:hover{transform:translateY(-2px)}
.lgt-lo{width:56px;height:56px;border-radius:50%;background:#ffffffeb;display:grid;place-items:center;box-shadow:0 3px 10px #0008;overflow:hidden}
.lgt-lo img{width:38px;height:38px;object-fit:contain}.lgt-lo b{color:#14171c;font-size:16px}
.lgt-n{font-size:12.5px;font-weight:700;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lgt-i small{font-size:10.5px;color:#cfd6dc}.lgt-i em{font-style:normal;color:#ff6b6b;font-weight:700}
/* barras de desplazamiento delgadas y discretas en las listas */
.bk .lg.flat{scrollbar-width:thin;scrollbar-color:#8a94a055 transparent}.bk .lg.flat::-webkit-scrollbar{width:4px}.bk .lg.flat::-webkit-scrollbar-thumb{background:#8a94a055;border-radius:4px}.bk .lg.flat::-webkit-scrollbar-track,.bk .lg.flat::-webkit-scrollbar-button{background:transparent;display:none}
@media(max-width:700px){.motd{padding:14px 10px}.mo-r{gap:8px}.mo-t img,.mo-t .lo{width:56px!important;height:56px!important;font-size:16px}.mo-t b{font-size:13px}.mo-s{font-size:34px}.mo-t ul{font-size:10.5px}
.lgt-g{grid-template-columns:1fr 1fr}}
.livebox.mbig{margin:18px 0 16px}.mbig h2{color:var(--tx,#e8ecf0)!important;font-size:12px;margin-bottom:8px}
.lc .h{display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--mu);margin-bottom:6px}
.lc .h b{color:var(--lv);white-space:nowrap}
.lc .h span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lc .r{display:flex;align-items:center;gap:8px;padding:2px 0;font-weight:600;font-size:14px}
.lc .r>span:not(.lo){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lc .r em{font-style:normal;font-size:22px;font-weight:800;min-width:24px;text-align:right}
.lc img,.lc .lo{width:24px;height:24px;object-fit:contain;flex:none}
.g3{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}
.left{display:none}
@media(min-width:760px){.g3{grid-template-columns:minmax(0,1fr) 300px}
}
@media(min-width:1060px){.g3{grid-template-columns:220px minmax(0,1fr) 310px}
.left{display:block}
}
.left,.side{border-radius:var(--r)}
details.lg,.lg{background:var(--sf);border-radius:var(--r);margin:0 0 6px;overflow:hidden;box-shadow:var(--sh)}
details.lg>summary,.lg>h3{display:flex;align-items:center;gap:8px;margin:0;padding:7px 10px;font-size:12.5px;font-weight:700;background:var(--soft);cursor:pointer;list-style:none}
details.lg>summary::-webkit-details-marker{display:none}
.lg>h3{cursor:default}
details.lg>summary::after{content:"›";margin-left:6px;color:var(--mu);font-size:16px;line-height:1;transition:transform .15s}
details.lg[open]>summary::after{transform:rotate(90deg)}
details.lg>summary small,.lg>h3 small{color:var(--mu);font-weight:500;font-size:11.5px;margin-left:auto}
details.lg>summary .lvc{color:var(--lv);font-weight:700;margin-left:0}
details.lg>summary a:hover{color:var(--lk)}
.bd{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:4px;color:#fff;font-size:9.5px;font-weight:700;flex:none}
.bd .ic{width:13px;height:13px}
.bd.lg2{width:38px;height:38px;border-radius:6px;font-size:14px}
.gr{display:grid;grid-template-columns:minmax(0,1fr)}
@media(min-width:700px){.gr{grid-template-columns:minmax(0,1fr) minmax(0,1fr);}
}
.lo{border-radius:50%;background:var(--ln);display:inline-block}.lo.ini{display:inline-flex;align-items:center;justify-content:center;background:hsl(var(--h) 42% 36%);color:#fff;font-weight:800;font-size:8px;letter-spacing:-.3px;line-height:1;flex:none;width:16px;height:16px}.lc .lo.ini{width:24px;height:24px;font-size:10px}.mh .lo.ini{width:56px;height:56px;font-size:19px}
.box{background:var(--sf);border-radius:var(--r);margin-bottom:6px;overflow:hidden;box-shadow:var(--sh)}
.box h4{margin:0;padding:7px 10px;font-size:11px;color:var(--mu);letter-spacing:.9px;text-transform:uppercase;background:var(--soft)}
.box>a,.box summary{display:flex;align-items:center;gap:8px;padding:6px 10px;font-size:13px;border-top:1px solid var(--ln)}
.box>a:hover{background:var(--soft)}
.box>a small{margin-left:auto;color:var(--mu)}
.box summary{cursor:pointer;font-weight:600;font-size:12.5px;list-style:none}
.box summary::-webkit-details-marker{display:none}
.box details a{display:flex;align-items:center;gap:8px;padding:5px 10px 5px 14px;font-size:12.5px;color:var(--mu);border-top:1px solid var(--ln)}
.box details a:hover{color:var(--tx);background:var(--soft)}
.box details a small{margin-left:auto}
.tabs{display:flex;gap:4px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:0 0 8px;padding:2px 0}
.tabs::-webkit-scrollbar{display:none}
.tabs label,.tabs a{flex:none}
.tabs a{padding:5px 10px;border-radius:var(--r);background:var(--sf);font-size:12px;font-weight:600;color:var(--mu);white-space:nowrap;box-shadow:var(--sh)}
.tabs a:hover{color:var(--tx)}
.pn{display:none}
body:has(#t-res:checked) label[for=t-res],body:has(#t-est:checked) label[for=t-est],body:has(#t-ali:checked) label[for=t-ali],body:has(#t-tab:checked) label[for=t-tab],body:has(#t-his:checked) label[for=t-his],body:has(#l-cla:checked) label[for=l-cla],body:has(#l-res:checked) label[for=l-res],body:has(#l-nxt:checked) label[for=l-nxt],body:has(#l-gol:checked) label[for=l-gol],body:has(#l-tar:checked) label[for=l-tar],body:has(#l-equ:checked) label[for=l-equ]{background:var(--sel);color:var(--selx)}
body:has(#t-res:checked) #p-res,body:has(#t-est:checked) #p-est,body:has(#t-ali:checked) #p-ali,body:has(#t-tab:checked) #p-tab,body:has(#t-his:checked) #p-his,body:has(#l-cla:checked) #q-cla,body:has(#l-res:checked) #q-res,body:has(#l-nxt:checked) #q-nxt,body:has(#l-gol:checked) #q-gol,body:has(#l-tar:checked) #q-tar,body:has(#l-equ:checked) #q-equ{display:block}
.tl{list-style:none;margin:0;padding:0}
.tl li{display:grid;grid-template-columns:40px 22px 1fr;gap:6px;align-items:center;padding:7px 10px;border-top:1px solid var(--ln)}
.tl b{color:var(--mu);font-weight:600;font-size:12.5px}
.tl small{color:var(--mu)}
.ic{width:16px;height:16px;display:block;color:var(--win)}
.cd{width:10px;height:14px;border-radius:2px;display:block;background:#f5b800}
.cd.r{background:#d92d20}
.sb{padding:8px 10px;border-top:1px solid var(--ln)}
.sb .r{display:flex;justify-content:space-between;font-weight:700;font-size:13px;margin-bottom:4px}
.sb .r span{color:var(--mu);font-weight:600;font-size:12px}
.sb .bar{display:flex;gap:3px;height:5px}
.sb .bar i{display:block;border-radius:2px;height:5px}
.sb .bar i.h{background:var(--ac)}
.sb .bar i.a{background:#f59e0b}
.sb .bar .bh,.sb .bar .ba{flex:1;display:flex;background:var(--ln);border-radius:2px;overflow:hidden}
.sb .bar .bh{justify-content:flex-end}
.ln2{display:grid;grid-template-columns:1fr 1fr}
.ln2>div{padding:8px 10px}
.ln2 h5{margin:0 0 4px;font-size:12.5px}
.ln2 small{color:var(--mu)}
.pl2{display:flex;gap:7px;padding:3px 0;font-size:13px}
.pl2 b{width:22px;color:var(--mu);font-weight:600}
.tb{width:100%;border-collapse:collapse;font-size:12.5px}
.tb th{color:var(--mu);font-weight:600;font-size:10.5px;padding:7px 4px;text-align:center;letter-spacing:.4px;text-transform:uppercase;background:var(--soft)}
.tb td{padding:6px 4px;text-align:center;border-top:1px solid var(--ln)}
.tb td.tn,.tb th.tn{text-align:left;padding-left:6px}
.tb td.rk{border-left:3px solid transparent;width:30px;color:var(--mu);font-weight:600}
.tb .p{font-weight:800}
.tb .pos{color:var(--win);font-weight:700}
.tb .neg{color:var(--lv);font-weight:700}
.tb tr.hl td{background:var(--hl)}
.tb .nt{display:block;font-size:10.5px;color:var(--mu);font-weight:500}
.tb img{width:16px;height:16px;object-fit:contain;vertical-align:-3px;margin-right:6px}
.fm{display:inline-flex;gap:2px}
.fm i{width:15px;height:15px;border-radius:3px;font:700 9px/15px system-ui;font-style:normal;text-align:center;color:#fff}
.fm i.g{background:#12a06a}
.fm i.e{background:#e0a100}
.fm i.p{background:#d92d20}
.kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:6px;margin:8px 0}
.kp div{background:var(--sf);box-shadow:var(--sh);border-radius:var(--r);padding:7px 10px}
.kp b{display:block;font-size:17px}
.kp span{color:var(--mu);font-size:10.5px;text-transform:uppercase;letter-spacing:.5px}
.bar2 a.ar{padding:5px 9px;font-size:14px;line-height:1}
.dp{flex:none;height:26px;border:0;border-radius:var(--r);background:var(--sf);box-shadow:var(--sh);color:var(--tx);font:inherit;font-size:12px;padding:0 6px}
.rec{font-size:11px;color:var(--mu);font-weight:500;margin-top:2px}
.pt{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:10px}
@media(max-width:700px){.pt{grid-template-columns:1fr}
}
.pt h5{margin:0 0 6px;font-size:12.5px;display:flex;justify-content:space-between}
.pitch{position:relative;aspect-ratio:3/4;border-radius:6px;background:linear-gradient(#3f8f4a,#357d40);overflow:hidden;max-width:420px;margin:0 auto}
.pitch:before{content:"";position:absolute;inset:6% 6%;border:2px solid rgba(255,255,255,.55);border-radius:2px}
.pitch:after{content:"";position:absolute;left:6%;right:6%;top:50%;border-top:2px solid rgba(255,255,255,.55)}
.pp{position:absolute;transform:translate(-50%,-50%);text-align:center;width:22%;z-index:1}
.pp b{display:grid;place-items:center;width:30px;height:30px;margin:0 auto;border-radius:50%;background:#c8102e;color:#fff;font-size:12px;border:2px solid #fff}
.pp.aw b{background:#1d4ed8}
.pp span{display:block;margin-top:2px;font-size:10.5px;color:#fff;font-weight:600;text-shadow:0 1px 2px rgba(0,0,0,.7);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pp em{position:absolute;top:-4px;right:12%;font-style:normal;font-size:10px;background:#fff;color:#c00;border-radius:8px;padding:0 3px}
.sbs{padding:4px 10px 8px}
.sbs .pl2 small.in{color:var(--win)}
.sbs .pl2 small.out{color:var(--lv)}
.tl .sb2{width:14px;height:14px;color:var(--mu)}
.mp{grid-template-columns:minmax(0,1fr)}
.mp>.lu{order:2}
.mp>main{order:1}
.mp>.side{order:3;position:static;max-height:none}
.mp .pa{display:none}
body:has(#pt-a:checked) .mp .pa{display:block}
body:has(#pt-a:checked) .mp .ph{display:none}
.mp .tabs label{flex:1;text-align:center}
body:has(#pt-h:checked) label[for=pt-h],body:has(#pt-a:checked) label[for=pt-a]{background:var(--sel);color:var(--selx)}
.pt1{padding:0 10px 6px}
.mp .tabs{padding:8px 10px 6px;margin:0}
.sbl{display:flex;gap:8px;padding:7px 10px;border-top:1px solid var(--ln);font-size:12.5px}
.sbl b{color:var(--mu);width:34px}
.sbl .in{font-style:normal;color:var(--win);font-weight:600}
.sbl small{color:var(--mu)}
.sbh{display:flex;justify-content:space-between;padding:7px 10px;font-weight:700;font-size:12px;color:var(--mu)}
@media(min-width:1060px){.mp{grid-template-columns:330px minmax(0,1fr) 320px}
.mp>.lu,.mp>main,.mp>.side{order:0}
}
.top .w{height:58px;gap:6px}
.top nav{gap:0;height:58px;margin-left:10px}
.top nav a{display:flex;align-items:center;height:58px;padding:0 15px;border-radius:0;background:none;color:var(--mu);font-size:13.5px;font-weight:600;border-bottom:3px solid transparent}
.top nav a:hover{color:var(--tx);background:none}
.top nav a.on{color:var(--tx);background:none;border-bottom-color:var(--ac)}
.srch{position:relative}
.srch svg{position:absolute;left:10px;top:9px;width:16px;height:16px;color:var(--mu);pointer-events:none}
.srch input{padding-left:32px;height:34px}
.ib svg{width:17px;height:17px}
.ib{border-radius:6px}
.bar2{gap:8px}
.bar2 .grp{display:flex;gap:1px;background:var(--sf);border-radius:6px;padding:2px;flex:none;align-items:center}
.bar2 .grp>*{background:transparent;box-shadow:none;border-radius:4px;padding:6px 11px}
.bar2 .grp>a.on{background:var(--sel);color:var(--selx)}
.bar2 .rt{margin-left:auto}
.bar2 .dp{padding:0 4px;height:28px}
.bar2 .grp>a.ar{padding:6px 9px}
.bd.lgo{background:#fff;padding:1px}
.bd.lgo img{width:18px;height:18px;object-fit:contain;display:block}
.bd.lg2.lgo img{width:32px;height:32px}
.sh{display:flex;flex-direction:column;gap:8px;padding:0}
.sh .main{height:34px;border-radius:5px;background:var(--sel);color:var(--selx);font-weight:600;font-size:12.5px}
.sh .ico{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
.sh .ico>*{display:grid;place-items:center;height:38px;border-radius:6px;background:var(--soft);color:var(--tx)}
.sh .ico>*:hover{background:var(--ln)}
.sh .ico svg{width:24px;height:24px}
.lcs{grid-template-columns:repeat(auto-fit,minmax(250px,1fr))}
.hrow{margin-bottom:6px}
.livebox{margin-bottom:10px}
.mh{background:var(--sf);border-radius:8px;box-shadow:var(--sh);margin-bottom:10px;overflow:hidden}
.mtb{display:flex;align-items:center;gap:10px;padding:5px 12px;background:var(--soft)}
.mh .mt{margin:0;padding:0;font-size:12px;font-weight:600;color:var(--mu);text-align:center;flex:1;min-width:0}
.sh.inl{flex-direction:row;align-items:center;gap:8px;flex:none}
.sh.inl .main{height:28px;padding:0 12px;white-space:nowrap}
.sh.inl .ico{display:flex;gap:5px}
.sh.inl .ico>*{width:28px;height:28px}
.sh.inl .ico svg{width:20px;height:20px}
@media(max-width:700px){.mtb{flex-wrap:wrap;justify-content:center}
.mh .mt{flex-basis:100%}
}
.mr{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:18px;padding:12px 28px}
.tm2{display:flex;align-items:center;justify-content:space-between;gap:14px;min-width:0}
.mh img,.mh .lo{width:56px;height:56px;object-fit:contain;flex:none}
.tm2 .nm{font-weight:700;font-size:16px;min-width:0}
.mr .rec{font-size:11.5px;color:var(--mu);font-weight:500;margin-top:2px}
.sc2{font-size:40px;font-weight:800;line-height:1;text-align:center;letter-spacing:1px}
.sc2 span{color:var(--mu);font-weight:600}
.mr .st{margin-top:6px;text-align:center;font-size:11px;font-weight:700;letter-spacing:.8px;color:var(--mu)}
.mr .st.lv{color:var(--lv)}
.mr .vs{text-align:center;font-size:22px;color:var(--mu);font-weight:600}
.ms{display:grid;grid-template-columns:1fr 1fr;gap:0 28px;padding:7px 28px 9px;font-size:12px;color:var(--mu);border-top:1px solid var(--ln)}
.ms>div{display:flex;flex-wrap:wrap;gap:2px 16px;align-content:flex-start}
.ms>div:first-child{justify-content:flex-end}
.ms span{white-space:nowrap}
.ms i{font-style:normal;color:var(--tx);font-weight:600}
@media(max-width:700px){.mr{display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:12px 14px}.mr .tm2{justify-content:flex-start;gap:12px}.mr .tm2:last-child{flex-direction:row-reverse;justify-content:flex-end}.mr .tm2 .nm,.mr .tm2 .nm[style]{text-align:left!important;font-size:16px;flex:1}.mh img,.mh .lo{width:34px;height:34px}.mr .sc2{font-size:38px;padding:2px 0}.mr .vs{padding:2px 0}.mr>div:nth-child(2){padding:2px 0;border-top:1px solid var(--ln);border-bottom:1px solid var(--ln)}.ms.sets,.mh .ms[style]{font-size:13px;color:var(--tx)}.ms{grid-template-columns:1fr}.ms>div,.ms>div:first-child{justify-content:flex-start;text-align:left}.ms span{white-space:normal}.tm2 .nm{overflow-wrap:anywhere;hyphens:auto}.mr{gap:8px;padding:10px 10px}
.mh img,.mh .lo{width:36px;height:36px}
.tm2{gap:8px}
.tm2 .nm{font-size:13px}
.sc2{font-size:28px}
.ms{padding:6px 10px 8px;gap:0 12px}
}
.note{background:var(--sf);border-radius:var(--r);box-shadow:var(--sh);padding:10px 14px;margin-bottom:6px;color:var(--mu);font-size:12.5px}
@media(min-width:1060px){
}
.lc .e b{color:var(--tx);font-weight:700}
.lc .e i{font-style:normal}
.lc .e{font-size:11.5px;color:var(--mu);padding:0 0 3px 32px;display:flex;flex-direction:row;flex-wrap:wrap;gap:0 12px;line-height:1.5}
.lc .e span{white-space:nowrap}
.lw{position:relative}
.lcs{display:flex;grid-template-columns:none;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;padding:1px 0 3px}
.lcs::-webkit-scrollbar{display:none}
.lc{flex:0 0 285px;scroll-snap-align:start}
.sl{position:absolute;top:50%;transform:translateY(-50%);width:28px;height:46px;border-radius:6px;background:var(--sf);box-shadow:0 1px 6px rgba(0,0,0,.35);z-index:2;font-size:20px;line-height:1;color:var(--tx)}
.sl.l{left:-8px}
.sl.r{right:-8px}
.sl:hover{background:var(--soft)}
@media(max-width:700px){.sl{display:none}
.lcs{margin:0}
}
@media(min-width:1060px){
}
.kp2{display:grid;grid-template-columns:repeat(3,1fr)}
.kp2>div{padding:9px 12px;border-top:1px solid var(--ln)}
.kp2 b{display:block;font-size:16px}
.kp2 span{font-size:10.5px;color:var(--mu);text-transform:uppercase;letter-spacing:.4px}
.sph{display:flex;align-items:center;justify-content:space-between;margin:14px 2px 8px;font-size:13px;font-weight:800;letter-spacing:.3px;text-transform:uppercase;color:var(--tx)}
.sph a{font-size:11.5px;font-weight:600;text-transform:none;color:var(--mu)}
.sph:first-child{margin-top:0}
.sph a:hover{color:var(--tx)}
.livebox.res h2{color:var(--mu)}
.lc.fin .h b{color:var(--mu)}
.xa{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}
.xa .pb{margin:0;height:32px}
.xa .rs{margin:0 0 0 auto}
.rs{display:flex;align-items:center;gap:6px}
.rs:empty{display:none}
.rs>small{color:var(--mu);font-size:11.5px;margin-right:2px}
.rs a,.rs button{width:32px;height:32px;border-radius:6px;background:var(--bg);display:grid;place-items:center;color:var(--tx)}
.rs a:hover,.rs button:hover{background:var(--ln)}
.rs svg{width:21px;height:21px}
.lc{flex:1 0 244px}
.lc .h{display:flex;align-items:center;gap:7px}
.lc .h .tg{flex:none;background:var(--c,#888);color:#0b0e12;font-size:9.5px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;padding:2px 6px;border-radius:3px}
.lc .h .lgn{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lc .h b{flex:none}
.lw.noov .sl{display:none}
.sph{scroll-margin-top:64px}
.sph:before{content:"";display:inline-block;width:4px;height:16px;border-radius:2px;background:var(--c,var(--ac));margin-right:8px;vertical-align:-3px}
.sph{justify-content:flex-start}
.sph a{margin-left:auto}
.chip[data-sp]:before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--c,#888);margin-right:7px}
.chip .n{color:var(--mu);font-weight:600}
.chip.on .n{color:inherit;opacity:.7}
details.lg>summary .tg{flex:none;background:var(--c,#888);color:#0b0e12;font-size:9.5px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;padding:2px 6px;border-radius:3px}
.ib[data-snd] .w2{display:none}
.ib[data-snd].off .w1{display:none}
.ib[data-snd].off .w2{display:block}
.ib[data-snd].off{color:var(--mu)}
.top .w{gap:6px}

.lg-banner{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:16px 18px;margin-bottom:10px;border-radius:var(--r);background:linear-gradient(120deg,var(--ac),#1c6f8c);color:#fff;box-shadow:var(--sh)}
.lg-banner b{display:block;font-size:17px}.lg-banner span{opacity:.9;font-size:13px}.lg-banner .grow{flex:1;min-width:200px}
.lg-banner a{background:#fff;color:#102a33;font-weight:800;border-radius:var(--r);padding:10px 16px;font-size:13.5px}
.lg-g{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:760px){.lg-g{grid-template-columns:1fr}}
.lg-card{background:var(--sf);border-radius:var(--r);padding:14px;margin-bottom:10px;box-shadow:var(--sh)}.lg-card h3{margin:0 0 8px;font-size:15px}
.lg-row{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}.lg-row>*{flex:1;min-width:120px}
.lg-f{width:100%;box-sizing:border-box;height:38px;padding:0 10px;margin:4px 0;border-radius:var(--r);border:1px solid var(--soft);background:var(--bg);color:var(--tx);font:inherit}
.lg-b{display:inline-flex;align-items:center;justify-content:center;height:38px;padding:0 16px;border:0;border-radius:var(--r);background:var(--ac);color:#fff;font-weight:800;font-size:13.5px;cursor:pointer;margin:4px 4px 4px 0}.lg-b.g{background:var(--soft);color:var(--tx)}.lg-b:disabled{opacity:.5}
.lg-chk{display:flex;align-items:center;gap:8px;font-size:13px;margin:8px 0}.lg-chk input{width:18px;height:18px;flex:none;margin:0}
.lg-it{display:flex;justify-content:space-between;gap:10px;width:100%;text-align:left;padding:11px 12px;margin:4px 0;border:0;border-radius:var(--r);background:var(--bg);color:var(--tx);cursor:pointer;font:inherit}.lg-it span{color:var(--mu);font-size:12.5px}
.lg-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.lg-h h2{margin:0;font-size:20px;text-transform:none;letter-spacing:0;color:var(--tx)}
.lg-meta{color:var(--mu);font-size:13px;margin:6px 0}
.lg-code{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0}.lg-code b{font-size:22px;letter-spacing:4px}
.lg-pay{background:var(--bg);border-radius:var(--r);padding:12px;margin:10px 0}
.lg-t{padding-left:22px}.lg-t li{margin:6px 0}.lg-t li span{color:var(--mu);margin-left:8px;font-size:13px}
.lg-msg{min-height:0;font-size:13px;color:var(--ac);margin:4px 0}.lg-msg.bad{color:#e0566b}
.pt-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:12px;max-width:calc(100% - 24px);padding:11px 18px;border-radius:12px;background:#0c1018;color:#ececec;box-shadow:0 6px 24px rgba(0,0,0,.45);font-size:13.5px}
.pt-toast b{display:block;font-size:14px}
.pt-toast small{color:#9aa3ad}
.pt-toast.red b{color:#ff6a78}
.pt-toast.yellow b{color:#f5c400}
.pt-lock{position:fixed;left:50%;bottom:72px;transform:translateX(-50%);z-index:60;border-radius:999px;padding:10px 18px;font-weight:800;font-size:13px;background:var(--ac);color:#06201a;box-shadow:0 4px 18px rgba(0,0,0,.4)}
.lg.flat{background:var(--sf)}
.lg.flat .gr>.mx:first-child{border-top:0}
.rw.hubr .tl2{grid-column:1/-1;grid-row:1;display:flex;align-items:center;gap:8px;min-width:0;overflow:hidden}
.rw.hubr .lgc{display:flex;align-items:center;gap:6px;min-width:0;max-width:100%;font-size:11px;color:var(--mu)}
.rw.hubr .lgc em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rw.hubr .lgc .tg{flex:none;background:var(--c,#888);color:#0b0e12;font-size:9px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;padding:1px 5px;border-radius:3px}
.rw.hubr .tm,.rw.hubr .sc,.rw.hubr .chev{grid-row:2}
.rw.hubr .e1,.rw.hubr .e2{grid-row:3}
@media(min-width:1240px){.rw.hubr{grid-template-columns:168px 210px minmax(0,1fr) 62px minmax(0,1fr) 210px 20px}
.rw.hubr .tl2{grid-column:1;grid-row:1;flex-direction:column;align-items:flex-start;gap:2px}
.rw.hubr .e1{grid-column:2;grid-row:1}
.rw.hubr .tm.h{grid-column:3;grid-row:1}
.rw.hubr .sc{grid-column:4;grid-row:1}
.rw.hubr .tm.a{grid-column:5;grid-row:1}
.rw.hubr .e2{grid-column:6;grid-row:1}
.rw.hubr .chev{grid-column:7;grid-row:1}
}
@media(min-width:701px){.bnav{display:none}.more{display:none}}
@media(max-width:700px){
.lw .sl{display:none}
.lcs{display:grid!important;grid-template-columns:minmax(0,1fr);gap:8px;overflow:visible!important;margin:0!important;padding:0!important;scroll-snap-type:none}
.lc{width:auto!important;min-width:0;max-width:100%;flex:none!important}
.lcs .lc:nth-child(n+4){display:none}
.livebox h2{display:flex;align-items:center}.more{margin-left:auto;font-size:11.5px;font-weight:700;color:var(--ac);text-transform:none;letter-spacing:0}
}
/* celulares «anchos» (Samsung con zoom de pantalla, plegables, 5.5-6.9 pulgadas en modo grande): todo se agranda para que se lea sin acercar */
@media(min-width:441px) and (max-width:560px){html{zoom:1.18}}
@media(min-width:561px) and (max-width:700px){html{zoom:1.38}}
@media(max-width:700px){
.bnav{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:50;background:var(--sf);box-shadow:0 -2px 14px rgba(0,0,0,.28);padding-bottom:env(safe-area-inset-bottom)}
.bnav>a,.bnav summary{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;height:58px;font-size:10.5px;font-weight:700;color:var(--mu);list-style:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.bnav summary::-webkit-details-marker{display:none}.bnav svg{width:23px;height:23px}.bnav>a.on,.bnav .bmore.on summary,.bnav .bmore[open] summary{color:var(--ac)}
.bmore{flex:1;display:flex}.bmore>summary{flex:1}
.bsheet{position:fixed;left:10px;right:10px;bottom:calc(70px + env(safe-area-inset-bottom));display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:12px;border-radius:16px;background:var(--sf);box-shadow:0 8px 32px rgba(0,0,0,.45)}
.bsheet a{display:flex;align-items:center;justify-content:center;height:46px;border-radius:10px;background:var(--soft);font-weight:700;font-size:13.5px}.bsheet a.on{background:var(--ac);color:#06201a}
body{padding-bottom:calc(66px + env(safe-area-inset-bottom))}
.top .sptd{display:none}.top .w{padding-top:8px;padding-bottom:8px}.top .srch input{height:38px}.ib{width:38px;height:38px}
footer{padding-bottom:12px}
.pt-toast{bottom:calc(78px + env(safe-area-inset-bottom))}.pt-lock{bottom:calc(132px + env(safe-area-inset-bottom))}
.bar2{flex-wrap:wrap;overflow:visible;row-gap:8px}.bar2 .grp{flex-wrap:wrap}
.bar2 .grp:first-child>a:not(.ar):not(.on){display:none}.bar2 .grp:first-child{flex:1 1 auto;justify-content:space-between}
.chips[data-spchips]{flex-wrap:wrap;overflow:visible}.chip{padding:8px 12px}
.rw{min-height:48px}
.livebox h2,.sph{font-size:12px}
}
.pp b.fc{position:relative;padding:0;overflow:hidden;background:#fff;width:38px;height:38px}.pp b.fc img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top}.pp b.fc i{position:absolute;right:-1px;bottom:-1px;font:700 9px/1 system-ui;font-style:normal;background:#111;color:#fff;border-radius:6px;padding:1px 3px;z-index:1}
.pitch.court{background-image:none;overflow:hidden}.pitch.court:before,.pitch.court:after{display:none}.pitch.court>svg{position:absolute;inset:0;width:100%;height:100%}.pitch.court .pp b{background:#1d4ed8}.pitch.court .pp span{text-shadow:0 1px 3px rgba(0,0,0,.85)}
.lgx{overflow-x:auto}
.empty{padding:20px 12px;color:var(--mu);text-align:center}
.bt{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
.pill{display:inline-flex;align-items:center;height:30px;padding:0 12px;border-radius:var(--r);background:var(--sf);box-shadow:var(--sh);font-weight:600;font-size:12.5px}
.pill:hover{background:var(--soft)}
.pill.main{background:var(--sel);color:var(--selx)}
.rg{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px}
.rg a{display:flex;align-items:center;gap:10px;padding:8px 10px;background:var(--sf);box-shadow:var(--sh);border-radius:var(--r)}
.rg a:hover{background:var(--soft)}
.rg b{display:block;font-size:13px}
.rg small{color:var(--mu)}
footer{padding:16px 0 28px;color:var(--mu);font-size:12px}
footer .w{display:flex;flex-wrap:wrap;gap:6px 18px;justify-content:space-between}
footer a{margin-left:14px}
footer a:hover{color:var(--tx)}
.age{margin-top:6px;font-size:11px}
@media(max-width:700px){.top nav,.top nav a{height:48px}
.top nav{margin-left:0}
.top nav a{padding:0 10px}
.w{padding:0 8px}
.top .w{gap:8px;height:48px}
.brand img{height:26px;max-width:110px}
.top nav a{padding:6px 9px;font-size:12.5px}
.srch{max-width:none}
.pg{padding-top:8px}
.lcs{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;margin:0 -8px;padding:0 8px}
.lcs::-webkit-scrollbar{display:none}
.lc{flex:none;width:78%;scroll-snap-align:start}
.bar2 .rt{display:none}
h1{font-size:16px}
.tb .hid{display:none}
.ln2{grid-template-columns:1fr}
.left,.side{position:static;max-height:none}
}
.top .w{display:flex;align-items:center;gap:6px;height:52px}
.top .brand img{height:28px}
.sptd{display:flex;height:100%;margin-left:12px;overflow-x:auto;scrollbar-width:none;min-width:0}
.sptd::-webkit-scrollbar{display:none}
.sptd a{flex:none;display:flex;align-items:center;padding:0 13px;font-size:13px;font-weight:600;color:var(--mu);border-bottom:2px solid transparent;white-space:nowrap}
.sptd a:hover,.tlk:hover{color:var(--tx)}
.sptd a.on{color:var(--tx);border-bottom-color:var(--ac)}
.tlk{flex:none;padding:0 9px;font-size:12.5px;font-weight:600;color:var(--mu)}
.tlk.on{color:var(--tx)}
.top .srch{margin-left:auto;flex:0 1 260px}
.g2{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}
@media(min-width:1060px){.g2{grid-template-columns:minmax(0,1fr) 316px}
}
.chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 0 10px;padding:1px 0}
.chips::-webkit-scrollbar{display:none}
.chip{flex:none;padding:6px 12px;border-radius:999px;background:var(--sf);color:var(--mu);font-weight:600;font-size:12px;box-shadow:var(--sh);white-space:nowrap}
.chip.on{background:var(--sel);color:var(--selx)}
.chip b{color:var(--lv);font-size:10px}
details.lg>summary small{margin-left:0}
details.lg>summary .sp1{flex:1}
details.lg>summary .ln{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.fav{font-size:15px;line-height:1;color:var(--mu);padding:0 5px}
.fav.on{color:#f5b800}
details.lg>summary .cnt{color:var(--mu);font-weight:600;min-width:14px;text-align:right}
.gr{display:block}
.mx{border-top:1px solid var(--ln)}
.gr>.mx:first-child{border-top:0}
.mx>summary{list-style:none;cursor:pointer}
.mx>summary::-webkit-details-marker{display:none}
.rw{display:grid;grid-template-columns:46px minmax(0,1fr) 60px minmax(0,1fr) 18px;align-items:center;column-gap:8px;row-gap:3px;min-height:40px;padding:5px 12px;font-size:13px}
.rw:hover{background:var(--soft)}
.rw .t{grid-column:1;grid-row:1;font-size:11.5px;font-weight:700;color:var(--mu);white-space:nowrap}
.mx.lv .t{color:var(--lv)}
.mx.lv .t i{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--lv);margin-right:4px;vertical-align:middle;animation:pl 1.4s infinite}
.rw .tm{display:flex;align-items:center;gap:7px;min-width:0;grid-row:1}
.rw .tm.h{grid-column:2;justify-content:flex-end;text-align:right}
.rw .tm.a{grid-column:4}
.rw .tm>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rw .tm img,.rw .tm .lo{width:18px;height:18px;object-fit:contain;flex:none}
.rw .sc{grid-column:3;grid-row:1;text-align:center;font-weight:800;background:var(--soft);border-radius:4px;padding:3px 0;font-size:12.5px;white-space:nowrap}
.mx.lv .sc{color:var(--lv)}
.rw .w2{font-weight:700}
.rw .lo2{color:var(--mu)}
.rw .ev{display:flex;flex-wrap:wrap;gap:1px 10px;font-size:11.5px;color:var(--mu);min-width:0;line-height:1.5}
.rw .ev:empty{display:none}
.rw .ev b{color:var(--tx);font-weight:700}
.rw .ev i{font-style:normal}
.rw .ev span{white-space:nowrap}
.rw .e1{grid-column:2;grid-row:2;justify-content:flex-end}
.rw .e2{grid-column:4;grid-row:2}
.rw .chev{grid-column:5;grid-row:1;width:14px;height:14px;color:var(--mu)}
.rw .chev:after{content:"";display:block;width:6px;height:6px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);margin:1px 0 0 3px;transition:transform .15s}
.mx[open] .chev:after{transform:rotate(-135deg);margin-top:5px}
.xp{background:var(--soft);padding:10px 12px 12px;font-size:12.5px}
.xl{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin-bottom:6px}
.xl>div{display:flex;flex-direction:column;gap:2px}
.xl>div:first-child{align-items:flex-end;text-align:right}
.xi{color:var(--mu);margin-bottom:4px}
.xl span{display:block}
.xp .pb{display:inline-flex;align-items:center;height:30px;padding:0 12px;border-radius:5px;background:var(--bg);font-weight:600;font-size:12px;margin:6px 8px 0 0}
.xp .pb.p{background:var(--ac);color:#06201a}
@media(min-width:1240px){.rw{grid-template-columns:50px 210px minmax(0,1fr) 62px minmax(0,1fr) 210px 20px}
.rw .t{grid-column:1}
.rw .e1{grid-column:2;grid-row:1;justify-content:flex-start;flex-wrap:nowrap;overflow:hidden}
.rw .tm.h{grid-column:3}
.rw .sc{grid-column:4}
.rw .tm.a{grid-column:5}
.rw .e2{grid-column:6;grid-row:1;flex-wrap:nowrap;overflow:hidden}
.rw .chev{grid-column:7}
}
.box .tabs{display:flex;gap:0;padding:0 6px;margin:0;background:var(--soft);overflow-x:auto;scrollbar-width:none}
.box .tabs label{flex:none;padding:10px 11px;font-weight:600;font-size:12px;color:var(--mu);cursor:pointer;background:none;box-shadow:none;border-radius:0;border-bottom:2px solid transparent}
.rp{display:none}
body:has(#pr-w:checked) #pp-w,body:has(#pr-a:checked) #pp-a,body:has(#pr-m:checked) #pp-m{display:block}body:has(#pr-w:checked) label[for=pr-w],body:has(#pr-a:checked) label[for=pr-a],body:has(#pr-m:checked) label[for=pr-m]{color:var(--tx);border-bottom-color:var(--ac)}
.rw .qp{display:contents}.qp em{grid-column:1;grid-row:2;font-style:normal;font-size:10px;font-weight:800;color:var(--mu);letter-spacing:.5px;text-align:left;align-self:center}.qp button{grid-row:2;height:30px;border-radius:var(--r);background:var(--soft);color:var(--tx);font-size:13px;font-weight:800;border:2px solid transparent;cursor:pointer;padding:0}.qp button[data-v=H]{grid-column:2}.qp button[data-v=D]{grid-column:3}.qp button[data-v=A]{grid-column:4}.qp button:hover{border-color:var(--ac);color:var(--ac)}.qp button.on{border-color:var(--ac);color:var(--ac);background:transparent}
@media(min-width:1240px){.qp em{grid-column:1}.qp button[data-v=H]{grid-column:3}.qp button[data-v=D]{grid-column:4}.qp button[data-v=A]{grid-column:5}}
/* celular y tableta: en la portada los botones de pronóstico van en su propia fila, debajo de los equipos (antes se montaban encima) */
@media(max-width:1239px){.rw.hubr .qp em,.rw.hubr .qp button{grid-row:4;margin-top:6px}.qp button{height:28px;font-size:12px;font-weight:700}}
.bk[data-b=fin] .lg.flat{max-height:268px;overflow-y:auto;overscroll-behavior:contain}.bk[data-b=nx] .lg.flat{max-height:560px;overflow-y:auto;overscroll-behavior:contain}.more2{display:block;margin:2px 0 10px;padding:9px 12px;border-radius:var(--r);background:var(--sf);color:var(--ac);font-size:13px;font-weight:700;text-align:center}
.rk2 .pl{display:flex;align-items:center}.rk2 .pn{display:flex;flex-direction:column;line-height:1.2;min-width:0}.rk2 .pn small{color:var(--mu);font-size:11px;font-weight:500}.rk2 .okc{color:var(--win);font-weight:700}.rk2 .fc{color:#e0566b;font-weight:700}.rk2 tr.top .p{color:var(--ac)}.mine{padding:0}.pd{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;border-top:1px solid var(--ln);font-size:13px}.mine .st3{display:grid;grid-template-columns:repeat(4,1fr);gap:0;text-align:center}.mine .st3>div{padding:12px 4px}.mine .st3 b{display:block;font-size:20px}.mine .st3 span{font-size:11px;color:var(--mu);text-transform:uppercase;letter-spacing:.5px}
details.mx.ft>summary{box-shadow:inset 3px 0 0 var(--ac)}
.pb.fw{background:var(--soft);color:var(--tx)}.pb.fw.on{color:var(--ac)}.mcard{display:block;width:100%;height:auto;border-radius:var(--r);margin:0 0 8px}
.fw1{margin-top:8px;padding:6px 12px;border-radius:var(--r);background:var(--soft);color:var(--tx);font-size:12px;font-weight:700;border:0;cursor:pointer}.fw1.on{color:var(--ac)}.mh2 .pb{padding:7px 12px;border-radius:var(--r);background:var(--soft);color:var(--tx);font-size:12px;font-weight:700;border:0;cursor:pointer}
.mine .mh2{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 10px}.mine .mh2 .pb{font-size:12px}
.tbar{display:grid;grid-template-columns:minmax(0,90px) 1fr minmax(0,90px);gap:10px;align-items:center;padding:10px 12px 0;font-size:11px;color:var(--mu)}.tbar .tl0,.tbar .tl1{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tbar .tl1{text-align:right}
.tbl{position:relative;height:48px}.tbl::before{content:'';position:absolute;left:0;right:0;top:50%;height:2px;background:var(--ln)}.tbl .ht{position:absolute;top:28%;bottom:28%;width:2px;background:var(--mu);opacity:.5}
.tbm{position:absolute;transform:translateX(-50%);border-radius:50%;outline-offset:2px}.tbm.h{top:2px}.tbm.a{bottom:2px}.tbm.g{width:16px;height:16px;background:var(--ac);box-shadow:0 0 0 2px var(--sf)}.tbm.y,.tbm.r{width:9px;height:13px;border-radius:2px}.tbm.y{background:#f5c518}.tbm.r{background:#e0334d}
.tbs{display:grid;grid-template-columns:minmax(0,90px) 1fr minmax(0,90px);gap:10px;padding:0 12px 6px;font-size:10px;color:var(--mu)}.tbs>div{display:flex;justify-content:space-between}
.av{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;margin-right:10px;font-size:12px;flex:none;font-weight:800;color:#fff;overflow:hidden;vertical-align:middle}.av img{width:100%;height:100%;object-fit:cover}
.rules>div{display:flex;justify-content:space-between;padding:7px 10px;border-top:1px solid var(--ln);font-size:13px}.rules b{color:var(--ac)}
.pred{padding:0 0 10px}.pred .pq{padding:8px 12px 2px;font-size:12px;color:var(--mu);font-weight:700}.pred .pr{display:flex;gap:6px;padding:4px 12px;flex-wrap:wrap}.pred .pr button,.pred .pr label{flex:1;min-width:70px;padding:8px 6px;border-radius:var(--r);background:var(--soft);color:var(--tx);font-size:13px;font-weight:700;border:2px solid transparent;cursor:pointer;text-align:center}.pred .pr button.on{border-color:var(--ac);color:var(--ac)}.pred .pr input[type=number]{width:60px;padding:8px;text-align:center;font-size:16px;font-weight:800;background:var(--soft);color:var(--tx);border:2px solid transparent;border-radius:var(--r)}.pred .pr .vs2{align-self:center;color:var(--mu);font-weight:800}.pred .go{margin:8px 12px 0;padding:10px;width:calc(100% - 24px);border-radius:var(--r);background:var(--ac);color:#fff;font-weight:800;font-size:14px;border:0;cursor:pointer}.pred .go:disabled{opacity:.55}.pred .ok{margin:6px 12px 0;font-size:12px;color:var(--win)}.pred .pd{display:flex;justify-content:space-between;padding:5px 12px;font-size:13px}.pred .hit1{color:var(--win)}.pred .hit0{color:var(--mu);text-decoration:line-through}.pred .hitv{color:var(--mu)}
body:has(#rt-t:checked) #rp-t,body:has(#rt-g:checked) #rp-g,body:has(#rt-p:checked) #rp-p{display:block}
body:has(#rt-t:checked) label[for=rt-t],body:has(#rt-g:checked) label[for=rt-g],body:has(#rt-p:checked) label[for=rt-p]{color:var(--tx);border-bottom-color:var(--ac)}
.rp .rh{padding:8px 12px 2px;font-size:12px;font-weight:700}
.rp>a{display:flex;align-items:center;gap:8px;padding:7px 12px;font-size:13px;border-top:1px solid var(--ln)}
.rp>a small{margin-left:auto;color:var(--mu)}
.rp>a:hover{background:var(--soft)}
.lc{flex:1 0 244px}
.lc .r s{text-decoration:none;font-size:11px;font-weight:500;color:var(--mu);flex:none}
@media(max-width:700px){.top .w{flex-wrap:wrap;height:auto;padding-top:6px;padding-bottom:0;row-gap:0}
.top .brand{order:1}
.top .srch{order:2;flex:1 1 auto;margin-left:8px}
.top .ib{order:3}
.tlk{display:none}
.sptd{order:4;flex:0 0 100%;height:38px;margin:0}
.sptd a{padding:0 12px}
.rw{grid-template-columns:42px minmax(0,1fr) 54px minmax(0,1fr) 16px;padding:6px 8px;column-gap:6px}
.rw .ev span{white-space:normal}
.top .srch{flex:1 1 0;min-width:0}
details.lg>summary small:not(.cnt):not(.lvc),details.lg>summary a.mu{display:none}
details.lg>summary .lvc{white-space:nowrap}
.rw .tm img,.rw .tm .lo{width:16px;height:16px}
.lc{flex:0 0 78%}
.xl{gap:4px 12px}
}
`
  // direcciones absolutas con el dominio real: el servidor cambia __ORIGIN__ (y __ORIGIN_ENC__ dentro de enlaces para compartir)
  const encU = s => encodeURIComponent(s).replace(/__ORIGIN__/g, '__ORIGIN_ENC__')
  const KW_BASE = ['resultados de fútbol', 'marcadores en vivo', 'partidos de hoy', 'tabla de posiciones', 'goleadores', 'ligas de fútbol', 'estadísticas de fútbol', 'fútbol en vivo', 'resultados en vivo', 'calendario de partidos']
  // rediseño: paleta oscura de la referencia, menú izquierdo con íconos planos y banner. Solo estilo y marco: el contenido de cada página no cambia. Se apaga con designOld: true
  const dupv = h => S().designOld === true ? h : h + `<span class="dup" aria-hidden="true" style="display:contents">${h.replace(/<a /g, '<a tabindex="-1" ')}</span>`
  const pfFrame = (name, lt, active) => {
    const icp = require('./preview').ic, stg = S(), im = u => /^(https:\/\/|\/)[^\s"'<>]{1,300}$/.test(u || '') ? u : '', lg = im(stg.logoDark || stg.logoLight)
    const sp = [['/partidos/futbol', 'Fútbol', 'futbol'], ...Object.keys(SP).map(k => ['/partidos/' + k, SP[k].es, k])]
    const LGN = { 'eng.1': 'Premier League', 'esp.1': 'LaLiga', 'ita.1': 'Serie A', 'ger.1': 'Bundesliga', 'fra.1': 'Ligue 1', 'mex.1': 'Liga MX', 'col.1': 'Liga BetPlay', 'arg.1': 'Liga Argentina', 'bra.1': 'Brasileirão', 'usa.1': 'MLS', 'por.1': 'Primeira Liga', 'ned.1': 'Eredivisie' }
    const lgs = String(stg.portLigas ?? 'eng.1,esp.1,ita.1,ger.1,fra.1').split(',').filter(Boolean).slice(0, 8).map(x => [x, LGN[x] || (db.prepare('SELECT league FROM match_archive WHERE slug = ? LIMIT 1').get(x)?.league) || x])
    const top = `<header class="pf-top"><a class="pf-lg" href="/partidos">${lg ? `<img src="${esc(lg)}" alt="${esc(name)}">` : esc(name)}</a><a href="/partidos"${active === 'i' ? ' class="on"' : ''}>Inicio</a><a href="/partidos/resultados">Resultados</a><a href="/ligas"${active === 'l' ? ' class="on"' : ''}>Ligas</a>${stg.leaguesOn === true ? `<a href="/partidos/amigos"${active === 'a' ? ' class="on"' : ''}>Amigos</a>` : ''}<a href="/">Mapa</a>${stg.pronosOn === false ? '' : `<a href="/partidos/pronosticos"${active === 'p' ? ' class="on"' : ''}>Pronósticos</a>`}<span class="pf-q"><input type="search" data-search placeholder="Buscar equipos, ligas..." aria-label="Buscar equipo o liga"></span><span class="au" data-auth></span><button class="av" data-snd type="button" aria-label="Sonido de los partidos"></button></header>`
    const sd = `<aside class="pf-sd"><a href="/partidos"${active === 'i' ? ' class="on"' : ''}>${icp('futbol', 16)}Inicio</a>${sp.map(x => `<a href="${x[0]}"${active === x[2] ? ' class="on"' : ''}>${icp(x[2], 16)}${esc(x[1])}</a>`).join('')}<h4>Mis ligas</h4>${lgs.map(x => { const lo = LOGOS.get(x[0]) && img(LOGOS.get(x[0])); return `<a href="/liga/${x[0]}">${lo ? `<img src="${esc(lo)}" alt="" width="16" height="16">` : icp('trofeo', 16)}${x[1]}</a>` }).join('')}<h4>Herramientas</h4><a href="/ligas"${active === 'l' ? ' class="on"' : ''}>${icp('trofeo', 16)}Clasificaciones</a><a href="/partidos">${icp('calendario', 16)}Calendario</a>${stg.pronosOn === false ? '' : `<a href="/partidos/pronosticos"${active === 'p' ? ' class="on"' : ''}>${icp('estrella', 16)}Pronósticos</a>`}${stg.leaguesOn === true ? `<a href="/partidos/amigos"${active === 'a' ? ' class="on"' : ''}>${icp('trofeo', 16)}Ligas de amigos</a>` : ''}<a href="/">${icp('vivo', 16)}Mapa de partidos</a></aside>`
    return { top, sd }
  }
  const SKINCSS = `@font-face{font-family:Poppins;font-weight:100 599;font-display:swap;src:url(/fonts/poppins-latin-400-normal.woff2) format('woff2')}@font-face{font-family:Poppins;font-weight:600 900;font-display:swap;src:url(/fonts/poppins-latin-500-normal.woff2) format('woff2')}
html:root,html:root[data-theme]{--bg:#06142e;--sf:#0f2547;--tx:#e8eef9;--mu:#9fb3d1;--ln:#ffffff24;--lk:#38bdf8;--soft:#12305c;--sel:var(--ac2);--selx:#fff;--hl:#ffffff12;--ac:#22d3ee;--win:#22d3ee;--r:4px}
html,body,body *{font-family:Poppins,system-ui,sans-serif!important;letter-spacing:0!important}
body{background:radial-gradient(900px 420px at 55% -60px,#1d4ed866,transparent),#06142e!important;font-weight:400}
b,strong,h1,h2,h3,h4,h5,h6,th{font-weight:500!important}
.top,.v2s,.v2f,.bnav{background:#071a3a!important;border-color:#ffffff24!important}
.top a.on,.sptd a.on,.v2s a.on{background:var(--ac2)!important;color:#fff!important;border-radius:4px!important}
.v2s{background:linear-gradient(180deg,#0f3d78,#08203f)!important}
.box,.lg,.lu,.note,.g3>*,.v2c,.card,.cd,section.box{background:linear-gradient(135deg,#ffffff1c,#ffffff0a)!important;border:1px solid #ffffff24!important;border-radius:4px!important;box-shadow:none!important}
.box h4,.lg h3,.tb{background:#12305c!important;color:#e8eef9!important;text-transform:uppercase;font-size:12.5px!important;letter-spacing:.04em!important}
.pf-top{display:flex;align-items:center;gap:6px;padding:0 18px;height:52px;background:#071a3a;border-bottom:1px solid #ffffff24;position:sticky;top:0;z-index:20}.pf-top a{padding:7px 12px;color:#c7d6ee;border-radius:4px}.pf-top a.on{background:var(--ac2);color:#fff}.pf-lg{margin-right:14px;font-size:20px;color:#fff!important;padding:0!important}.pf-lg img{height:26px;display:block}.pf-q{margin-left:auto}.pf-q input{width:300px;background:#ffffff14;border:1px solid #ffffff24;color:#fff;padding:8px 12px;border-radius:4px}
.pf-sd{display:flex;flex-direction:column;gap:1px;padding:8px;border:1px solid #ffffff24;border-radius:4px;background:linear-gradient(180deg,#0f3d78,#08203f);align-self:start;position:sticky;top:62px}.pf-sd a{display:flex;gap:9px;align-items:center;padding:8px 10px;border-radius:4px;color:#c7d6ee}.pf-sd a.on{background:var(--ac2);color:#fff}.pf-sd a img{width:16px;height:16px;object-fit:contain}.pf-sd h4{font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;color:#7dd3fc;padding:10px 10px 3px}
body:has(.pf-top) .pg.v2g{display:grid!important;grid-template-columns:210px minmax(0,1fr);gap:12px;padding:12px;max-width:1700px;margin:0 auto}body:has(.pf-top) .pg.v2g>.w{max-width:none!important;padding:0!important;margin:0!important}
body:has(.pf-top) .bnav,body:has(.pf-top) .v2f{display:none!important}
body:has(.pf-top){min-height:100vh;display:flex;flex-direction:column}body:has(.pf-top) .pg{flex:1;width:100%}body:has(.pf-top) footer{background:#050f22!important;border-top:1px solid #ffffff24!important;color:#9fb3d1!important}
body:has(.pf-top) .hrow h1,body:has(.pf-top) .pg h1{display:block!important;font-size:20px!important;font-weight:500!important;margin:0 0 6px}
body:has(.pf-top) .tabs label{background:#ffffff12!important;color:#cfdcf1!important}body:has(.pf-top) label[for=pr-w],body:has(.pf-top) label[for=pr-a],body:has(.pf-top) label[for=pr-m]{border-bottom:2px solid transparent}
body:has(#pr-w:checked) label[for=pr-w],body:has(#pr-a:checked) label[for=pr-a],body:has(#pr-m:checked) label[for=pr-m]{background:var(--ac2)!important;color:#fff!important}
.rg a,.rg>a{background:linear-gradient(135deg,#ffffff1c,#ffffff0a)!important;border:1px solid #ffffff24!important;border-radius:4px!important}
a:hover{cursor:pointer}
body:has(.pf-top) .rg{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))!important;gap:8px!important}
.lg h3,.lg .hd,section.lg>h3{padding:9px 12px;margin:0;font-size:12.5px!important}table.tb{width:100%}table.tb th{color:#9fb3d1;font-weight:400!important;text-transform:uppercase;font-size:11px}table.tb td,table.tb th{padding:7px 10px;border-top:1px solid #ffffff1a}
.rw,.mrow,.gr>a{background:#f1f5fb!important;color:#0b1b33!important;border-top:1px solid #dbe3f0}
.pn,.side,main{min-width:0}
button,.btn,input,select,.f+label,.chip,.pill,a.main,.main{border-radius:4px!important}
.main,button.main,.on:not(a){background:var(--ac2)!important;color:#fff!important}
.v2s h5,.v2s .hd,.v2s>b,.v2s>strong,.v2s a:first-child{color:#e8eef9!important}.v2s [class*=h],.v2s div>b{background:#12305c!important;color:#7dd3fc!important;border-radius:4px!important}
.lg h3,.lu h3{color:#7dd3fc!important}a.all,.v2s a[href='/ligas']{color:#7dd3fc!important}
`
  const V2CSS = `html:root,html:root[data-theme]{color-scheme:dark;--bg:#050c14;--sf:#0a1624;--tx:#eaf1f9;--mu:#8da0b8;--ln:#ffffff0d;--lk:#1fe07a;--soft:#0e1d2f;--sel:#1fe07a;--selx:#04200f;--hl:rgba(255,255,255,.07);--sh:none;--ac:#1fe07a;--win:#1fe07a;--r:12px}
.top{background:#050c14;border-bottom:1px solid #ffffff12;box-shadow:none}.top .w{max-width:none;padding:0 18px;height:54px}
.sptd a,.tlk{color:#c7d3e2;font-weight:600}.sptd a.on,.tlk.on{color:#1fe07a}
.v2g{display:grid;grid-template-columns:168px minmax(0,1fr);align-items:stretch}.v2g>.w{max-width:none;width:100%;box-sizing:border-box;padding:0 12px}
.v2s{min-height:calc(100vh - 54px);background:#07101b;border-right:1px solid #ffffff12;padding:10px 8px;box-sizing:border-box}
.v2h{display:flex;align-items:center;gap:8px;font-weight:800;color:#1fe07a;padding:8px;background:#0a2a1d;border-radius:8px;margin:0 0 6px}.v2h.g{color:#ffc83d;background:#2a2208;margin-top:12px}
.v2s a{display:flex;align-items:center;gap:8px;padding:7px 8px;color:#c7d3e2;font-weight:600;border-radius:6px}.v2s a:hover,.v2s a.on{background:#0e2a3a;color:#fff}.v2s svg{flex:none;color:#8da0b8}.v2s a.on svg{color:#1fe07a}
.v2s .mas{color:#1fe07a}.v2s .am{color:#ffc83d}.v2p{margin-top:14px;border:1px solid #6b5416;border-radius:10px;background:linear-gradient(160deg,#2a2208,#0a1624);text-align:center;padding:12px 6px}.v2p svg{color:#ffc83d}.v2p b{display:block;font-size:12px;margin:6px 0 8px}.v2p a{display:inline-block;background:#1fe07a;color:#04200f;font-weight:800;border-radius:8px;padding:7px 14px;font-size:12px}
.v2hero{height:112px;margin:0 -12px 10px;background:radial-gradient(ellipse at 78% 40%,#e9f3ff 0,#9ec6e8 6%,#1f6a55 22%,#0b2f3a 52%,#050c14),repeating-linear-gradient(90deg,#0a3a2c 0 40px,#0c4331 40px 80px);display:flex;align-items:center;padding:0 22px;position:relative;overflow:hidden}
.v2hero i{font-weight:900;font-size:34px;letter-spacing:-1px;display:block}.v2hero h1{font-size:19px;font-weight:900;line-height:1.1;margin:2px 0 0;max-width:300px}.v2hero svg{width:96px;height:96px;position:absolute;right:12%;top:50%;transform:translateY(-50%);color:#e9f3ff;opacity:.9}
.lg,.box,.rp,.note{border-radius:12px;border:1px solid #ffffff12}footer{display:none}
.v2hub>.w{grid-auto-flow:row dense;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:12px;align-content:start}:where(.v2hub>.w>*,.v2hub .g2>main>*,.v2hub .g2>aside>*){grid-column:span 12;order:20;min-width:0}
.v2hub .g2,.v2hub .g2>main,.v2hub .g2>aside{display:contents}
.v2hub .v2hero{order:0;margin:0 -12px}.v2hub .hrow{order:1}.v2hub #live-wrap{order:3}.v2hub .bar2{order:4}.v2hub [data-spchips]{order:5}.v2hub .lp{order:6;margin:0;width:100%;max-width:none;box-sizing:border-box;padding:10px 12px 8px;border:1px solid #ffffff12;border-radius:12px;background:linear-gradient(180deg,#0a2a3c,#07121e)}.v2hub .lp-g{grid-template-columns:200px minmax(0,1fr) 200px}.v2hub .lp-f svg{max-height:none;margin:0}.v2hub .lp-x{max-height:330px;overflow:hidden}
.v2hub .v2tabs{order:7;display:flex;gap:20px;border-bottom:1px solid #ffffff12;padding:0 6px;overflow-x:auto}.v2tabs a{padding:9px 0;color:#8da0b8;font-weight:700;white-space:nowrap}.v2tabs a.on{color:#1fe07a;border-bottom:2px solid #1fe07a}
.v2hub .v2lv{order:8;grid-column:span 6;overflow-x:auto}.v2hub .v2nx{order:8;grid-column:span 6;overflow-x:auto;align-self:start}
.v2hub .v2cl{order:9;grid-column:span 4}.v2hub .v2sc{order:9;grid-column:span 4}
.v2hub .mbig{order:10}.v2hub .v2res{order:9;grid-column:span 4}.v2hub .lgt{order:11;grid-column:span 12}
.v2hub .g2>aside>.box:not(.v2cl):not(.v2res):not(.v2sc){order:30}
.v2hub .v2hero+*{margin-top:0}
@media(max-width:1000px){.v2hub>.w{display:block}.v2hub .g2,.v2hub .g2>main,.v2hub .g2>aside{display:block}}
.cv2{display:flex;flex-direction:column;gap:5px;flex:0 0 232px;padding:10px 12px;background:#0b2418 center/cover;border:1px solid #ffffff12;border-radius:12px;text-align:left;align-items:stretch}
.cv2:hover{border-color:#1fe07a}.cv-h{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#8da0b8;gap:6px}.cv-h em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cv-live{color:#1fe07a;font-size:11px}
.cv-r{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:700}.cv-t{display:flex;align-items:center;gap:8px;min-width:0}.cv-t img,.cv-t .cr{width:22px;height:22px;flex:none}.cv-t b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}.cv-s{font-size:16px}.cv-r.gana .cv-s{color:#fff}.cv-r:not(.gana) .cv-s{color:#c7d3e2}
.cv-f{font-size:11px;font-weight:800;color:#8da0b8;display:flex;align-items:center;gap:5px}.cv-f.lv{color:#1fe07a}.cv-f i{width:7px;height:7px;border-radius:50%;background:#1fe07a;display:inline-block}.cv-f.nx{color:#c7d3e2}
.livebox h2{font-size:15px;font-weight:800;text-transform:none;letter-spacing:0;color:#eaf1f9}.livebox h2 i{background:#1fe07a}
.hrow h1{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}.hrow{padding:2px 4px}.hrow .sub{font-size:14px;font-weight:700;color:#eaf1f9}
.chips[data-spchips] .chip{display:inline-flex;align-items:center;justify-content:center;gap:7px}.chips[data-spchips] .chip svg{flex:none}.v2hub .v2nx .mx,.v2hub .v2nx .gr{min-width:0}.v2hub .v2nx{overflow:hidden}.chips[data-spchips] .chip[data-sp=futbol] svg{color:#1fe07a}.chips[data-spchips] .chip[data-sp=baloncesto] svg{color:#f59e0b}.chips[data-spchips] .chip[data-sp=beisbol] svg{color:#60a5fa}.chips[data-spchips] .chip[data-sp=hockey] svg{color:#22d3ee}.chips[data-spchips] .chip[data-sp=nfl] svg{color:#d97706}.chips[data-spchips] .chip[data-sp=tenis] svg{color:#a3e635}.chips[data-spchips] .chip[data-sp=mma] svg{color:#ef4444}
.v2hub .lcs{display:grid!important;grid-auto-flow:column;grid-auto-columns:minmax(232px,1fr);gap:10px;overflow-x:auto;scrollbar-width:none;padding:0}.v2hub .lcs::-webkit-scrollbar{display:none}.v2hub .lcs>.lc{width:auto!important;flex:none!important;min-width:0}
.v2hub .lw{position:relative}.v2hub .sl{width:26px;height:26px;border-radius:50%;background:#0a1624e6;border:1px solid #ffffff12;color:#fff;z-index:2}.v2hub .sl.l{left:-8px}.v2hub .sl.r{right:-8px}
.v2hub .livebox{margin:0}.v2hub .livebox h2{margin:0 0 8px}.v2hub .bk,.v2hub .lgt,.v2hub .mbig{margin:0}
.v2hub .v2cl,.v2hub .v2res,.v2hub .v2nx,.v2hub .v2lv{align-self:stretch!important}.v2hub .v2cl,.v2hub .v2res{margin:0}.v2hub .v2cl .rp,.v2hub .v2res .kp2{height:auto}
.v2hub>.w{gap:10px}.v2hub .v2hero{margin-bottom:0}.v2hub .hrow{margin:0}.v2hub .bar2{margin:0}.v2hub .chips[data-spchips]{margin:0}
.v2hub .lg.flat,.v2hub .lg{margin:0}
.v2hub .v2lv,.v2hub .v2nx{display:flex;flex-direction:column}.v2hub .v2lv>.lg,.v2hub .v2nx>.lg{flex:1;margin:0}.v2hub .v2lv .lg.flat,.v2hub .v2nx .lg.flat{flex:1}
.v2hub .v2cl,.v2hub .v2res{display:flex;flex-direction:column}.v2hub .v2cl>.rp{flex:1}.v2hub .v2res>.kp2{flex:1;align-content:start}
.chips[data-spchips]{background:#0a1624;border:1px solid #ffffff12;border-radius:10px;padding:6px;gap:4px;display:flex;overflow-x:auto}.chips[data-spchips] .chip{flex:1;justify-content:center;background:transparent;border-radius:7px;font-weight:700;color:#c7d3e2;white-space:nowrap}.chips[data-spchips] .chip.on{background:#0e2a3a;color:#fff;box-shadow:inset 0 -2px #1fe07a}.chips[data-spchips] .chip::before{display:none}
.lc{border:1px solid #ffffff12;border-radius:12px}.hrow h1{font-size:15px;font-weight:800}
.v2f{margin-top:18px;border-top:2px solid #1fe07a;background:#050c14;padding:20px 24px;display:grid;grid-template-columns:1.3fr repeat(4,1fr) 1fr;gap:20px;font-size:12px;color:#8da0b8}.v2f h6{color:#fff;font-size:12px;margin:0 0 6px}.v2f a{display:block;padding:2px 0}.v2f .lg1{font-weight:900;font-style:italic;font-size:26px;color:#fff;display:block}.v2f .soc{display:inline-block;width:26px;height:26px;border-radius:50%;background:#12253a;margin-right:8px}.v2c{border-top:1px solid #ffffff12;padding:8px 24px;display:flex;justify-content:space-between;color:#8da0b8;font-size:11px;background:#050c14}
@media(max-width:1000px){.v2f{grid-template-columns:1fr 1fr}}
@media(max-width:1000px){.v2g{grid-template-columns:minmax(0,1fr);overflow-x:hidden}.v2g>.w{min-width:0}.v2s{display:none}.v2hero{margin:0 -12px 10px}}
.v2hero.med{background-color:#050c14}.v2hero .hv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}.v2hero.med:before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#050c14d9,#050c1466 60%,#050c1499);z-index:1}.v2hero .ht{position:relative;z-index:2}
/* sin franjas verdes y con esquinas poco redondeadas en todo el portal */
html:root{--r:5px}
.sptd a.on,.top nav a.on,.tlk.on{border-bottom-color:transparent!important;box-shadow:none!important;background:#0e2a3a;color:#1fe07a;border-radius:5px}
.box .tabs label,.tabs label{border-bottom-color:transparent!important}
body:has(#rt-t:checked) label[for=rt-t],body:has(#rt-g:checked) label[for=rt-g],body:has(#rt-p:checked) label[for=rt-p],body:has(#pr-w:checked) label[for=pr-w],body:has(#pr-a:checked) label[for=pr-a],body:has(#pr-m:checked) label[for=pr-m]{border-bottom-color:transparent!important;color:#1fe07a!important;background:#0e2a3a!important}
.sph:before{display:none!important}.sph{margin-left:2px}
.chips[data-spchips] .chip.on,.chip.on{box-shadow:none!important}.v2tabs a.on{border-bottom:0!important;background:#0e2a3a;padding:9px 12px;border-radius:5px}.v2tabs a{padding:9px 12px;border-radius:5px}
.v2f,footer{border-top:1px solid #ffffff12!important}
.lg,.box,.rp,.note,.lc,.mcard,.cv2,.lp,.chips[data-spchips],.motd,.lgt-i,.lg-banner,.v2p,.v2h,.v2s a,.chip,.livebox .lc,.v2hub .lp,.shr a,.srch,.ib,.btn,.f-lbl,.grp label,.bar2 .grp,.dn a,.v2hub .sl,.pg button,.pg .tg,.mx,.lg-it,.lg-f,.lg-pay,.v2hero,.spons,.kp2>div{border-radius:5px!important}
.v2hub .lp{border-radius:5px!important}.v2s a{border-radius:4px!important}
.lp-fl{fill:#fff;opacity:0;animation:lpfl 2.4s ease-in-out infinite}@keyframes lpfl{0%,86%,100%{opacity:0}90%{opacity:1}94%{opacity:.2}}
.lp-f svg{filter:saturate(1.1) contrast(1.04)}
.lp-vid{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:fill;pointer-events:none}.lp-f svg{position:relative}.lp-pos{display:none!important;position:absolute;left:50%;top:22%;margin-left:36px;pointer-events:none;color:#fff;text-shadow:0 2px 8px #000a;line-height:1.1}.lp-pos b{display:block;font-size:clamp(14px,2.2vw,24px);font-weight:800}.lp-pos span{font-size:clamp(11px,1.5vw,16px);opacity:.9}.lp-pos:empty{display:none}
.lp-f svg{border-radius:6px}
/* sin alineaciones publicadas: la cancha ocupa todo el ancho, sin columnas vacias */
.v2hub .lp-g:has(.lp-x .na){grid-template-columns:minmax(0,1fr)!important}.v2hub .lp-x:has(.na){display:none}
.v2hub .lp-g>.lp-m{min-width:0}
.sp-stage{order:6;margin:0;padding:10px 12px 8px;border-radius:12px;border:1px solid #ffffff12;background:linear-gradient(180deg,#0a1830,#14284a 45%,#0a1624);color:#fff;min-width:0}
.sp-hd{text-align:center;font-size:11px;font-weight:700;letter-spacing:.9px;text-transform:uppercase;color:#cfd8e6;margin-bottom:6px}.sp-hd a{color:#1fe07a;margin-left:8px}
.sp-cv{display:block;width:100%;aspect-ratio:1000/524;border-radius:8px;margin-top:8px}.sp-note{text-align:center;font-size:11px;color:#8da0b8;margin-top:6px}
body.has-stage .lp{display:none!important}
/* filas de las cajas de media pantalla: equipos con logos grandes, sin columnas en 0 */
.v2hub:not(:has(.v2lv)) .v2nx{grid-column:span 12}
.v2hub:not(:has(.v2nx)) .v2lv{grid-column:span 12}
.v2hub .v2nx .rw.hubr,.v2hub .v2lv .rw.hubr{grid-template-columns:minmax(0,1fr) 64px minmax(0,1fr) 20px;row-gap:6px;padding:9px 12px}
.v2hub .v2nx .rw.hubr .tl2,.v2hub .v2lv .rw.hubr .tl2{grid-column:1/-1;grid-row:1;flex-direction:row;align-items:center;gap:8px}
.v2hub .v2nx .rw.hubr .tm.h,.v2hub .v2lv .rw.hubr .tm.h{grid-column:1;grid-row:2}.v2hub .v2nx .rw.hubr .sc,.v2hub .v2lv .rw.hubr .sc{grid-column:2;grid-row:2}
.v2hub .v2nx .rw.hubr .tm.a,.v2hub .v2lv .rw.hubr .tm.a{grid-column:3;grid-row:2}.v2hub .v2nx .rw.hubr .chev,.v2hub .v2lv .rw.hubr .chev{grid-column:4;grid-row:2}
.v2hub .v2nx .rw.hubr .e1,.v2hub .v2nx .rw.hubr .e2,.v2hub .v2lv .rw.hubr .e1,.v2hub .v2lv .rw.hubr .e2{display:none}
.v2hub .v2nx .rw.hubr .qp,.v2hub .v2lv .rw.hubr .qp{grid-column:1/-1;grid-row:3;display:flex;gap:6px;align-items:center}
.v2hub .v2nx .rw.hubr .qp em,.v2hub .v2lv .rw.hubr .qp em{flex:none;font-size:10px;min-width:40px}
.v2hub .v2nx .rw.hubr .qp button,.v2hub .v2lv .rw.hubr .qp button{flex:1;grid-column:auto;grid-row:auto;height:30px;white-space:nowrap}
/* logos de equipos mas grandes en todas las filas */
.v2g .rw .tm img,.v2g .rw .tm .lo{width:28px;height:28px}.v2g .rw .tm .lo.ini{font-size:10px}.v2g .rw .tm>span:not(.lo){font-size:14px;font-weight:700}
.v2g .cv-t img,.v2g .cv-t .cr{width:28px;height:28px}
.gsp{display:flex;align-items:center;gap:8px;min-width:0}.gsp b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-transform:none;letter-spacing:0;font-size:13px}
.gsp em{position:relative;width:34px;height:34px;flex:none;border-radius:50%;overflow:hidden;background:#ffffff14;display:block}
.gsp em i,.gsp em img{position:absolute;inset:0;width:100%;height:100%;display:grid;place-items:center;font-style:normal;font-size:11px;font-weight:800;color:#c7d3e2}
.gsp em img{object-fit:cover;object-position:top}
.v2sc .tb{table-layout:fixed;width:100%}.v2sc .tb th:nth-child(1),.v2sc .tb td:nth-child(1){width:26px}.v2sc .tb th:nth-child(3),.v2sc .tb td:nth-child(3){width:25%;overflow:hidden;text-overflow:ellipsis}.v2sc .tb th:nth-child(4),.v2sc .tb td:nth-child(4){width:28px}.v2sc .tb th:nth-child(5),.v2sc .tb td:nth-child(5){width:44px}
.v2sc .tb td{padding:5px 4px}
.v2g .rw .tm img,.v2g .rw .tm .lo{width:38px;height:38px}.v2g .rw .tm .lo.ini{font-size:12px}.v2g .rw{min-height:60px}.v2g .rw .tm>span:not(.lo){font-size:15px}
.v2g .cv-t img,.v2g .cv-t .cr{width:34px;height:34px}
.sp-stage.sp-m{margin:12px 0;order:0}
.v2hub .v2lv.sm,.v2hub:has(.v2lv.sm) .v2nx{grid-column:span 12}
.v2hub .v2lv.sm .lg.flat,.v2hub:has(.v2lv.sm) .v2nx .lg.flat{max-height:none;overflow:visible}
.v2hub .v2lv.sm .gr,.v2hub:has(.v2lv.sm) .v2nx .gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:0 12px;align-items:start}
.v2hub:has(.v2lv.sm) .v2nx .lg.flat{max-height:640px;overflow-y:auto}
/* alineaciones en vidrio */
.v2hub .lp-x{background:#ffffff0c;-webkit-backdrop-filter:blur(14px) saturate(150%);backdrop-filter:blur(14px) saturate(150%);border:1px solid #ffffff14;box-shadow:0 10px 30px #00000055,inset 0 1px 0 #ffffff14;border-radius:8px}
.v2hub .lp-x h4{color:#1fe07a}.v2hub .lp-x li b{background:#ffffff12;color:#1fe07a}.v2hub .lp-x li span{background:#ffffff09}.v2hub .lp-x h5{color:#8da0b8}
.v2hub .lp{background:linear-gradient(180deg,#0a1830,#14284a 45%,#0a1624)!important}.v2hub .lp-f svg{overflow:visible}.v2hub .lp-x,.v2hub .lp-top,.v2hub .lp-hd{position:relative;z-index:3}.v2hub .lp-f{z-index:1}.v2hub .lp-tl,.v2hub .lp-c{position:relative;z-index:3}
/* fila de 3 cajas iguales */
.v2hub .v2cl,.v2hub .v2sc,.v2hub .v2res{align-self:stretch!important;margin:0!important;display:flex;flex-direction:column}.v2hub .v2cl>.rp,.v2hub .v2cl>.lg{flex:1}.v2hub .kpx{grid-template-columns:1fr 1fr!important;flex:1}
/* sin goleadores: dos cajas de la mitad cada una, sin hueco */
.v2hub:not(:has(.v2sc)) .v2cl{grid-column:span 6}.v2hub:not(:has(.v2sc)) .v2res{grid-column:span 6}.v2hub:not(:has(.v2sc)) .kpx{grid-template-columns:repeat(3,1fr)!important}
@media(max-width:1000px){.v2hub .v2cl,.v2hub .v2sc,.v2hub .v2res{grid-column:auto!important}}
/* vidrio, menos contornos, sliders animados */
body{background:radial-gradient(900px 520px at 12% -6%,#12506a55,transparent 62%),radial-gradient(800px 520px at 92% 8%,#1fe07a1c,transparent 62%),radial-gradient(1000px 700px at 50% 115%,#2a3f8a44,transparent 60%),#050c14;background-attachment:fixed}
.lg,.box,.rp,.note,.chips[data-spchips],.kp2>div,.v2tabs,.v2s,.top,.lp,.v2p{background:#ffffff0a!important;-webkit-backdrop-filter:blur(14px) saturate(150%);backdrop-filter:blur(14px) saturate(150%);border:1px solid #ffffff12!important;box-shadow:0 10px 30px #00000055,inset 0 1px 0 #ffffff14!important}
.top{background:#050c14b3!important;border-width:0 0 1px!important;border-radius:0!important}.v2s{border-width:0 1px 0 0!important;border-radius:0!important;box-shadow:none!important}
.v2hub .lp{background:linear-gradient(180deg,#0a2a3c99,#07121e99)!important}
.box h4,details.lg>summary,.lg>h3,.box .tabs{background:#ffffff08!important}
.tb td,.box>a,.tl li,.kp2>div,.sb,.sbl,.mx,.ms,.rp>a,.rules>div{border-top-color:#ffffff0a!important}.kp2>div{border:1px solid #ffffff12!important}
.tb td.rk{border-left-color:transparent!important}
.v2hub .v2tabs{border:0!important;display:inline-flex;justify-self:start;gap:4px;padding:6px!important;border-radius:8px!important}.v2hub .v2tabs a{padding:8px 14px!important}.v2hub .v2tabs a.on{background:#1fe07a24!important;color:#1fe07a}
.box .tabs{padding:8px 8px 6px!important;gap:4px!important;border-bottom:0!important}.box .tabs label{padding:7px 13px!important;border-radius:6px!important;border:0!important}
/* Ligas de hoy: slider que se mueve solo */
.lgt-m{overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent);mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)}
.lgt-m .lgt-g{display:flex;width:max-content;gap:0;animation:lgtm var(--d,40s) linear infinite}
.lgt-m:hover .lgt-g{animation-play-state:paused}
.lgt-m .lgt-i{flex:0 0 190px;margin-right:12px;border:1px solid #ffffff14;transition:transform .25s,box-shadow .25s}
.lgt-m .lgt-i:hover{transform:translateY(-4px) scale(1.03);box-shadow:0 12px 26px #0009,0 0 0 1px #ffffff2a}
.lgt-m .lgt-lo{transition:transform .35s}.lgt-m .lgt-i:hover .lgt-lo{transform:rotate(-8deg) scale(1.1)}
@keyframes lgtm{to{transform:translateX(-50%)}}
/* tiras de partidos: tarjetas con deslizamiento suave */
.v2hub .lcs{scroll-behavior:auto!important;scroll-snap-type:none!important}.v2hub .lw .sl{display:none!important}.v2hub .lcs.fit .dup{display:none!important}.v2hub .lcs>.lc{transition:transform .25s,box-shadow .25s}.v2hub .lcs>.lc:hover{transform:translateY(-3px);box-shadow:0 10px 24px #0008}
.cv-live,.livebox h2 i{animation:pulso 1.4s ease-in-out infinite}@keyframes pulso{50%{opacity:.35}}
/* Resumen del dia */
.kp2.kpx{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:12px;grid-auto-rows:1fr}
.kpx>div{position:relative;display:flex;flex-direction:column;justify-content:center;gap:2px;padding:14px 14px 12px!important;border-radius:8px!important;overflow:hidden;background:linear-gradient(145deg,color-mix(in srgb,var(--c) 22%,transparent),#ffffff06 70%)!important;transition:transform .25s}
.kpx>div:hover{transform:translateY(-3px)}
.kpx>div i{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:color-mix(in srgb,var(--c) 28%,transparent);color:var(--c);margin-bottom:8px}
.kpx>div b{font-size:26px;line-height:1;font-weight:900;letter-spacing:-.5px}
.kpx>div span{font-size:10.5px;color:#aebccd;text-transform:uppercase;letter-spacing:.6px}
.kpx>div:after{content:'';position:absolute;right:-18px;top:-18px;width:70px;height:70px;border-radius:50%;background:var(--c);opacity:.12;filter:blur(2px)}
@media(max-width:600px){.kp2.kpx{grid-template-columns:1fr 1fr}}
`
  let RFSIDE = ''
  const v2side = () => {
    const ic = require('./preview').ic, st = S()
    const sp = [['futbol', 'Fútbol'], ['baloncesto', 'Baloncesto'], ['beisbol', 'Béisbol'], ['hockey', 'Hockey'], ['nfl', 'Fútbol Americano'], ['tenis', 'Tenis'], ['mma', 'MMA']]
    const lg = [['eng.1', 'Premier League'], ['esp.1', 'LaLiga'], ['ita.1', 'Serie A'], ['ger.1', 'Bundesliga'], ['fra.1', 'Ligue 1']]
    return `<aside class="v2s"><div class="v2h">${ic('futbol', 16)} Deportes</div>${sp.map(([k, l]) => `<a href="/partidos/${k}">${ic(k, 16)}${l}</a>`).join('')}<a href="/partidos">${ic('futbol', 16)}Voleibol</a><a href="/partidos">${ic('vivo', 16)}Otros Deportes</a><div class="v2h g">${ic('estrella', 16)} Mis Ligas</div>${lg.map(([k, l]) => { const lo = LOGOS.get(k) && img(LOGOS.get(k)); return `<a href="/liga/${k}">${lo ? `<img src="${esc(lo)}" alt="" width="18" height="18" style="object-fit:contain">` : ic('trofeo', 16)}${l}</a>` }).join('')}${st.leaguesOn === true ? `<a class="am" href="/partidos/amigos">${ic('trofeo', 14)}Ligas de amigos</a>` : ''}<a class="mas" href="/ligas">Todas las ligas ${ic('flecha', 12)}</a>${(process.env.PLANETA_REF === '1' || st.designRef === true) ? `<div class="v2h g">${ic('calendario', 16)} Herramientas</div><a href="/ligas">${ic('trofeo', 16)}Clasificaciones</a><a href="/partidos">${ic('calendario', 16)}Calendario</a><a href="/partidos/pronosticos">${ic('estrella', 16)}Pronósticos</a><a href="/ligas">${ic('futbol', 16)}Goleadores</a><div class="v2w"><b>PLANETA</b><span>Pasión por el Deporte</span></div>` : ''}${RFSIDE}<div class="v2p">${ic('trofeo', 40)}<b>Vive el Deporte en Tiempo Real</b>${st.leaguesOn === true ? '<a href="/partidos/amigos">Crear mi liga</a>' : '<a href="/partidos/pronosticos">Pronostica</a>'}</div></aside>`
  }

  const PORTCSS = require('fs').readFileSync(require('path').join(__dirname, 'portada.css'), 'utf8')
  const REFCSS = `
.refx .w{display:grid!important;grid-template-columns:minmax(0,1fr) 340px;gap:16px;align-items:start;max-width:1480px}
.refx .rf-main,.refx .rf-side{min-width:0}
.rf-ban{display:block;position:relative;height:296px;border-radius:14px;overflow:hidden;border:1px solid #ffffff14;background:radial-gradient(520px 220px at 50% 20%,#1d6fc0aa,transparent),radial-gradient(300px 140px at 12% 0,#2a8fd066,transparent),linear-gradient(180deg,#0b2c56,#071a35 75%);background-size:cover;background-position:center;color:#fff}
.rf-ban:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,#0000 40%,#06122acc);pointer-events:none}
.rf-ph{position:absolute;bottom:0;width:230px;height:100%;z-index:2;display:flex;align-items:flex-end;justify-content:center}.rf-ph.l{left:0}.rf-ph.r{right:0}
.rf-ph img{max-width:100%;max-height:100%;object-fit:contain;object-position:bottom;filter:drop-shadow(0 8px 14px #0009)}
.rf-tm{position:absolute;top:26px;width:130px;text-align:center;z-index:3;font-weight:700;font-size:14px}.rf-tm.l{left:calc(50% - 235px)}.rf-tm.r{right:calc(50% - 235px)}
.rf-tm .lo,.rf-tm img{width:68px;height:68px;border-radius:50%;margin:0 auto 8px;display:grid;place-items:center;background:#0b1730;border:3px solid #ffffff2a;padding:8px;object-fit:contain}
.rf-c{position:absolute;left:50%;transform:translateX(-50%);top:14px;width:300px;text-align:center;z-index:3}.rf-c small{display:block;color:#c7d5e8;font-size:12px;margin-bottom:2px}
.rf-sc{font:800 44px/1.1 Inter,system-ui,sans-serif;letter-spacing:1px}.rf-bd{display:inline-block;margin-top:6px;padding:3px 10px;border-radius:5px;background:#e11d48;font-size:11px;font-weight:700}.rf-bd.n{background:#ffffff1f}
.rf-ev{position:absolute;bottom:14px;z-index:3;font-size:13px;line-height:1.75;color:#e4edf9;width:190px}.rf-ev.l{right:calc(50% + 16px);text-align:right}.rf-ev.r{left:calc(50% + 16px)}.rf-pt{display:block;width:210px;margin:6px auto 0}
.rf-ev b{color:#8fb3de;font-weight:500}.rf-ver{position:absolute;right:16px;top:12px;z-index:4;background:#0ea5e9;color:#fff;border-radius:8px;padding:7px 14px;font-size:12px;font-weight:600}
.refx .rf-tm .lo,.refx .rf-tm img{display:grid!important;width:72px!important;height:72px!important;font-size:20px!important;margin:0 auto 8px!important}
.refx .rf-hm img,.refx .rf-aw img,.refx .rf-hm .lo,.refx .rf-aw .lo{width:38px!important;height:38px!important;font-size:12px!important;display:grid!important;place-items:center}
.refx .rf-lm .r2 img,.refx .rf-lm .r2 .lo{width:30px!important;height:30px!important;font-size:10px!important;display:grid!important;place-items:center}
/* tema de la referencia: azul mas claro, brillo cian, paneles con degradado y menu activo en cian */
body:has(.refx){background:radial-gradient(1200px 650px at 65% -8%,#1f7ae077,transparent 62%),radial-gradient(800px 520px at 0 35%,#1257a855,transparent 62%),#061a38!important}
.refx .v2s{background:linear-gradient(180deg,#0a2447,#08203f)!important;border-right:1px solid #ffffff14!important}
.refx .v2s a{color:#b9c9de!important;border-radius:9px!important;padding:9px 10px!important}.refx .v2s a.on{background:linear-gradient(90deg,#08b6e8,#1d8fe0)!important;color:#fff!important}.refx .v2s a.on svg{color:#fff!important}
body:has(.refx) .top{background:#0a2447e6!important;border-bottom:1px solid #ffffff14!important}body:has(.refx) .top .sptd a.on{color:#22d3ee!important}
.refx .rf-row,.refx .rf-card{background:linear-gradient(180deg,#143a66cc,#0e2c52cc)!important;border:1px solid #ffffff1c!important;border-radius:12px!important;box-shadow:0 6px 18px #02102833}
.refx .rf-lm{background:linear-gradient(180deg,#17446f,#103358)!important;border:1px solid #ffffff18!important}
.refx .rf-s,.refx .rf-lm .r2 em{background:#0a3560!important;color:#4fd1ff!important}
.refx .rf-ban{background:radial-gradient(520px 230px at 50% 15%,#2b8be0cc,transparent),radial-gradient(260px 150px at 8% 10%,#44b4ff66,transparent),radial-gradient(260px 150px at 92% 10%,#44b4ff55,transparent),linear-gradient(180deg,#104a86,#0a2c55 70%,#071c3a)!important;box-shadow:0 8px 24px #02102844}
.refx .rf-ban:before{content:'';position:absolute;inset:0;background:radial-gradient(circle at 20% 80%,#ffffff14 0 2px,transparent 3px) 0 0/22px 22px,radial-gradient(circle at 60% 40%,#ffffff10 0 2px,transparent 3px) 0 0/30px 30px;opacity:.55;filter:blur(1.2px)}
.refx .rf-chips button,.refx .rf-pills button{background:#123a66!important;border-color:#ffffff1a!important}.refx .rf-chips button.on,.refx .rf-pills button.on{background:#0ea5e9!important}
.refx .rf-tabs button.on{border-bottom-color:#22d3ee!important}
.refx .rf-lm .bt a{white-space:nowrap;padding:9px 8px;font-size:12px}.refx .rf-lm .bt{align-items:stretch}.refx .rf-lm .bt .bk{flex:none;width:38px;background:#1a4a7a;display:grid;place-items:center;border-radius:8px}
.rf-h{display:flex;align-items:center;gap:12px;margin:20px 0 10px;flex-wrap:wrap}.rf-h h2{font-size:24px;font-weight:700;margin-right:auto}
.rf-chips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}.rf-chips button{border:1px solid #ffffff14;background:#0d1a2e;color:#aebbd0;border-radius:8px;padding:7px 12px;font:inherit;font-size:12.5px;cursor:pointer}.rf-chips button.on{background:#0ea5e9;border-color:#0ea5e9;color:#fff}
.rf-tabs{display:flex;gap:24px;border-bottom:1px solid #ffffff14;margin-bottom:12px;overflow-x:auto}.rf-tabs button{background:none;border:0;color:#8a9bb3;font:inherit;padding:9px 0;cursor:pointer;border-bottom:2px solid transparent;white-space:nowrap}.rf-tabs button.on{color:#fff;border-bottom-color:#22d3ee}.rf-tabs b{font-weight:500;color:#6b7c93;margin-left:4px;font-size:12px}
.rf-row{display:grid;grid-template-columns:72px minmax(0,1fr) 92px minmax(0,1fr) 120px;align-items:center;gap:12px;padding:0 18px;height:66px;margin-bottom:8px;border-radius:12px;background:linear-gradient(180deg,#0f1d33cc,#0a1424cc);border:1px solid #ffffff10;color:#e8eef7;text-decoration:none}.rf-row:hover{border-color:#22d3ee55}
.rf-t{font-size:12px;color:#8a9bb3;line-height:1.35}.rf-t b{display:block;color:#e8eef7;font-size:14px}.rf-lv{display:inline-block;background:#e11d48;color:#fff;border-radius:4px;padding:1px 6px;font-size:10px;font-weight:700;margin-right:4px}
.rf-hm,.rf-aw{display:flex;align-items:center;gap:10px;min-width:0;font-weight:600;font-size:14.5px}.rf-hm{justify-content:flex-end;text-align:right}.rf-hm span,.rf-aw span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rf-hm img,.rf-aw img,.rf-hm .lo,.rf-aw .lo{width:36px;height:36px;border-radius:50%;flex:none;object-fit:contain}
.rf-s{background:#0d2a4a;border-radius:20px;padding:7px 0;text-align:center;font-weight:700;color:#38bdf8;font-size:15px}.rf-lg{font-size:12px;color:#8a9bb3;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rf-empty{padding:30px;text-align:center;color:#8a9bb3;border:1px dashed #ffffff22;border-radius:12px}
.rf-card{border-radius:14px;border:1px solid #ffffff12;background:linear-gradient(180deg,#0f1d33cc,#0a1424cc);padding:16px;margin-bottom:14px}.rf-card h3{font-size:16px;font-weight:600;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center}.rf-card h3 a{font-size:12px;font-weight:400;color:#22d3ee}
.rf-lm{background:#0c1a30;border:1px solid #ffffff10;border-radius:11px;padding:11px 12px;margin-bottom:9px;color:#9fb0c6;font-size:12px}
.rf-lm .tp{display:flex;justify-content:space-between}.rf-lm .r2{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;margin:10px 0;color:#e8eef7;font-weight:600;font-size:14px}.rf-lm .r2 span{display:flex;align-items:center;gap:7px;min-width:0}.rf-lm .r2 span:last-child{justify-content:flex-end;text-align:right}.rf-lm .r2 i{font-style:normal;white-space:nowrap}
.rf-lm .r2 img,.rf-lm .r2 .lo{width:28px;height:28px;border-radius:50%;flex:none;object-fit:contain}.rf-lm .r2 em{font-style:normal;background:#0d2a4a;color:#38bdf8;border-radius:14px;padding:4px 12px;font-weight:700}
.rf-lm .bt{display:flex;gap:8px}.rf-lm .bt a{flex:1;text-align:center;padding:8px;border-radius:8px;background:#0ea5e9;color:#fff;font-weight:600;text-decoration:none}.rf-lm .bt a+a{background:#16263f;color:#b6c4d8}
.rf-pills{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.rf-pills button{border:0;background:#0c1a30;color:#8a9bb3;border-radius:7px;padding:5px 10px;font:inherit;font-size:11.5px;cursor:pointer}.rf-pills button.on{background:#0ea5e9;color:#fff}
.rf-gp{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid #ffffff0d}.rf-gp:first-of-type{border-top:0}.rf-av{position:relative;width:38px;height:38px;border-radius:50%;overflow:hidden;background:#ffffff14;flex:none}.rf-av i,.rf-av img{position:absolute;inset:0;width:100%;height:100%;display:grid;place-items:center;font-style:normal;font-size:11px;font-weight:800;color:#c7d3e2}.rf-av img{object-fit:cover;object-position:top}
.rf-gn{display:flex;flex-direction:column;min-width:0;flex:1;font-weight:600;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rf-gn small{color:#8a9bb3;font-weight:400;font-size:11.5px}.rf-gp b{font-size:18px}
.rf-bu{position:absolute;bottom:0;left:50%;transform:translateX(-50%);width:100%;max-width:215px;height:auto;filter:drop-shadow(0 8px 14px #0009)}.rf-ph img~.rf-bu{display:none}.rf-ph img{position:relative;z-index:1}
.rf-big{font-size:34px;font-weight:800;margin:-4px 0 6px}.rf-big small{font-size:12px;font-weight:400;color:#8a9bb3;margin-left:8px}.rf-ch{display:block;width:100%;height:auto}
.rf-pan{display:none}.rf-pan.on{display:block}.rf-card .tb{font-size:12.5px}
@media(max-width:1100px){.refx .w{grid-template-columns:1fr}.rf-row{grid-template-columns:58px minmax(0,1fr) 72px minmax(0,1fr)}.rf-lg{display:none}.rf-ph{width:120px;height:150px}.rf-ev{display:none}.rf-tm.l{left:calc(50% - 190px)}.rf-tm.r{right:calc(50% - 190px)}}

/* banner nuevo: estadio, equipos, pestañas y cancha ancha con jugadores numerados */
.refx .w{align-items:stretch!important}.refx .rf-side{display:flex;flex-direction:column}.refx .rf-side .rf-card{margin-bottom:12px}.refx .rf-side .rf-fill{flex:1;margin-bottom:0}
.rf-bn2{position:relative;border-radius:12px;overflow:hidden;border:1px solid #ffffff18;color:#fff;background:radial-gradient(60px 70px at 18% 0,#fff 0,#9fd4ff55 40%,transparent 70%),radial-gradient(60px 70px at 50% 0,#fff 0,#9fd4ff55 40%,transparent 70%),radial-gradient(60px 70px at 82% 0,#fff 0,#9fd4ff55 40%,transparent 70%),radial-gradient(circle at 12px 8px,#7cc0ff 0 2px,transparent 3px) 0 0/16px 14px,radial-gradient(circle at 5px 4px,#ffd1e6 0 1.5px,transparent 2.5px) 0 0/11px 12px,linear-gradient(180deg,#1b5fb0,#0c3a78 45%,#071c3e);background-size:cover;background-position:center;padding-bottom:6px}
.rf-hd{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;padding:16px 22px 0}
.rf-tm2{display:flex;align-items:center;gap:14px;color:#fff;text-decoration:none;min-width:0}.rf-tm2.r{justify-content:flex-end;text-align:right}.rf-tm2 b{display:block;font-size:19px;font-weight:800;text-transform:uppercase}.rf-tm2 small{color:#d3deef;font-size:12px}
.rf-tm2 .lo,.rf-tm2 img{width:64px!important;height:64px!important;border-radius:50%;flex:none;display:grid;place-items:center;object-fit:contain;background:#0b1730;border:3px solid #ffffff44;padding:6px}
.rf-c2{text-align:center}.rf-c2 small{display:block;font-size:12px;font-weight:600;color:#e4edf9}.rf-c2 small a{color:#4ade80;margin-left:6px}.rf-sc2{display:block;font:800 40px/1.1 Inter,system-ui,sans-serif}
.rf-tb2{display:flex;justify-content:center;gap:8px;padding:12px 0 4px}.rf-tb2 a{padding:8px 15px;border-radius:8px;background:#0b2a52cc;border:1px solid #ffffff22;color:#fff;font-weight:700;font-size:13px;text-decoration:none}.rf-tb2 a.on{background:#1766d6;border-color:#1766d6}
.rf-pt2{display:block;width:100%;height:auto;max-height:300px}
.rf-r3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px;align-items:stretch}
.rf-bx{background:linear-gradient(180deg,#143a66cc,#0e2c52cc);border:1px solid #ffffff1c;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;min-height:190px}
.rf-bx h3{margin:0!important;padding:11px 13px;font-size:15px;font-weight:700;display:flex;justify-content:space-between;align-items:center}.rf-bx h3 a{font-size:12px;font-weight:600;color:#d3deef;text-decoration:none}
.rf-rr,.rf-nr,.rf-kp{flex:1;display:grid;align-items:center;gap:8px;padding:6px 12px;background:#e9f0fa;color:#0b1b33;font-weight:600;font-size:13px;text-decoration:none;border-top:1px solid #fff8}.rf-rr:nth-of-type(odd),.rf-nr:nth-of-type(odd),.rf-kp:nth-of-type(odd){background:#f4f8fd}
.rf-rr{grid-template-columns:minmax(0,1fr) 24px 52px 24px minmax(0,1fr) 30px}.rf-rr span:first-child{text-align:right}.rf-rr span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rf-rr b{text-align:center}.rf-rr em{font-style:normal;color:#e11d48;font-weight:700;font-size:12px}
.rf-nr{grid-template-columns:28px minmax(0,1fr) auto}.rf-nr span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rf-nr small{color:#51627d}
.rf-kp{grid-template-columns:1fr auto;background:linear-gradient(90deg,#dce8f8,#c9dcf4)}.rf-kp b{font-size:15px}
.rf-rr img,.rf-rr .lo,.rf-nr img,.rf-nr .lo{width:24px!important;height:24px!important;font-size:8px!important;border-radius:50%;object-fit:contain;display:grid;place-items:center}
.rf-empty2{flex:1;display:grid;place-items:center;color:#c3d1e6;background:#e9f0fa22;padding:14px;text-align:center}
.rf-wl{display:flex;gap:10px;margin:0 0 12px;overflow-x:auto;padding-top:2px;align-items:stretch}.rf-tg{flex:none;align-self:center;background:#e11d48;border-radius:8px;padding:7px 12px;font-weight:800;font-size:12px;color:#fff;white-space:nowrap}
.rf-wc{flex:1 0 210px;max-width:290px;background:#f1f5fb;color:#0b1b33;border-radius:10px;padding:8px 10px;text-align:center;text-decoration:none;display:flex;flex-direction:column;gap:3px}.rf-wc small{font-weight:700;font-size:12px}
.rf-wc .r3{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;font-size:12px;font-weight:600;gap:4px}.rf-wc .r3>span{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}.rf-wc .r3 b{font:800 20px Inter,sans-serif;padding:0 6px;display:block}.rf-wc .r3 b em{display:block;font:600 11px Inter,sans-serif;font-style:normal;color:#334}
.rf-wc img,.rf-wc .lo{width:32px!important;height:32px!important;font-size:10px!important;border-radius:50%;object-fit:contain;display:grid;place-items:center}.rf-wc i{font-style:normal;font-size:11px;font-weight:800;color:#51627d}.rf-wc i.lv{color:#e11d48}
.rf-ds{display:grid;grid-template-columns:42px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 0;border-top:1px solid #ffffff12}.rf-ds:first-of-type{border-top:0}.rf-ds .cr img,.rf-ds .cr .lo{width:40px!important;height:40px!important;border-radius:50%;object-fit:contain;display:grid;place-items:center;font-size:12px!important}
.rf-ds b{display:block;font-size:13.5px}.rf-ds small{color:#9fb0c6}.rf-ds a{background:#1766d6;color:#fff;border-radius:7px;padding:7px 11px;font-size:12px;font-weight:700;text-decoration:none;white-space:nowrap}
@media(max-width:900px){.rf-r3{grid-template-columns:1fr}.rf-hd{grid-template-columns:1fr}.rf-tm2.r{justify-content:flex-start;text-align:left}}

/* cristal: paneles translucidos con desenfoque, borde de luz y fondo con brillos de color; sin margenes vacios a los lados */
.refx .w,.refx.pg .w{max-width:none!important;width:100%!important;margin:0!important;padding-left:16px!important;padding-right:16px!important;box-sizing:border-box}
.refx{max-width:none!important;width:100%!important}
body:has(.refx)::before{content:'';position:fixed;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(520px 420px at 78% 12%,#22d3ee33,transparent 70%),radial-gradient(560px 460px at 22% 62%,#7c5cff2e,transparent 70%),radial-gradient(520px 420px at 88% 85%,#1d8fe033,transparent 70%)}
.refx .rf-card,.refx .rf-bx,.refx .rf-row{background:linear-gradient(135deg,#ffffff24,#ffffff0c)!important;backdrop-filter:blur(16px) saturate(1.5);-webkit-backdrop-filter:blur(16px) saturate(1.5);border:1px solid #ffffff2e!important;box-shadow:inset 0 1px 0 #ffffff40,0 10px 30px #02102855!important}
.refx .rf-rr,.refx .rf-nr,.refx .rf-kp{background:#ffffff14!important;color:#eef5ff!important;border-top:1px solid #ffffff1c!important}.refx .rf-rr:nth-of-type(odd),.refx .rf-nr:nth-of-type(odd),.refx .rf-kp:nth-of-type(odd){background:#ffffff22!important}
.refx .rf-nr small{color:#b9cbe4!important}.refx .rf-kp{background:linear-gradient(90deg,#22d3ee26,#ffffff12)!important}
.refx .rf-wc{background:linear-gradient(180deg,#ffffffee,#e6eefaee)!important;backdrop-filter:blur(10px);box-shadow:0 8px 22px #02102866}
.refx .rf-bn2{box-shadow:0 14px 40px #02102877,inset 0 1px 0 #ffffff40}
.refx .rf-tb2 a{background:#ffffff1f!important;backdrop-filter:blur(10px);border:1px solid #ffffff38!important}.refx .rf-tb2 a.on{background:linear-gradient(180deg,#2d8cff,#1766d6)!important}
.refx .rf-chips button,.refx .rf-pills button{background:#ffffff1c!important;backdrop-filter:blur(8px);border:1px solid #ffffff2a!important;color:#eef5ff!important}.refx .rf-chips button.on,.refx .rf-pills button.on{background:linear-gradient(180deg,#22b8f0,#0ea5e9)!important}
.refx .rf-s{background:#22d3ee1f!important}

.refx .rf-pt2{max-height:none!important}
.refx .rf-h h2{font-size:20px!important;text-transform:none!important;color:#eaf2ff!important;letter-spacing:0!important;margin:0 auto 0 0}
.refx #rf-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(500px,1fr));gap:8px 10px}.refx #rf-list .rf-row{margin:0!important;height:58px;grid-template-columns:54px minmax(0,1fr) 74px minmax(0,1fr) 84px;padding:0 12px;gap:8px}.refx #rf-list .rf-empty{grid-column:1/-1}
.refx .rf-wc{max-width:none!important;flex:1 1 0!important;min-width:170px}.refx .rf-wl{align-items:stretch}

/* menu izquierdo mas grande, sin huecos, y mas color */
.refx.v2g{grid-template-columns:236px minmax(0,1fr)!important}
.refx .v2s{display:flex;flex-direction:column;padding:14px 12px!important;background:linear-gradient(180deg,#0f3d78,#0a2a57 55%,#081d40)!important}
.refx .v2s a{font-size:14.5px!important;padding:11px 12px!important;gap:12px!important}.refx .v2s svg{width:19px!important;height:19px!important;color:#7dd3fc!important}
.refx .v2s .v2h{font-size:13px!important;letter-spacing:.06em;text-transform:uppercase;color:#7dd3fc!important;margin:14px 6px 6px!important;font-weight:700}
.refx .v2s a:hover{background:#ffffff1c!important}
.refx .v2w{flex:1;min-height:90px;margin:14px 0 10px;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:radial-gradient(120px 70px at 50% 0,#fff8,transparent 70%),linear-gradient(180deg,#2b8be8,#0b2b66 70%,#06142b);border:1px solid #ffffff2a;box-shadow:inset 0 1px 0 #ffffff55}.refx .v2w b{font:800 24px Inter,system-ui,sans-serif;letter-spacing:.02em}.refx .v2w span{font-size:12px;color:#d3e6ff}
.refx .v2p{margin-top:0!important;background:linear-gradient(160deg,#5a4510cc,#0a2a57)!important;border-color:#fbbf2466!important}
.refx .rf-h{display:flex;align-items:center;gap:12px;margin:0 0 10px;flex-wrap:wrap}.refx .rf-h .bar2{flex:1 1 auto;min-width:0}
.refx .rf-h .rf-tabs{margin:0 0 0 auto;border:0;overflow:visible;gap:6px;flex:none}.refx .rf-h .rf-tabs button{padding:9px 14px;border-radius:9px;background:#ffffff1c;border:1px solid #ffffff2a;color:#eaf2ff;backdrop-filter:blur(8px);font-weight:600}.refx .rf-h .rf-tabs button.on{background:linear-gradient(180deg,#2d8cff,#1766d6);border-color:#4ea1ff;color:#fff}.refx .rf-h .rf-tabs b{color:#cfe4ff}
.refx .rf-chips{display:grid!important;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px}.refx .rf-chips button{padding:10px 8px;font-size:13.5px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px}
.refx .rf-chips button::before{content:'';width:9px;height:9px;border-radius:50%;background:var(--c,#22d3ee);box-shadow:0 0 8px var(--c,#22d3ee)}
.refx #rf-list{margin-top:14px}.refx #rf-list .rf-row:nth-last-child(2):nth-child(odd){grid-column:1/-1}
.refx .rf-side .rf-card:nth-child(1){background:linear-gradient(135deg,#fbbf2433,#ffffff0a)!important}
.refx .rf-side .rf-card:nth-child(2){background:linear-gradient(135deg,#22d3ee33,#ffffff0a)!important}
.refx .rf-side .rf-card:nth-child(3){background:linear-gradient(135deg,#7c5cff38,#ffffff0a)!important}
.refx .rf-side .rf-card:nth-child(4){background:linear-gradient(135deg,#22c55e33,#ffffff0a)!important}
.refx .rf-side .rf-card:nth-child(5){background:linear-gradient(135deg,#f9731633,#ffffff0a)!important}
.refx .rf-r3 .rf-bx:nth-child(1){background:linear-gradient(135deg,#22c55e33,#ffffff0a)!important}.refx .rf-r3 .rf-bx:nth-child(2){background:linear-gradient(135deg,#22d3ee33,#ffffff0a)!important}.refx .rf-r3 .rf-bx:nth-child(3){background:linear-gradient(135deg,#a855f738,#ffffff0a)!important}
.rf-sb{display:grid;grid-template-columns:96px 1fr 28px;gap:10px;align-items:center;padding:9px 0;font-size:13.5px;font-weight:600}.rf-sb i{display:block;height:10px;border-radius:6px;background:#ffffff18;position:relative;overflow:hidden}.rf-sb i::after{content:'';position:absolute;inset:0 auto 0 0;width:var(--w);border-radius:6px;background:linear-gradient(90deg,var(--c),#ffffffaa)}.rf-sb b{text-align:right}
.refx .rf-fill{display:flex;flex-direction:column;justify-content:space-between}

.refx .v2s{position:sticky!important;top:0;align-self:start;height:100vh;min-height:0!important;overflow-y:auto;box-sizing:border-box}
.refx .rf-chips button{white-space:nowrap}
.refx .v2w{min-height:70px}.refx .v2s a{padding:8px 12px!important}.refx .v2s .v2h{margin:10px 6px 4px!important}

.refx.v2g{background:linear-gradient(180deg,#0f3d78,#0a2a57 55%,#081d40) 0 0/236px 100% no-repeat!important}
.refx .rf-r3b{margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}.refx .rf-r3b .rf-bx{min-height:0}.refx .rf-st .lgx{padding:0 10px 10px}
.refx .rf-lgs{margin-top:14px;border-radius:12px;padding:6px 14px 16px;background:linear-gradient(135deg,#ffffff24,#ffffff0c);backdrop-filter:blur(16px);border:1px solid #ffffff2e;box-shadow:inset 0 1px 0 #ffffff40,0 10px 30px #02102855}
.refx .rf-lgs h3{margin:0!important;padding:11px 0;font-size:15px;font-weight:700;display:flex;justify-content:space-between}.refx .rf-lgs h3 a{font-size:12px;font-weight:600;color:#d3deef;text-decoration:none}
.rf-lgg{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
.rf-lgg a{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:10px;text-decoration:none;color:#fff;background:linear-gradient(135deg,color-mix(in srgb,var(--c) 38%,transparent),#ffffff0d);border:1px solid color-mix(in srgb,var(--c) 55%,transparent)}
.rf-lgg a b{font-size:14px}.rf-lgg a span{font-size:12px;color:#d3e6ff}.rf-lgg a i{display:block;height:6px;border-radius:4px;background:#ffffff1c;position:relative;overflow:hidden}.rf-lgg a i::after{content:'';position:absolute;inset:0 auto 0 0;width:var(--w);background:linear-gradient(90deg,var(--c),#fff);border-radius:4px}

.refx .rf-main{display:flex;flex-direction:column}.refx .rf-lgs{flex:1;display:flex;flex-direction:column}.refx .rf-lgg{flex:1;grid-auto-rows:minmax(86px,1fr)}.refx .rf-lgg a{justify-content:center}.refx .rf-lgg a b{font-size:16px}

/* recuadros blancos como la referencia, compactos, y con movimiento */
.refx .rf-rr,.refx .rf-nr{background:#fff!important;color:#0b1b33!important;border-top:1px solid #dbe6f5!important;padding:7px 12px}
.refx .rf-rr:nth-of-type(odd),.refx .rf-nr:nth-of-type(odd){background:#eef4fc!important}
.refx .rf-kp{background:linear-gradient(90deg,#fff,#e3eefb)!important;color:#0b1b33!important;border-top:1px solid #dbe6f5!important;padding:7px 12px}.refx .rf-kp:nth-of-type(odd){background:linear-gradient(90deg,#eef4fc,#d6e6fa)!important}
.refx .rf-nr small{color:#51627d!important}.refx .rf-rr em{color:#e11d48!important}
.refx .rf-rr img,.refx .rf-rr .lo,.refx .rf-nr img,.refx .rf-nr .lo{width:30px!important;height:30px!important;font-size:10px!important}
.refx .rf-bx{min-height:0!important}
.refx .rf-lgs{flex:none!important;padding:4px 12px 12px}.refx .rf-lgg{flex:none!important;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));grid-auto-rows:auto!important;gap:8px}.refx .rf-lgg a{padding:9px 12px!important;gap:4px!important}.refx .rf-lgg a b{font-size:13.5px!important}
.refx .rf-main{display:block!important}
/* animaciones */
@keyframes rfbob{0%{transform:translateY(0)}100%{transform:translateY(-3px)}}
.rf-pt2 g{animation:rfbob 1.1s ease-in-out infinite alternate;transform-box:fill-box}
.rf-pt2 g:nth-of-type(3n){animation-duration:1.4s;animation-delay:-.4s}.rf-pt2 g:nth-of-type(3n+1){animation-duration:.9s;animation-delay:-.7s}.rf-pt2 g:nth-of-type(4n){animation-delay:-1s}
@keyframes rfball{0%{transform:translate(0,0)}20%{transform:translate(-150px,-26px)}40%{transform:translate(-60px,34px)}60%{transform:translate(170px,10px)}80%{transform:translate(90px,-30px)}100%{transform:translate(0,0)}}
.rf-ball{animation:rfball 7s ease-in-out infinite;transform-box:fill-box}
@keyframes rfpulse{0%,100%{box-shadow:0 0 0 0 #e11d4899}50%{box-shadow:0 0 0 7px #e11d4800}}
.rf-bd:not(.n),.rf-tg{animation:rfpulse 1.6s infinite}
@keyframes rfblink{50%{opacity:.35}}.rf-wc i.lv,.rf-lv{animation:rfblink 1.2s infinite}
@keyframes rfglow{0%,100%{opacity:.75}50%{opacity:1}}.rf-bn2::before{content:'';position:absolute;inset:0 0 55% 0;pointer-events:none;background:radial-gradient(80px 90px at 18% 0,#ffffffaa,transparent 70%),radial-gradient(80px 90px at 50% 0,#ffffffaa,transparent 70%),radial-gradient(80px 90px at 82% 0,#ffffffaa,transparent 70%);animation:rfglow 3s ease-in-out infinite}
@keyframes rfgrow{from{width:0}}.rf-sb i::after,.rf-lgg a i::after{animation:rfgrow 1.2s ease-out}
@keyframes rfin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.refx .rf-card,.refx .rf-bx,.refx .rf-lgs,.refx .rf-bn2,.refx .rf-wl{animation:rfin .6s ease-out both}
.refx .rf-card,.refx .rf-bx,.refx .rf-wc,.refx .rf-row,.refx .rf-lgg a,.refx .rf-ds{transition:transform .2s,box-shadow .2s,border-color .2s}
.refx .rf-card:hover,.refx .rf-bx:hover{transform:translateY(-3px);box-shadow:inset 0 1px 0 #ffffff55,0 16px 36px #02102888!important}
.refx .rf-wc:hover,.refx .rf-row:hover,.refx .rf-lgg a:hover{transform:translateY(-3px) scale(1.01);border-color:#22d3ee!important}
.refx .rf-rr:hover,.refx .rf-nr:hover{background:#dff0ff!important}
.refx .rf-ds a,.refx .rf-tb2 a,.refx .rf-chips button{transition:transform .15s,filter .15s}.refx .rf-ds a:hover,.refx .rf-tb2 a:hover,.refx .rf-chips button:hover{transform:translateY(-2px);filter:brightness(1.15)}
@media(prefers-reduced-motion:reduce){.refx *,.rf-pt2 *{animation:none!important;transition:none!important}}

/* panel inferior vivo: ligas, goles por dia y partidos por deporte llenan todo el ancho y el alto restante */
.refx .rf-main{display:flex!important;flex-direction:column}
.refx .rf-bot{flex:1;display:grid;grid-template-columns:1.25fr 1fr 1fr;gap:12px;margin-top:12px;min-height:230px;align-items:stretch}
.refx .rf-bot>.rf-pn{margin:0!important;display:flex;flex-direction:column;min-width:0}
.refx .rf-bot .rf-lgs{flex:1!important;margin:0}.refx .rf-bot .rf-lgg{flex:1!important;grid-template-columns:repeat(auto-fit,minmax(120px,1fr))!important;grid-auto-rows:minmax(64px,1fr)!important}
.refx .rf-bot .rf-card{margin:0;justify-content:space-between}.refx .rf-bot .rf-ch{flex:1;min-height:90px}
.refx .rf-bot .rf-sb{flex:1;padding:0}
.refx .rf-side{display:flex;flex-direction:column}.refx .rf-side .rf-card{margin-bottom:12px}.refx .rf-side .rf-fill{flex:1;margin-bottom:0;display:flex;flex-direction:column}.refx .rf-fill .rf-gp{flex:1}
@media(max-width:1300px){.refx .rf-bot{grid-template-columns:1fr 1fr}.refx .rf-bot .rf-lgs{grid-column:1/-1}}

.refx .rf-bot .rf-lgg{display:flex!important;flex-wrap:wrap;gap:8px;align-content:stretch}.refx .rf-bot .rf-lgg a{flex:1 1 130px;min-height:70px}

/* costados compactos: parte superior equilibrada; lista y paneles a todo el ancho; menu con lista en vivo */
.refx .rf-full{grid-column:1/-1;min-width:0;display:flex;flex-direction:column;gap:0}
.refx #rf-list{display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-top:0}.refx #rf-list .rf-row{grid-column:span 2;margin:0!important;height:56px}.refx #rf-list .rf-empty{grid-column:1/-1}
@media(max-width:1500px){.refx #rf-list{grid-template-columns:repeat(4,minmax(0,1fr))}}@media(max-width:900px){.refx #rf-list{grid-template-columns:1fr}.refx #rf-list .rf-row{grid-column:auto!important}}
.refx .rf-bot{flex:none!important;min-height:0!important;margin-top:12px}
.refx .rf-side .rf-fill{flex:1;margin-bottom:0}.refx .rf-fill .rf-gp{flex:0 0 auto;padding:7px 0}
.refx .rf-side{display:flex;flex-direction:column}
.refx .v2s{position:static!important;height:auto!important;align-self:stretch}
.refx .v2lvl{flex:1;min-height:80px;overflow:hidden;display:flex;flex-direction:column;-webkit-mask-image:linear-gradient(180deg,#000 85%,transparent);mask-image:linear-gradient(180deg,#000 85%,transparent)}
.refx .v2lvl a{display:flex!important;justify-content:space-between;gap:6px;padding:7px 10px!important;font-size:12.5px!important;border-top:1px solid #ffffff14;border-radius:0!important}
.refx .v2lvl .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#eaf2ff}.refx .v2lvl b{color:#7dd3fc;margin:0 2px}.refx .v2lvl small{color:#9fb7d6;flex:none}
.refx .v2lvl i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#64748b;margin-right:6px}.refx .v2lvl i.lv{background:#ef2b4a;animation:rfblink 1.2s infinite}

.refx .rf-main{display:flex!important;flex-direction:column}.refx .rf-r3:not(.rf-r3b){flex:1;min-height:0}.refx .rf-r3 .rf-bx{min-height:0!important}
.refx .v2w{flex:none!important;min-height:0!important;height:92px}
.refx .rf-bot .rf-lgg a span{font-size:13px}.refx .rf-bot .rf-lgg a b{font-size:15px}

/* cajas blancas y ligas compactas, sin estirar */
.refx .rf-r3:not(.rf-r3b){flex:none!important}
.refx .rf-r3 .rf-rr,.refx .rf-r3 .rf-nr,.refx .rf-r3 .rf-kp{flex:none!important}
.refx .rf-bot{margin-top:12px;min-height:0!important}
.refx .rf-bot .rf-lgg{display:flex!important;flex-wrap:wrap;align-content:flex-start!important;gap:8px}.refx .rf-bot .rf-lgg a{flex:1 1 120px;min-height:84px;max-height:110px}
.refx .rf-bot .rf-sb{flex:none;padding:5px 0}.refx .rf-bot .rf-ch{flex:none;min-height:0;height:120px}
.refx .rf-bot>.rf-pn{justify-content:flex-start}

/* sin vacios: relleno vivo */
.refx .rf-more{flex:1;display:flex;align-items:center;justify-content:center;min-height:34px;font-size:13px;font-weight:700;color:#bbf7d0;text-decoration:none;background:linear-gradient(90deg,#22c55e22,#22d3ee22,#22c55e22);background-size:200% 100%;animation:rfglide 4s linear infinite}
.refx .rf-more:hover{color:#fff}
@keyframes rfglide{to{background-position:200% 0}}
.refx .rf-bot{align-items:stretch}
.refx .rf-bot .rf-lgs{display:flex;flex-direction:column}
.refx .rf-bot .rf-lgg{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-auto-rows:1fr!important;flex:1!important;gap:8px}
.refx .rf-bot .rf-lgg a{max-height:none!important;min-height:64px!important;flex:none}
.refx .rf-bot .rf-ch{height:140px}
.refx .rf-bot .rf-sb{padding:3px 0}

/* pantallas medianas: todo cabe sin scroll horizontal ni huecos */
.refx .rf-chips button{min-width:0;overflow:hidden;text-overflow:ellipsis}
.refx .rf-wl{overflow:hidden}.refx .rf-wc{min-width:0!important}.refx .rf-wc .r3{font-size:11px}.refx .rf-wc .r3>span{overflow:hidden;text-align:center}
@media (max-width:1700px){
.refx .rf-chips{gap:5px}.refx .rf-chips button{padding:9px 4px;font-size:12px;gap:5px}
.refx .rf-wc{padding:8px 5px}
.refx .rf-side .rf-gp:nth-child(n+6){display:none}.refx .rf-wl .rf-wc:nth-child(n+6){display:none}.refx .rf-wc .r3>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
}
@media (max-width:1250px){.refx .rf-wl .rf-wc:nth-child(n+5){display:none}.refx .rf-chips button::before{display:none}.refx .rf-wc .r3 b{font-size:17px}}

.refx .rf-wc .r3>span{white-space:normal!important;overflow:visible!important;overflow-wrap:anywhere;line-height:1.1;text-align:center}

/* portada de una sola pantalla: menu lateral mas compacto */
.refx .v2s a{padding:6px 12px!important;font-size:14px!important}.refx .v2s .v2h{margin:8px 6px 3px!important}
.refx .v2lvl a{padding:4px 8px!important}

.refx .v2s .v2w{display:none!important}
/* banner en vivo v3: marcador, pestañas, linea de tiempo, titulares, campo 3D, estadisticas */
.refx .rf-b3{display:flex;flex-direction:column;gap:6px;padding:0 10px 8px;background-image:radial-gradient(circle at 50% 0,#12396e,#071327 70%)!important}
.refx .rf-b3::before{display:none}
.refx .rf-b3 .rf-hd{padding:10px 6px 0;gap:8px}
.refx .rf-b3 .rf-tm2{gap:10px}.refx .rf-b3 .rf-tm2 b{font-size:16px}.refx .rf-b3 .rf-tm2 small{font-size:11px}
.refx .rf-b3 .rf-tm2 .lo,.refx .rf-b3 .rf-tm2 img{width:40px!important;height:40px!important;border-width:2px;padding:4px;font-size:13px!important}
.refx .rf-b3 .rf-sc2{font-size:28px}.refx .rf-b3 .rf-c2 small{font-size:11px}.refx .rf-b3 .rf-bd{margin-top:3px;padding:2px 9px;font-size:10px}
.refx .rf-b3 .rf-tb2{padding:0;gap:5px}.refx .rf-b3 .rf-tb2 a{padding:5px 12px;font-size:12px;border-radius:4px}
.rf-tl{position:relative;height:30px;background:#04101f99;border:1px solid #ffffff1f;border-radius:4px;backdrop-filter:blur(8px)}
.rf-tl::before{content:'';position:absolute;left:0;right:0;top:50%;height:1px;background:#ffffff40}
.rf-tl .pg{position:absolute;left:0;top:calc(50% - 1.5px);height:3px;background:linear-gradient(90deg,#06b6d4,#22c55e);box-shadow:0 0 8px #22c55e88;border-radius:2px}
.rf-tl u{position:absolute;bottom:0;transform:translateX(-50%);text-decoration:none;font-size:8px;color:#8fb0de}
.rf-tl span{position:absolute;top:6px;transform:translateX(-50%);width:18px;height:18px;border-radius:50%;background:#0a1830;border:1px solid #fff;font-size:10px;display:grid;place-items:center;cursor:default}
.rf-mm{display:grid;grid-template-columns:168px minmax(0,1fr) 168px;gap:8px;height:clamp(226px,27vh,290px)}
.rf-mm:has(.rf-sb){height:auto!important}.rf-pc:has(.rf-sb){aspect-ratio:auto!important;height:auto!important;min-height:0!important;border:0!important;border-radius:6px}.rf-pc{min-height:0;border:1px solid #ffffff22;border-radius:4px;overflow:hidden;background:#071a33}.rf-pt3{width:100%;height:100%;display:block}
.rf-ll{min-height:0;display:flex;flex-direction:column;background:linear-gradient(135deg,#ffffff24,#ffffff0a);border:1px solid #ffffff30;border-radius:4px;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:inset 0 1px 0 #ffffff44;padding:6px 8px;overflow:hidden;color:#fff}
.rf-ll h4{margin:0 0 4px;font:800 10.5px Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;display:flex;justify-content:space-between;gap:6px;white-space:nowrap}.rf-ll h4 small{color:#8fb0de;font-weight:600;letter-spacing:0}
.rf-ll ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;flex:1;justify-content:space-between;min-height:0}
.rf-ll li{display:flex;align-items:center;gap:6px;font-size:11px;white-space:nowrap;min-width:0}.rf-ll li span{overflow:hidden;text-overflow:ellipsis}
.rf-ll li b{flex:none;min-width:18px;height:16px;border-radius:3px;display:grid;place-items:center;font-size:9px}.rf-ll li b.h{background:#2563eb}.rf-ll li b.a{background:#e11d48}
.rf-ll li em{margin-left:auto;flex:none;font-style:normal;font-size:8px;color:#8fb0de}
.rf-ll p{margin:4px 0 0;font-size:9px;color:#8fb0de;border-top:1px solid #ffffff22;padding-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rf-ll p.rf-na{border:0;margin:auto 0;text-align:center;white-space:normal;font-size:11px}
.rf-st3{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px}
.rf-st3>div{display:grid;grid-template-columns:auto 1fr auto;gap:6px;align-items:center;padding:4px 10px;background:linear-gradient(135deg,#ffffff24,#ffffff0a);border:1px solid #ffffff30;border-radius:4px;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:inset 0 1px 0 #ffffff44;color:#fff}
.rf-st3 b{font:700 13px Inter,system-ui,sans-serif}.rf-st3 span{font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:#a9c4ea;text-align:center}
.rf-st3 u{grid-column:1/4;height:4px;background:#ffffff22;border-radius:2px;display:block}.rf-st3 s{display:block;height:100%;border-radius:2px;background:linear-gradient(90deg,#06b6d4,#22c55e,#f59e0b,#ef4444)}
@media(max-width:1100px){.rf-mm{grid-template-columns:minmax(0,1fr)}.rf-ll{display:none}}
.rf-mm.nl{grid-template-columns:minmax(0,1fr)}.rf-mm.nl .rf-ll{display:none}
/* compactar como la maqueta aprobada: barra de dias + pestañas en una fila, columna derecha corta, una sola pantalla */
.refx .rf-h .bar2 .grp:nth-child(2){display:none}.refx .rf-h .bar2 .grp:first-child a:nth-child(n+9):nth-child(-n+11){display:none}
.refx .rf-h{margin:0 0 8px;flex-wrap:nowrap}.refx .rf-h .rf-tabs button{padding:8px 13px;font-size:13.5px}
.refx .rf-chips{margin:0 0 8px}.refx .rf-chips button{padding:8px 6px;font-size:13px}
.refx .rf-wl{margin:0 0 8px}.refx .rf-wc{padding:6px 8px}
.refx .rf-side .rf-card{padding:10px 12px;margin-bottom:8px}.refx .rf-side .rf-card h3{font-size:13px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:6px}
.refx .rf-side .rf-wt h3{margin:-10px -12px 6px;padding:9px 12px}
.refx .rf-side .rf-ds{padding:5px 0;gap:8px;grid-template-columns:34px minmax(0,1fr) auto}.refx .rf-side .rf-ds .cr img,.refx .rf-side .rf-ds .cr .lo{width:32px!important;height:32px!important;font-size:10px!important}.refx .rf-side .rf-ds b{font-size:12.5px}.refx .rf-side .rf-ds a{padding:5px 9px;font-size:11px}
.refx .rf-side .rf-gp{padding:5px 0;gap:8px}.refx .rf-side .rf-gp:nth-child(n+5){display:none}.refx .rf-side .rf-av{width:30px;height:30px}.refx .rf-side .rf-gn{font-size:12.5px}.refx .rf-side .rf-gp b{font-size:16px}
.refx .rf-side .rf-big{font-size:26px;margin:-2px 0 2px}.refx .rf-side .rf-ch{height:70px}
.refx .rf-side .rf-sb{padding:4px 0;font-size:12.5px;grid-template-columns:84px 1fr 24px}
.refx .rf-side .rf-pills{margin-bottom:6px}.refx .rf-side .rf-pills button{padding:4px 9px;font-size:11px}

/* columna derecha compacta; Clasificaciones y Partidos por deporte en vidrio blanco; graficas en degradado */
.refx .rf-side .rf-fill{flex:none!important;justify-content:flex-start!important}.refx .rf-side .rf-gp{padding:9px 0}
.refx .rf-side .rf-wt{background:linear-gradient(135deg,#ffffffd9,#ffffff8c 60%,#ffffffb3)!important;border:1px solid #ffffffa6!important;box-shadow:inset 0 1px 0 #fff,0 12px 32px #02102855!important;color:#0b1b33;overflow:hidden}
.refx .rf-side .rf-wt *:not(h3):not(h3 *):not(img):not(.lo){color:#0b1b33!important}
.refx .rf-side .rf-wt h3{margin:-16px -16px 10px;padding:11px 16px;background:linear-gradient(90deg,#0f2f66e6,#1d4f9cb3);color:#fff!important}.refx .rf-side .rf-wt h3 a{color:#cfe4ff!important}
.rf-sb i{height:9px!important;background:color-mix(in srgb,var(--c) 22%,#dfe8f5)!important}.rf-sb i::after{background:linear-gradient(90deg,var(--c),color-mix(in srgb,var(--c) 55%,#7c3aed))!important;box-shadow:0 0 6px #0003}

`
  const v2hero = nm => {
    const st = S(), im = /^(https:\/\/|\/uploads\/[a-f0-9]{24}\.(png|jpg|webp)$|\/media\/)[^\s"'<>]*$/.test(st.heroImage || '') ? st.heroImage : '', vd = /^(https:\/\/|\/uploads\/[a-f0-9]{24}\.(mp4|webm|mov)$)[^\s"'<>]*$/.test(st.heroVideo || '') ? st.heroVideo : ''
    return `<div class="v2hero${im || vd ? ' med' : ''}"${im && !vd ? ` style="background-image:linear-gradient(90deg,#050c14d9,#050c1466 60%,#050c1499),url('${esc(im)}');background-size:cover;background-position:center"` : ''}>${vd ? `<video class="hv" src="${esc(vd)}" muted loop autoplay playsinline${im ? ` poster="${esc(im)}"` : ''}></video>` : ''}<div class="ht"><i>${nm}</i><h1>TODOS LOS PARTIDOS,<br>EN UN SOLO LUGAR</h1></div>${im || vd ? '' : require('./preview').ic('futbol', 96)}</div>`
  }
  function shell({ title, seoTitle = '', desc, path, body, head = '', noindex = false, nav = '', kw = [], og = '', sp = 'futbol', card = null, live = false, ref = false, own = '' }) {
    const st = S(), c = st.colors || {}, origin = '__ORIGIN__', name = esc(st.name || 'PLANETA')
    const u2 = x => /^(https:\/\/|\/)[^\s"'<>]{1,300}$/.test(x || '') ? x : '', lt = u2(st.logoLight || st.logoDark), dk = u2(st.logoDark || st.logoLight), fav = u2(st.favicon) || lt || '/icon.svg'
    const abs = u => !u ? '' : u.startsWith('/') ? origin + u : u, ogImg = abs(u2(og || st.partidosOg || st.ogImage) || lt || dk)
    const words = [...new Set([...kw, ...String(st.partidosKeywords || '').split(','), ...String(st.seoKeywords || '').split(','), ...KW_BASE].map(x => x.trim()).filter(Boolean))].join(', ').slice(0, 400)
    const ld = { '@context': 'https://schema.org', '@type': 'WebSite', name: st.name || 'PLANETA', url: origin + '/partidos', inLanguage: 'es' }
    const site = JSON.stringify({ name: st.name || '', logoDark: dk, logoLight: lt, icon: fav, snd: st.matchSound !== false, crowd: st.matchCrowd !== false, scope: st.matchSoundScope || 'all' })
    let out = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${name}"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><link rel="manifest" href="/manifest.webmanifest">
<title>${esc(seoTitle || title)} · ${name}</title><meta name="description" content="${esc(desc).slice(0, 300)}"><meta name="keywords" content="${esc(words)}">${noindex ? '<meta name="robots" content="noindex,follow">' : '<meta name="robots" content="index,follow,max-image-preview:large">'}
<link rel="icon" href="${esc(fav)}"><link rel="shortcut icon" href="${esc(fav)}"><link rel="apple-touch-icon" href="${esc(u2(st.favicon) || '/icon-192.png')}"><link rel="canonical" href="${origin}${esc(path)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc).slice(0, 200)}"><meta property="og:type" content="website"><meta property="og:url" content="${origin}${esc(path)}"><meta property="og:site_name" content="${name}"><meta property="og:locale" content="es_LA">${ogImg ? `<meta property="og:image" content="${esc(ogImg)}">${og && card ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : ''}<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(ogImg)}">` : '<meta name="twitter:card" content="summary">'}<meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc).slice(0, 200)}"><meta name="theme-color" content="#0f172a">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>${head}
<style>:root{--ac:${esc(c.accent || '#2fb59a')}}</style><link rel="stylesheet" href="/portal.css?v=${BUILD}"><style>:root:root:root:root body *,:root:root:root:root body *::before,:root:root:root:root body *::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}</style>${st.designOld === true ? '' : `<style>${V2CSS}</style>${REFON() && !own ? `<style>:root{--ac2:${/^#[0-9a-f]{6}$/i.test(st.portAccent || '') ? st.portAccent : '#1d6fe8'}}${SKINCSS}</style>` : ''}<style>:root{--ulg:${(+st.uiLogo || 100) / 100};--utm:${(+st.uiTeam || 100) / 100};--utx:${(+st.uiText || 100) / 100}}
.v2g .rw .tm img,.v2g .rw .tm .lo{width:calc(38px*var(--ulg))!important;height:calc(38px*var(--ulg))!important}
.v2g .cv-t img,.v2g .cv-t .cr{width:calc(34px*var(--ulg))!important;height:calc(34px*var(--ulg))!important}
.v2g .lp-tm img,.v2g .lp-tm .ph,.v2g .lp-tm .lo{width:calc(64px*var(--ulg))!important;height:calc(64px*var(--ulg))!important}
.v2g .mh .tm2 img,.v2g .mh .tm2 .lo{max-width:none;width:calc(84px*var(--ulg))!important;height:calc(84px*var(--ulg))!important}
.v2g .rw .tm>span:not(.lo){font-size:calc(15px*var(--utm))!important}.v2g .cv-t b{font-size:calc(14px*var(--utm))!important}.v2g .lp-tm b{font-size:calc(20px*var(--utm))!important}.v2g .tb td{font-weight:500}.v2g .tb td.p,.v2g .tb td.rk,.v2g .tb th{font-weight:600}
.v2g .box h4,.v2g .lg h3{font-weight:600}.v2g .rw .tm>span:not(.lo),.v2g .cv-t b{font-weight:600!important}.v2g .cv-s{font-weight:700}
.v2g .v2side a,.v2g .tn,.v2g .pl2 span{font-weight:500}.v2g .hrow h1{font-weight:700}.v2g .chip{font-weight:500}
.v2hub .v2xt{order:10}
.v2g .mh .nm{zoom:var(--utm)}
.v2g .tb,.v2g .box h4,.v2g .lg h3,.v2g .pl2,.v2g .cv-h em,.v2g .cv-f,.v2g .v2side a,.v2g .rw .tl2{zoom:var(--utx)}</style>`}${ref ? `<style>${REFCSS}</style>` : ''}<script>try{var t=localStorage.getItem('portalTheme');if(t)document.documentElement.dataset.theme=t}catch(e){}</script></head>
<body data-site='${esc(site)}'${live ? ' data-live="1"' : ''}${card ? ` data-card='${esc(JSON.stringify(card))}'` : ''}><header class="top"><div class="w"><a class="brand" href="/partidos" aria-label="${name}">${lt ? `<img class="lt" src="${esc(lt)}" alt="${name}"><img class="dk" src="${esc(dk)}" alt="">` : `<b>${name}</b>`}</a><div class="sptd" role="navigation" aria-label="Deportes"><a href="/partidos" class="${sp === 'inicio' && nav !== 'l' ? 'on' : ''}">Inicio</a><a href="/partidos/futbol" class="${sp === 'futbol' && nav !== 'l' ? 'on' : ''}">Fútbol</a>${st.partidosSports === false ? '' : Object.keys(SP).map(k => `<a href="/partidos/${k}" class="${sp === k && nav !== 'l' ? 'on' : ''}">${SP[k].es}</a>`).join('')}</div>${st.pronosOn === false ? '' : `<a class="tlk${nav === 'j' ? ' on' : ''}" href="/partidos/pronosticos">Pronósticos</a>`}<a class="tlk${nav === 'l' ? ' on' : ''}" href="/ligas">Ligas</a>${st.leaguesOn === true ? `<a class="tlk${nav === 'a' ? ' on' : ''}" href="/partidos/amigos"><b>🏆 Amigos</b></a>` : ''}<a class="tlk" href="/">Mapa</a><div class="srch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" data-search placeholder="Buscar equipo o liga" aria-label="Buscar equipo o liga"></div><span class="au" data-auth></span><button class="ib" data-snd type="button" aria-label="Sonido de los partidos: voz y pitidos" title="Sonido de los partidos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path class="w1" d="M16 9.500a3.500 3.500 0 0 1 0 5M18.500 7a7 7 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="w2" d="m16 9 5 6m0-6-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><button class="ib" data-theme-toggle type="button" aria-label="Cambiar tema claro u oscuro"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 4a8 8 0 0 0 0 16Z" fill="currentColor"/></svg></button></div></header>
${st.designOld === true ? `<div class="pg"><div class="w">${body}</div></div>` : `<div class="pg v2g${ref ? ' refx' : path === '/partidos' ? ' v2hub' : ''}">${v2side()}<div class="w">${sp === 'inicio' && path === '/partidos' && !ref ? v2hero(name) : ''}<!--pb-->${body}<!--/pb--></div></div>`}
<nav class="bnav" aria-label="Navegación principal"><a href="/partidos" class="${sp === 'inicio' && nav !== 'l' ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.500 12 5l8 6.500V20h-5v-5H9v5H4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><span>Inicio</span></a><a href="/partidos/futbol" class="${sp === 'futbol' && nav !== 'l' ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.500" fill="none" stroke="currentColor" stroke-width="2"/><path d="m12 8 3.500 2.500-1.300 4H9.800l-1.300-4Z" fill="currentColor"/></svg><span>Fútbol</span></a>${st.pronosOn === false ? '' : `<a href="/partidos/pronosticos" class="${nav === 'j' ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.500" fill="currentColor"/></svg><span>Jugar</span></a>`}<a href="/ligas" class="${nav === 'l' ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0V4Zm0 2H4v2a3 3 0 0 0 3 3m10-5h3v2a3 3 0 0 1-3 3M12 14v4m-3.500 2h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Ligas</span></a><a href="/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 6 5-2 6 2 5-2v14l-5 2-6-2-5 2Zm5-2v14m6-12v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><span>Mapa</span></a>${st.partidosSports === false ? '' : `<details class="bmore${sp !== 'inicio' && sp !== 'futbol' && nav !== 'l' ? ' on' : ''}"><summary><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.500" height="6.500" rx="1.500" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.500" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.500" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.500" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>Deportes</span></summary><div class="bsheet">${Object.keys(SP).map(k => `<a href="/partidos/${k}" class="${sp === k && nav !== 'l' ? 'on' : ''}">${SP[k].es}</a>`).join('')}</div></details>`}</nav>
${st.designOld === true ? '' : `<div class="v2f"><div><span class="lg1">${name}</span>Pasión por el Deporte</div><div><h6>Deportes</h6>${['futbol|Fútbol', 'baloncesto|Baloncesto', 'beisbol|Béisbol', 'hockey|Hockey', 'nfl|Fútbol Americano', 'tenis|Tenis', 'mma|MMA'].map(x => `<a href="/partidos/${x.split('|')[0]}">${x.split('|')[1]}</a>`).join('')}</div><div><h6>Ligas</h6><a href="/liga/eng.1">Premier League</a><a href="/liga/esp.1">LaLiga</a><a href="/liga/ita.1">Serie A</a><a href="/liga/ger.1">Bundesliga</a><a href="/liga/fra.1">Ligue 1</a></div><div><h6>Utilidades</h6><a href="/partidos">Calendario</a><a href="/">Mapa</a><a href="/partidos/pronosticos">Pronósticos</a><a href="/ligas">Estadísticas</a></div><div><h6>Legal</h6><a href="/terminos">Términos de uso</a><a href="/privacidad">Política de privacidad</a></div><div><h6>Síguenos en:</h6><span class="soc"></span><span class="soc"></span><span class="soc"></span><span class="soc"></span></div></div><div class="v2c"><span>© 2026 ${name}. Todos los derechos reservados.</span><span>Todos los partidos, en un solo lugar.</span></div>`}<footer><div class="w"><span>${name} · Resultados, tablas y estadísticas de fútbol. Datos de ESPN.</span><span><a href="/partidos">Resultados</a><a href="/ligas">Ligas</a>${S().leaguesOn === true ? '<a href="/partidos/amigos">Ligas de amigos</a>' : ''}<a href="/">Mapa</a><a href="/terminos">Términos</a><a href="/privacidad">Privacidad</a></span></div></footer><script type="module" src="/portal.js?v=${BUILD}"></script></body></html>`
    if (!own && REFON() && st.designOld !== true) {
      const fr = pfFrame(st.name || 'PLANETA', lt, nav === 'l' ? 'l' : /pronosticos/.test(path) ? 'p' : /amigos/.test(path) ? 'a' : sp === 'inicio' ? 'i' : sp)
      out = out.replace(/<header class="top">[\s\S]*?<\/header>/, () => fr.top).replace(/<aside class="v2s">[\s\S]*?<\/aside>/, () => fr.sd)
    }
    if (own) {
      out = out.replace(/<link rel="stylesheet" href="\/portal\.css[^>]*>[\s\S]*?(<script>try\{var t=localStorage)/, () => '<style>:root{--ulg:' + (Math.max(60, Math.min(220, +st.uiLogo || 100)) / 100) + ';--utm:' + (Math.max(70, Math.min(170, +st.uiTeam || 100)) / 100) + ';--utx:' + (Math.max(70, Math.min(150, +st.uiText || 100)) / 100) + '}' + PORTCSS + '</style><script>try{var t=localStorage')
      out = out.replace(/(<body[^>]*>)[\s\S]*?(<script type="module")/, (m0, a1, a2) => a1 + own + a2)
    }
    if (st.pronosOn === false) out = out.replace(/<a [^>]*href="\/partidos\/pronosticos"[^>]*>(?:(?!<\/a>)[\s\S])*<\/a>/g, '')   // interruptor del admin: sin Pronósticos en ningún menú
    return out
  }
  // botones para compartir: la tarjeta con tu marca (la misma del mapa) y enlaces directos a las redes
  const SOC = {'wa': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#25d366"/><path d="M12 5.6a6.4 6.4 0 0 0-5.5 9.7L5.6 18.4l3.2-.9A6.4 6.4 0 1 0 12 5.6Z" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.6 9.2c.2 2.2 2 4.3 4.7 5.2l1-1.2-1.7-.9-.8.7c-.8-.4-1.6-1.2-2-2l.7-.8-.8-1.8Z" fill="#fff"/></svg>', 'fb': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1877f2"/><path d="M13.4 19v-6.2h2.1l.4-2.5h-2.5V8.7c0-.7.3-1.2 1.3-1.2h1.3V5.3c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.200-3.2 3.300v1.800H8.800v2.500h2.100V19h2.500Z" fill="#fff"/></svg>', 'x': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#111"/><path d="M7.200 7.200l9.600 9.600M16.800 7.200l-9.600 9.600" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', 'tg': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#29a9eb"/><path d="M18.600 6.200 5.400 11.300c-.9.300-.9.900-.2 1.100l3.300 1 1.300 3.900c.2.500.3.600.7.600.3 0 .5-.1.700-.3l1.800-1.700 3.400 2.500c.6.300 1.100.2 1.300-.6l2.200-10.500c.3-1-.4-1.500-1.300-1.100Zm-9 6 6.900-4.300c.3-.2.600-.1.400.1l-5.600 5.100-.2 2.300-1.500-3.200Z" fill="#fff"/></svg>', 'cp': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'}
  const shareBar = (url, text, m, city, inl) => `<div class="sh${inl ? ' inl' : ''}">${m ? `<button class="main" type="button" data-share data-url="__ORIGIN__${esc(url)}" data-text="${esc(text)}" data-city="${esc(city || '')}" data-m="${esc(JSON.stringify(m))}">Compartir tarjeta</button>` : ''}<div class="ico"><a target="_blank" rel="noopener" title="WhatsApp" aria-label="Compartir en WhatsApp" href="https://wa.me/?text=${encU(text + ' __ORIGIN__' + url)}">${SOC.wa}</a><a target="_blank" rel="noopener" title="Facebook" aria-label="Compartir en Facebook" href="https://www.facebook.com/sharer/sharer.php?u=${encU('__ORIGIN__' + url)}">${SOC.fb}</a><a target="_blank" rel="noopener" title="X" aria-label="Compartir en X" href="https://twitter.com/intent/tweet?text=${encU(text)}&url=${encU('__ORIGIN__' + url)}">${SOC.x}</a><a target="_blank" rel="noopener" title="Telegram" aria-label="Compartir en Telegram" href="https://t.me/share/url?url=${encU('__ORIGIN__' + url)}&text=${encU(text)}">${SOC.tg}</a><button type="button" title="Copiar enlace" aria-label="Copiar enlace" data-copy="__ORIGIN__${esc(url)}">${SOC.cp}</button></div></div>`
  // sin logo ni bandera en ESPN: un escudo con las iniciales y un color fijo por equipo (nunca un círculo vacío)
  const crest = name => {
    const w = String(name || '').replace(/[/(),.]/g, ' ').split(/\s+/).filter(x => x && !/^(fc|cf|sc|ac|cd|fk|sk|afc|club|de|del|la|el|the|of|and|y|u\d+|w)$/i.test(x))
    const ini = (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)).toUpperCase()
    let h = 0; for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) % 360
    return `<span class="lo ini" style="--h:${h}" aria-hidden="true">${esc(ini)}</span>`
  }
  const cityOf = new Map(), qCity = db.prepare("SELECT city, COUNT(*) AS n FROM match_archive WHERE venue = ? AND city != '' AND lower(city) != lower(venue) GROUP BY city ORDER BY n DESC LIMIT 1")
  const hab = new Map()   // sede habitual de cada equipo en cada liga (la que más usó en los partidos guardados)
  const qHab = db.prepare("SELECT venue, city, COUNT(*) AS n FROM match_archive WHERE home = ? AND slug = ? AND venue != '' GROUP BY venue, city ORDER BY n DESC LIMIT 1")
  function withVenue(r) {
    let v = String(r.venue || '').trim(), c = String(r.city || '').trim(), h = false
    if (v && c && v.toLowerCase() === c.toLowerCase()) c = ''   // ESPN a veces repite el estadio como ciudad
    if (v && !c) { let x = cityOf.get(v); if (x === undefined) { x = qCity.get(v)?.city || ''; cityOf.set(v, x); if (cityOf.size > 3000) cityOf.clear() } c = x }   // sin ciudad: la que ya se guardó para ese mismo estadio
    if (!v && (r.sport || 'futbol') === 'futbol' && r.slug) {
      const k = r.home + '|' + r.slug, g = hab.get(k); let x = g && now() - g.t < 6 * 3600e3 ? g.v : undefined
      if (x === undefined) { const q = qHab.get(r.home, r.slug); x = q && q.n >= 2 ? q : null; hab.set(k, { t: now(), v: x }); if (hab.size > 3000) hab.clear() }
      if (x) { v = x.venue; c = x.city || c; h = true }
    }
    return v === r.venue && c === r.city ? r : { ...r, venue: v, city: c, vh: h }
  }
  // la tarjeta del partido dentro de la página: así también puede aparecer en Google Imágenes
  const cardImg = r => { const c = cardOf(r); return c.og ? `<img class="mcard" src="${esc(c.og)}" alt="${esc(`${tn(r.home)} ${r.gh == null ? 'vs' : r.gh + ' - ' + r.ga} ${tn(r.away)} · ${lgName(r)} · ${longDay(r.day)}`)}" width="1200" height="630" loading="lazy">` : '' }
  // línea de tiempo del partido: goles y tarjetas sobre una barra de 90 minutos (local arriba, visitante abajo)
  const tbar = (ev, r) => {
    const es = (ev || []).filter(e => e.type === 'Goal' || e.type === 'Card'); if (!es.length) return ''
    const mx = Math.max(90, ...es.map(e => (e.t || 0) + (e.x || 0))), pos = m => Math.min(98, Math.max(2, m * 100 / mx)).toFixed(1)
    const dot = e => {
      const red = /red/i.test(e.d), cls = e.type === 'Goal' ? 'g' : red ? 'r' : 'y', home = e.team === r.home
      const what = e.type === 'Goal' ? (e.d === 'Penalty' ? 'Gol de penal' : e.d === 'Own Goal' ? 'Autogol' : 'Gol') : red ? 'Tarjeta roja' : 'Tarjeta amarilla'
      return `<i class="tbm ${cls} ${home ? 'h' : 'a'}" style="left:${pos((e.t || 0) + (e.x || 0))}%" title="${esc(`${e.t}${e.x ? '+' + e.x : ''}' ${what} · ${e.p || tn(e.team)}`)}" tabindex="0"></i>`
    }
    return `<div class="tbar" role="img" aria-label="Línea de tiempo del partido"><span class="tl0">${esc(tn(r.home))}</span><div class="tbl"><b class="ht" style="left:${pos(45)}%"></b>${es.map(dot).join('')}</div><span class="tl1">${esc(tn(r.away))}</span></div><div class="tbs"><span></span><div><span>0'</span><span>45'</span><span>${mx}'</span></div><span></span></div>`
  }
  const logoOf = (u, name) => img(u) ? `<img src="${esc(img(u))}" alt="" loading="lazy" width="16" height="16" data-n="${esc(name || '')}">` : crest(name)
  const nm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, ''), sameT = (a, b) => { const x = nm(a), y = nm(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)) }
  // goles, penales, autogoles, amarillas y rojas de un equipo, con minuto (se usa en la lista, en las tarjetas en vivo y en el encabezado)
  const evChips = (evs, tm, short) => {
    const g = new Map(), o = []
    for (const e of evs) {
      if (!sameT(e.team, tm)) continue
      const mk = `${e.t}${e.x ? '+' + e.x : ''}'`
      if (e.type === 'Goal' && e.d !== 'Missed Penalty') { const k = (e.p || '—') + (e.d === 'Own Goal' ? '#' : ''); if (!g.has(k)) { g.set(k, { ico: '⚽', p: e.p || '—', note: e.d === 'Own Goal' ? ' (autogol)' : '', m: [] }); o.push(g.get(k)) } g.get(k).m.push(mk + (e.d === 'Penalty' ? '(p)' : '')) }
      else if (e.type === 'Goal') o.push({ ico: '✖', p: e.p || '—', note: ' penal fallado', m: [mk] })
      else if (e.type === 'Card') o.push({ ico: /red/i.test(e.d) ? '🟥' : '🟨', p: e.p || '—', note: '', m: [mk] })
    }
    return o.map(x => `<span>${x.ico} ${esc(short ? String(x.p).trim().split(/\s+/).slice(-1)[0] : x.p)}${short ? '' : esc(x.note)} ${esc(x.m.join(' '))}</span>`).join('')
  }
  const evSum = (evs, tm) => {
    const g = [], y = [], rd = []
    for (const e of evs) {
      if (!sameT(e.team, tm)) continue
      const mk = `${e.t}${e.x ? '+' + e.x : ''}'`
      if (e.type === 'Goal' && e.d !== 'Missed Penalty') g.push(mk + (e.d === 'Penalty' ? '(p)' : e.d === 'Own Goal' ? '(ag)' : ''))
      else if (e.type === 'Card') (/red/i.test(e.d) ? rd : y).push(mk)
    }
    const one = (ico, a) => a.length ? `<span>${ico} <b>${a.length}</b> <i>${esc(a.join(' '))}</i></span>` : ''
    return one('⚽', g) + one('🟨', y) + one('🟥', rd)
  }
  function matchRow(r, mixed = false) {
    r = withVenue(r)
    const evs = evOf(r), eh = evs.length ? evSum(evs, r.home) : '', ea = evs.length ? evSum(evs, r.away) : ''
    const cls = isLive(r) ? 'lv' : isDone(r) ? 'fn' : 'nx', hw = isDone(r) && r.gh > r.ga, aw = isDone(r) && r.ga > r.gh
    const isSp = r.sport && r.sport !== 'futbol', url = matchUrl(r), sc = r.gh == null ? '–' : r.gh + '-' + r.ga
    const canPred = r.kickoff > now() && !isLive(r) && !isDone(r) && !['PST', 'CANC', 'ABD', 'AWD', 'WO'].includes(r.status) && PRED.on()
    const names = evs.length ? `<div class="xl"><div>${evChips(evs, r.home)}</div><div>${evChips(evs, r.away)}</div></div>` : ''
    const info = [r.venue ? esc(r.venue) + (r.city ? ', ' + esc(r.city) : '') + (r.vh ? ' (sede habitual)' : '') : '', isSp && r.info ? esc(r.info) : ''].filter(Boolean).join(' · ')
    return `<details class="mx ${cls}${isSp ? ' sp' : ''}" data-id="${r.id}" data-sp="${esc(r.sport || 'futbol')}" data-hn="${esc(r.home)}" data-an="${esc(r.away)}"><summary class="rw${mixed ? ' hubr' : ''}">${mixed ? `<span class="tl2"><span class="t">${isLive(r) ? '<i></i>' : ''}${esc(stLabel(r))}</span><span class="lgc"><span class="tg" style="--c:${(SPN[r.sport || 'futbol'] || SPN.futbol)[1]}">${esc((SPN[r.sport || 'futbol'] || SPN.futbol)[0])}</span><em>${esc(lgName(r))}</em></span></span>` : `<span class="t">${isLive(r) ? '<i></i>' : ''}${esc(stLabel(r))}</span>`}<span class="ev e1">${eh}</span><span class="tm h${hw ? ' w2' : isDone(r) && aw ? ' lo2' : ''}"><span>${esc(tn(r.home))}</span>${logoOf(r.hl, r.home)}</span><span class="sc">${sc}</span><span class="tm a${aw ? ' w2' : isDone(r) && hw ? ' lo2' : ''}">${logoOf(r.al, r.away)}<span>${esc(tn(r.away))}</span></span><span class="ev e2">${ea}</span><i class="chev"></i>${canPred ? `<span class="qp" data-qp="${r.id}" title="Pronostica gratis y gana puntos"><em>Juega</em><button type="button" data-v="H" aria-label="Gana ${esc(tn(r.home))}">Gana</button>${isSp ? '' : '<button type="button" data-v="D" aria-label="Empate">Empate</button>'}<button type="button" data-v="A" aria-label="Gana ${esc(tn(r.away))}">Gana</button></span>` : ''}</summary><div class="xp">${canPred ? `<div class="box pred" data-mid="${r.id}" data-h="${esc(tn(r.home))}" data-a="${esc(tn(r.away))}" hidden></div>` : ''}${names}${info ? `<div class="xi">${info}</div>` : ''}<div class="xa"><a class="pb p" href="${esc(url)}">Ver partido completo ›</a><button type="button" class="pb fw" data-follow="${esc(r.home)}" data-l="${esc(tn(r.home))}">☆ Seguir ${esc(tn(r.home))}</button><button type="button" class="pb fw" data-follow="${esc(r.away)}" data-l="${esc(tn(r.away))}">☆ Seguir ${esc(tn(r.away))}</button><button type="button" class="pb" data-copy="__ORIGIN__${esc(url)}">Copiar enlace</button><div class="rs" data-rs='${esc(JSON.stringify({ id: r.id < 0 ? 'e' + -r.id : 's' + r.id, u: url, t: `${tn(r.home)} ${r.gh ?? ''}${r.gh == null ? 'vs' : '-' + r.ga} ${tn(r.away)} · ${lgName(r)}` }))}'></div></div></div></details>`
  }
  const TOPORDER = Object.keys(LG)
  function groups(rows) {
    const g = new Map()
    for (const r of rows) { const k = r.slug || ('x|' + (r.league || '')); if (!g.has(k)) g.set(k, { slug: r.slug, league: lgName(r), country: r.country, rows: [] }); g.get(k).rows.push(r) }
    const rank = x => { const i = TOPORDER.indexOf(x.slug); return i < 0 ? 999 : i }
    return [...g.values()].sort((a, b) => (b.rows.some(isLive) - a.rows.some(isLive)) || rank(a) - rank(b) || b.rows.length - a.rows.length || a.league.localeCompare(b.league))
  }
  const gk = g => g.slug || 'x:' + slugify(g.league)
  const leagueBlock = (g, open, plain, tag) => `<details class="lg"${open ? ' open' : ''}${plain ? ' data-o="1"' : ''} data-k="${esc(gk(g))}"><summary>${tag ? `<span class="tg" style="--c:${(SPN[g.rows[0].sport || 'futbol'] || SPN.futbol)[1]}">${esc((SPN[g.rows[0].sport || 'futbol'] || SPN.futbol)[0])}</span>` : ''}${badge(g.slug, g.league)}<span class="ln">${esc(g.league)}</span>${g.slug && !plain ? `<small>${esc(lgRegion(g.slug))}</small>` : ''}${g.rows.some(isLive) ? `<small class="lvc">● ${g.rows.filter(isLive).length} en vivo</small>` : ''}<span class="sp1"></span>${g.slug && !plain ? `<a class="mu" href="/liga/${esc(g.slug)}" style="font-size:11.5px;font-weight:600">Tabla</a>` : ''}<button type="button" class="fav" data-fav="${esc(gk(g))}" aria-label="Seguir esta liga">☆</button><small class="cnt">${g.rows.length}</small></summary><div class="gr">${g.rows.map(r => matchRow(r)).join('')}</div></details>`
  const chipsBar = gs => `<div class="chips" data-chips><button type="button" class="chip on" data-lg="all">Todas</button><button type="button" class="chip" data-lg="fav">★ Mis ligas</button>${gs.map(g => `<button type="button" class="chip" data-lg="${esc(gk(g))}">${esc(g.league)}${g.rows.some(isLive) ? ` <b>●${g.rows.filter(isLive).length}</b>` : ''}</button>`).join('')}</div>`
  // fechas: una sola fila corta (se desliza en el celular)
  const dayNav = (cur, base = '/partidos', today = base) => {
    const out = [], t0 = now(), shift = (d, n) => dayOf(Date.parse(d + 'T12:00:00Z') + n * 864e5), lab = n => n === 0 ? 'Hoy' : n === -1 ? 'Ayer' : n === 1 ? 'Mañana' : ''
    const a = `<a class="ar" href="${base}/${shift(cur, -1)}" aria-label="Día anterior">‹</a>`, b = `<a class="ar" href="${base}/${shift(cur, 1)}" aria-label="Día siguiente">›</a>`
    for (let i = -3; i <= 6; i++) { const d = dayOf(t0 + i * 864e5), dt = new Date(d + 'T12:00:00Z'); out.push(`<a href="${i === 0 ? today : base + '/' + d}" class="${d === cur ? 'on' : ''}">${lab(i) || esc(dt.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).replace('.', ''))}</a>`) }
    return `<span class="grp">${a}${out.join('')}${b}</span><span class="grp"><input class="dp" type="date" data-date data-base="${base}" value="${esc(cur)}" aria-label="Elegir fecha"></span>`
  }

  // tarjeta del partido (como la del mapa): escudos grandes, marcador grande, estado y estadio; sin listas de minutos
  const lpXI = (det, k) => { const d = det?.lineups?.[k], st = (d?.players || []).filter(p => p.st).sort((a, b) => (a.fp || 99) - (b.fp || 99)).slice(0, 11)
    const fm = String(d?.formation || '').split('-').map(Number).filter(n => n > 0)
    const sb = (d?.players || []).filter(p => !p.st).slice(0, 9).map(p => [String(p.n ?? ''), String(p.name || '').trim().slice(0, 22)])
    return st.length === 11 ? { p: st.map(p => [String(p.n ?? ''), String(p.name || '').trim().split(/\s+/).slice(-1)[0].slice(0, 12), String(p.name || '').trim().slice(0, 22)]), f: fm.reduce((a, b) => a + b, 0) === 10 ? fm.join('-') : '', s: sb } : { p: [], f: '', s: sb } }
  const lpHolder = (r, det) => { const h = lpXI(det, 'home'), a = lpXI(det, 'away')
    const ev = evOf(r).filter(e => (e.type === 'Goal' && e.d !== 'Missed Penalty') || e.type === 'Card').slice(0, 30).map(e => [e.type === 'Goal' ? (e.d === 'Own Goal' ? 'og' : 'g') : /red/i.test(e.d) ? 'r' : 'y', +e.t || 0, sameT(e.team, r.home) ? 0 : 1, String(e.p || '').slice(0, 22)])
    const cty = LG[r.slug] && !/^(world|europe|international|n\/c america|south america|asia|africa)$/i.test(String(r.country || '')) ? String(r.country || '') : ''   // el país solo en ligas locales; en copas internacionales va el nombre de la liga
    return `<div id="lp" hidden data-vid="${esc(/^(https:\/\/|\/uploads\/)[^\s"'<>]*\.(mp4|webm|mov)$/.test(S().stadiumVideo || '') ? S().stadiumVideo : '')}" data-bg="${esc(/^(https:\/\/|\/uploads\/|\/media\/)[^\s"'<>]*$/.test(S().stadiumImage || '') ? S().stadiumImage : '')}" data-id="${r.id}" data-h="${esc(r.home)}" data-a="${esc(r.away)}" data-hn="${esc(tn(r.home))}" data-an="${esc(tn(r.away))}" data-hl="${esc(img(r.hl))}" data-al="${esc(img(r.al))}" data-st="${esc(r.status)}" data-el="${+r.el || 0}" data-gh="${+r.gh || 0}" data-ga="${+r.ga || 0}" data-ko="${esc(hhmm(r.kickoff))}" data-lg="${esc(lgName(r))}" data-hf="${esc(h.f)}" data-af="${esc(a.f)}" data-hp="${esc(JSON.stringify(h.p))}" data-ap="${esc(JSON.stringify(a.p))}" data-hs="${esc(JSON.stringify(h.s))}" data-as="${esc(JSON.stringify(a.s))}" data-ev="${esc(JSON.stringify(ev))}" data-cty="${esc(cty)}" data-url="${esc(matchUrl(r))}"></div>` }
  // «Partido del día presentado por X»: franja de patrocinio (se activa y configura en el panel; si pones un partido, solo sale en ese)
  const sponsorBox = (r) => { const sp = S().sponsor; if (!sp || !sp.on || !sp.name || (sp.matchId && r && String(r.id) !== String(sp.matchId))) return ''
    return `<div class="spons"><span>${r ? 'Partido del día presentado por' : 'Presentado por'}</span> <a href="/ir/patrocinador" target="_blank" rel="noopener sponsored nofollow"><b>${esc(sp.name)}</b>${sp.text ? ' · ' + esc(sp.text) : ''}</a></div>` }
  const betSlot = (r, cls = 'betb') => S().betsOn && !isDone(r) && !['PST', 'CANC', 'ABD', 'AWD', 'WO'].includes(r.status) ? `<span class="${cls}" data-bet="${r.id}"${r.id < 0 ? ` data-eid="${-r.id}" data-osp="${esc(r.sport || 'futbol')}"` : ''}></span>` : ''
  const STADIUM_BG = 'https://images.unsplash.com/photo-1459865264687-595d652de67e?w=800&q=75&auto=format&fit=crop'   // la misma foto de la tarjeta del mapa
  // tarjeta del partido como la del mapa: foto de estadio, escudos grandes, marcador, estado, goles con minuto y tarjetas por equipo
  const bigCard = (r, big) => {
    r = withVenue(r)
    const lv = isLive(r), dn = isDone(r), sp = SPN[r.sport || 'futbol'] || SPN.futbol, hw = dn && r.gh > r.ga, aw = dn && r.ga > r.gh, evs = evOf(r)
    const evLine = tm => { const mine = evs.filter(e => sameT(e.team, tm)), g = mine.filter(e => e.type === 'Goal' && e.d !== 'Missed Penalty').map(e => (e.t || '') + "'" + (e.d === 'Penalty' ? '(p)' : e.d === 'Own Goal' ? '(ag)' : ''))
      const y = mine.filter(e => e.type === 'Card' && !/red/i.test(e.d)).length, rd = mine.filter(e => e.type === 'Card' && /red/i.test(e.d)).length
      const gs = g.length ? '⚽ ' + g.slice(0, 3).join(' ') + (g.length > 3 ? ' +' + (g.length - 3) : '') : ''
      return gs || y || rd ? `<span class="mev" title="${esc(g.join(' '))}">${esc(gs)}${y ? ` 🟨${y}` : ''}${rd ? ` 🟥${rd}` : ''}</span>` : '<span class="mev"> </span>' }
    const st = lv ? `<b class="mst lv"><i></i>EN VIVO · ${esc(stLabel(r))}</b>` : dn ? '<b class="mst">FINAL</b>' : `<b class="mst nx">${esc(stLabel(r))}</b>`
    const mid = (lv || dn) && r.gh != null ? `<span class="msc">${r.gh} - ${r.ga}</span>` : '<span class="mvs">VS</span>'
    return `<a class="lc mcard${big ? ' big' : ''} ${lv ? 'lv' : dn ? 'fin fn' : 'nx'}" href="${esc(matchUrl(r))}" style="background-image:linear-gradient(180deg,#05080dcc,#05080d99 40%,#05080de6),url('${STADIUM_BG}')"><span class="mml"><span class="tg" style="--c:${sp[1]}">${esc(sp[0])}</span><em>${esc(lgName(r))}</em></span><span class="mrow"><span class="mtm${hw ? ' w' : ''}">${logoOf(r.hl, r.home)}<em>${esc(tn(r.home))}</em>${evLine(r.home)}</span><span class="mmid">${mid}${st}</span><span class="mtm${aw ? ' w' : ''}">${logoOf(r.al, r.away)}<em>${esc(tn(r.away))}</em>${evLine(r.away)}</span></span>${r.venue ? `<span class="mvn">${esc(r.venue)}</span>` : ''}${betSlot(r)}</a>`
  }
  const liveCard = r => bigCard(r)
  // tarjeta compacta del rediseño (liga, escudo y nombre de cada equipo, marcador a la derecha, minuto en verde); mismos datos y mismos enlaces que la tarjeta de antes
  const cardV2 = r => {
    r = withVenue(r)
    const lv = isLive(r), dn = isDone(r), hw = dn && r.gh > r.ga, aw = dn && r.ga > r.gh, show = (lv || dn) && r.gh != null
    const st = lv ? `<span class="cv-f lv"><i></i>${r.status === 'HT' ? 'Entretiempo' : 'EN VIVO'} · ${esc(stLabel(r))}</span>` : dn ? '<span class="cv-f">FINAL</span>' : `<span class="cv-f nx">${esc(stLabel(r))}</span>`
    const row = (u, nm, g, w) => `<span class="cv-r${w ? ' gana' : ''}"><span class="cv-t">${logoOf(u, nm)}<b>${esc(tn(nm))}</b></span><b class="cv-s">${show ? g : ''}</b></span>`
    return `<a class="lc cv2 ${lv ? 'lv' : dn ? 'fin fn' : 'nx'}" href="${esc(matchUrl(r))}" style="background-image:linear-gradient(180deg,#05080dd9,#05080da6 45%,#05080def),url('${STADIUM_BG}')"><span class="cv-h"><em>${esc(lgName(r))}</em>${lv ? '<b class="cv-live">EN VIVO</b>' : ''}</span>${row(r.hl, r.home, r.gh, hw)}${row(r.al, r.away, r.ga, aw)}${st}</a>`
  }
  const liveCard2 = r => S().designOld === true ? liveCard(r) : cardV2(r)
  // columna izquierda: competiciones (principales y por región)
  function competitions(active) {
    const rows = db.prepare("SELECT slug, MAX(league) league, COUNT(*) n FROM match_archive WHERE slug != '' AND sport = 'futbol' AND day >= ? GROUP BY slug").all(dayOf(now() - 7 * 864e5)).map(r => ({ ...r, name: lgName(r) }))
    const top = rows.filter(r => LG[r.slug]).sort((a, b) => TOPORDER.indexOf(a.slug) - TOPORDER.indexOf(b.slug)).slice(0, 14), byReg = new Map()
    for (const r of rows) { if (top.includes(r)) continue; const g = lgRegion(r.slug); if (!byReg.has(g)) byReg.set(g, []); byReg.get(g).push(r) }
    const a = r => `<a href="/liga/${esc(r.slug)}" ${r.slug === active ? 'style="font-weight:700"' : ''}>${badge(r.slug, r.name)}<span>${esc(r.name)}</span><small>${r.n}</small></a>`
    return `<div class="box"><h4>Competiciones</h4>${top.map(a).join('')}${[...byReg.entries()].map(([g, ls]) => `<details><summary>${esc(g)} <small class="mu" style="margin-left:auto">${ls.length}</small></summary>${ls.sort((x, y) => x.name.localeCompare(y.name)).map(r => `<a href="/liga/${esc(r.slug)}"><span>${esc(r.name)}</span><small>${r.n}</small></a>`).join('')}</details>`).join('')}<a href="/ligas">Ver todas las ligas <small>›</small></a></div>`
  }

  // ---- tabla de posiciones (ESPN, se pide cuando alguien abre la liga y se guarda 6 horas) ----
  const stCache = new Map()
  const stFly = new Map()   // si varias personas piden la misma tabla a la vez, ESPN recibe una sola pregunta
  function standings(slug, ms = 8000) { const c = stCache.get(slug); if (c && now() - c.t < 6 * 3600e3) return Promise.resolve(c.v); if (stFly.has(slug)) return stFly.get(slug); const p = standingsGo(slug, ms).finally(() => stFly.delete(slug)); stFly.set(slug, p); return p }
  async function standingsGo(slug, ms) {
    const c = stCache.get(slug); if (c && now() - c.t < 6 * 3600e3) return c.v
    if (!visitCall()) return c ? c.v : null
    let v = null
    try {
      const r = await espnFetch(`https://site.api.espn.com/apis/v2/sports/soccer/${encodeURIComponent(slug)}/standings`, { headers: { 'User-Agent': 'Mozilla/5.0 (tabla de posiciones)' }, signal: AbortSignal.timeout(ms) })
      if (r.ok) { const d = await r.json(), groups = d?.children?.length ? d.children : [d]
        v = groups.map(g => ({ name: g.name || '', rows: (g.standings?.entries || []).map(e => { const s = {}; for (const x of e.stats || []) s[x.name] = x.value; return { team: e.team?.displayName || '', logo: img(e.team?.logos?.[0]?.href), pj: s.gamesPlayed, g: s.wins, e: s.ties ?? s.draws, p: s.losses, gf: s.pointsFor, gc: s.pointsAgainst, dg: s.pointDifferential, pts: s.points, rank: s.rank, color: hex(e.note?.color), note: String(e.note?.description || '') } }).filter(x => x.team) })).filter(g => g.rows.length) }
    } catch { /* sin tabla */ }
    stCache.set(slug, { t: now(), v }); if (stCache.size > 150) stCache.delete(stCache.keys().next().value)
    return v
  }
  const num = x => (x == null || Number.isNaN(+x)) ? '–' : esc(Math.round(+x))
  const sgn = x => { const n = Math.round(+x); return Number.isNaN(n) ? '–' : `<span class="${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${n > 0 ? '+' + n : n}</span>` }
  const evOf = r => { try { return JSON.parse(r.ev || '[]') } catch { return [] } }
  // ---- estadísticas calculadas con los partidos guardados (resultados, goleadores, tarjetas, tabla propia) ----
  const finished = rows => rows.filter(r => isDone(r) && r.gh != null && r.ga != null)
  function teamAgg(rows) {
    const t = new Map(), T = n => { if (!t.has(n)) t.set(n, { team: n, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, pts: 0, y: 0, r: 0, btts: 0, o25: 0, cs: 0 }); return t.get(n) }
    for (const r of finished(rows)) {
      for (const [n, gf, gc] of [[r.home, r.gh, r.ga], [r.away, r.ga, r.gh]]) { const x = T(n); x.pj++; x.gf += gf; x.gc += gc; if (gf > gc) { x.g++; x.pts += 3 } else if (gf === gc) { x.e++; x.pts++ } else x.p++; if (gf > 0 && gc > 0) x.btts++; if (gf + gc > 2) x.o25++; if (gc === 0) x.cs++ }
      for (const e of evOf(r)) if (e.type === 'Card') { const x = T(e.team || ''); if (/red/i.test(e.d)) x.r++; else x.y++ }
    }
    return [...t.values()].filter(x => x.team).sort((a, b) => b.pts - a.pts || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf)
  }
  // foto del jugador: sale de las alineaciones de ESPN guardadas con el partido
  const phCache = new Map()
  const qDet = db.prepare('SELECT detail FROM match_archive WHERE id = ?')
  const phOf = (r, name) => { try { let m = phCache.get(r.id + ':' + (r.fetched || 0)); if (!m) { m = new Map(); const d = JSON.parse(r.detail || qDet.get(r.id)?.detail || '{}'); for (const k of ['home', 'away']) for (const p of d?.lineups?.[k]?.players || []) if (p.name && p.ph) m.set(p.name, p.ph); if (phCache.size > 800) phCache.clear(); phCache.set(r.id + ':' + (r.fetched || 0), m) } return m.get(name) || '' } catch { return '' } }
  function scorers(rows) {
    const m = new Map()
    for (const r of rows) for (const e of evOf(r)) if (e.type === 'Goal' && e.d !== 'Missed Penalty' && e.d !== 'Own Goal' && e.p) { const k = e.p + '|' + e.team; const o = m.get(k) || { p: e.p, team: e.team, g: 0, pen: 0, n: new Set(), ph: '' }; if (!o.ph) o.ph = phOf(r, e.p); o.g++; if (e.d === 'Penalty') o.pen++; o.n.add(r.id); m.set(k, o) }
    return [...m.values()].map(o => ({ ...o, pj: o.n.size })).sort((a, b) => b.g - a.g || a.pen - b.pen || a.p.localeCompare(b.p))
  }
  function carders(rows) {
    const m = new Map()
    for (const r of rows) for (const e of evOf(r)) if (e.type === 'Card' && e.p) { const k = e.p + '|' + e.team; const o = m.get(k) || { p: e.p, team: e.team, y: 0, r: 0 }; if (/red/i.test(e.d)) o.r++; else o.y++; m.set(k, o) }
    return [...m.values()].sort((a, b) => (b.r * 3 + b.y) - (a.r * 3 + a.y))
  }
  function leagueKpi(rows) {
    const f = finished(rows), n = f.length; if (!n) return null
    const goals = f.reduce((s, r) => s + r.gh + r.ga, 0), hw = f.filter(r => r.gh > r.ga).length, dw = f.filter(r => r.gh === r.ga).length, bt = f.filter(r => r.gh > 0 && r.ga > 0).length, o = f.filter(r => r.gh + r.ga > 2).length
    const cards = f.reduce((s, r) => s + evOf(r).filter(e => e.type === 'Card').length, 0), pc = x => Math.round(x / n * 100) + '%'
    return [['Partidos', n], ['Goles por partido', (goals / n).toFixed(2)], ['Gana local', pc(hw)], ['Empate', pc(dw)], ['Gana visita', pc(n - hw - dw)], ['Ambos anotan', pc(bt)], ['Más de 2.5 goles', pc(o)], ['Tarjetas por partido', (cards / n).toFixed(1)]]
  }
  // racha: últimos 5 partidos terminados del equipo (G ganó, E empató, P perdió); slug opcional
  function form(team, slug, notId) {
    const rs = db.prepare(`SELECT home, gh, ga FROM match_archive WHERE sport = 'futbol' AND ${slug ? 'slug = ? AND ' : ''}status IN (${DONE.map(() => '?').join(',')}) AND (home = ? OR away = ?) AND gh IS NOT NULL AND id != ? ORDER BY kickoff DESC LIMIT 5`).all(...(slug ? [slug] : []), ...DONE, team, team, notId || 0)
    return rs.reverse().map(r => { const mine = r.home === team ? r.gh : r.ga, other = r.home === team ? r.ga : r.gh; return mine > other ? 'g' : mine === other ? 'e' : 'p' })
  }
  const fmHtml = f => f.length ? `<span class="fm">${f.map(k => `<i class="${k}">${k === 'g' ? 'G' : k === 'e' ? 'E' : 'P'}</i>`).join('')}</span>` : ''
  // tabla de posiciones: la de ESPN; si no hay, la calculada con los partidos guardados (se avisa)
  const stTable = (slug, g, { mini = false, hl = [] } = {}) => `<div class="lg lgx">${g.name && !mini ? `<h3>${esc(g.name)}</h3>` : ''}<table class="tb"><thead><tr><th>#</th><th class="tn">Equipo</th><th>PJ</th>${mini ? '' : '<th class="hid">G</th><th class="hid">E</th><th class="hid">P</th><th class="hid">GF</th><th class="hid">GC</th>'}<th>DG</th><th>PTS</th>${mini ? '' : '<th>Últimas</th>'}</tr></thead><tbody>${((rs) => mini ? rs.slice(0, 8) : rs)([...g.rows].sort((x, y) => (+x.rank || 99) - (+y.rank || 99) || (+y.pts || 0) - (+x.pts || 0))).map((x, i) => { const is = hl.some(h => h && x.team && (x.team === h || x.team.includes(h) || h.includes(x.team))); return `<tr class="${is ? 'hl' : ''}"><td class="rk" style="${x.color ? 'border-left-color:' + x.color : ''}">${esc(x.rank ?? i + 1)}</td><td class="tn">${img(x.logo) ? `<img src="${esc(img(x.logo))}" alt="" loading="lazy">` : ''}${esc(tn(x.team))}${!mini && x.note ? `<span class="nt">${esc(x.note)}</span>` : ''}</td><td>${num(x.pj)}</td>${mini ? '' : `<td class="hid">${num(x.g)}</td><td class="hid">${num(x.e)}</td><td class="hid">${num(x.p)}</td><td class="hid">${num(x.gf)}</td><td class="hid">${num(x.gc)}</td>`}<td>${sgn(x.dg)}</td><td class="p">${num(x.pts)}</td>${mini ? '' : `<td>${fmHtml(form(x.team, slug))}</td>`}</tr>` }).join('')}</tbody></table></div>`
  // partidos de una liga para sus cálculos (tabla, goleadores): solo los de los últimos 200 días y sin el detalle (antes se leía todo el historial de la liga en cada página)
  const leagueRows = slug => db.prepare(`SELECT ${COLS} FROM match_archive WHERE slug = ? AND kickoff > ? ORDER BY kickoff DESC LIMIT 1500`).all(slug, now() - 200 * 864e5)
  async function tablaDe(slug, rows, ms) {
    const t = await standings(slug, ms); if (t && t.length) return { groups: t, calc: false }
    const a = teamAgg(rows); return a.length ? { groups: [{ name: '', rows: a.map((x, i) => ({ team: x.team, pj: x.pj, g: x.g, e: x.e, p: x.p, gf: x.gf, gc: x.gc, dg: x.gf - x.gc, pts: x.pts, rank: i + 1 })) }], calc: true } : null
  }
  const pbcS = (u, n, s) => `<span class="pbc" style="--s:${s}px">${img(u) ? `<img src="${esc(img(u))}" alt="" loading="lazy" data-n="${esc(n || '')}">` : crest(n)}</span>`
  const nxL = x => `<a href="${esc(matchUrl(x))}"><span class="nx2">${pbcS(x.hl, x.home, 18)}<em>${esc(tn(x.home))}</em><i>–</i>${pbcS(x.al, x.away, 18)}<em>${esc(tn(x.away))}</em></span><small>${esc(x.day === dayOf(now()) ? hhmm(x.kickoff) : x.day.slice(5))}</small></a>`
  const scorersBox = (list, n = 8) => list.length ? `<table class="tb"><thead><tr><th>#</th><th class="tn">Jugador</th><th>Equipo</th><th>PJ</th><th>Goles</th></tr></thead><tbody>${list.slice(0, n).map((x, i) => `<tr><td class="rk">${i + 1}</td><td class="tn"><span class="gsp"><em><i>${esc(String(x.p).split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase())}</i>${img(x.ph) ? `<img src="${esc(img(x.ph))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</em><b>${esc(x.p)}</b></span></td><td>${esc(tn(x.team))}</td><td>${x.pj}</td><td class="p">${x.g}${x.pen ? ` <span class="mu" style="font-weight:500">(${x.pen}p)</span>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Todavía no hay goleadores registrados en el archivo.</div>'

  const REFON = () => S().designRef === true || process.env.PLANETA_REF === '1'
  async function dayPage(day, isToday, hub = false, allView = false, force = null, sportF = '') {
    warmLogos().catch(() => {})
    let rows = db.prepare('SELECT * FROM match_archive WHERE day = ? AND sport = \'futbol\' ORDER BY kickoff, id').all(day)
    const need = isToday ? rows.filter(r => isLive(r) && r.eid && (r.gh || r.ga) && evOf(r).length < (r.gh || 0) + (r.ga || 0)).slice(0, 12) : []
    if (need.length) { await Promise.race([Promise.all(need.map(r => detail(r).catch(() => null))), new Promise(ok => setTimeout(ok, 4000))]); rows = db.prepare('SELECT * FROM match_archive WHERE day = ? AND sport = \'futbol\' ORDER BY kickoff, id').all(day) }
    // la página principal junta todos los deportes: en vivo, últimos resultados y lo de cada deporte
    const otherRows = hub ? db.prepare("SELECT " + COLS + " FROM match_archive WHERE sport != 'futbol' AND day = ? ORDER BY kickoff, id").all(day) : []
    // partidos que siguen en vivo y empezaron antes de la medianoche (su dia es el de ayer): se siguen mostrando hoy
    let rows2 = rows, other2 = otherRows
    if (isToday) { const prevDay = dayOf(Date.parse(day + 'T12:00:00Z') - 864e5)
      const pl = db.prepare(`SELECT ${COLS} FROM match_archive WHERE day = ? AND status IN (${LIVE.map(() => '?').join(',')}) ORDER BY kickoff, id`).all(prevDay, ...LIVE)
      const dup = new Set([...rows, ...otherRows].map(r => r.id)), nw = pl.filter(r => !dup.has(r.id))
      rows2 = [...nw.filter(r => (r.sport || 'futbol') === 'futbol'), ...rows]; other2 = hub ? [...nw.filter(r => (r.sport || 'futbol') !== 'futbol'), ...otherRows] : otherRows }
    rows = rows2
    const allRows0 = [...rows, ...other2]
    const allRows = sportF ? allRows0.filter(r => (r.sport || 'futbol') === sportF) : allRows0
    const nextDays = hub ? [1, 2].map(i => { const d = dayOf(now() + i * 864e5); return { d, rows: db.prepare(`SELECT ${COLS} FROM match_archive WHERE day = ? AND status NOT IN ('FT','AET','PEN','PST','CANC','ABD','AWD','WO') ORDER BY (CASE WHEN sport = 'futbol' AND slug IN (${ESPN.TOP.map(() => '?').join(',')}) THEN 0 ELSE 1 END), kickoff LIMIT 40`).all(d, ...ESPN.TOP) } }) : []
    const recent = hub ? db.prepare(`SELECT ${COLS} FROM match_archive WHERE status IN (${DONE.map(() => '?').join(',')}) AND kickoff > ? ORDER BY kickoff DESC LIMIT 24`).all(...DONE, now() - 24 * 3600e3) : []
    const nLive = allRows.filter(isLive).length, nFin = allRows.filter(isDone).length, nNx = allRows.length - nLive - nFin
    const gs = groups(rows2), live = allRows.filter(isLive), st = S()
    // lado derecho: clasificación y goleadores de la liga más importante del día
    let feat = null; const fl = gs.find(g => LG[g.slug]); if (fl) { const all = leagueRows(fl.slug); const t = await tablaDe(fl.slug, all, 2500); if (t) feat = { slug: fl.slug, name: fl.league, t: t.groups[0], sc: scorers(all) } }
    const upc = rows.filter(r => !isLive(r) && !isDone(r)).slice(0, 10)
    const others = (() => { const l = gs.filter(g => g.slug && LG[g.slug] && g.slug !== feat?.slug); for (const k of ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'por.1', 'ned.1', 'mex.1', 'arg.1', 'bra.1', 'col.1']) if (k !== feat?.slug && !l.some(g => g.slug === k)) l.push({ slug: k, league: LG[k][0] }); return l.slice(0, 12) })()
    const extra = (await Promise.all(others.map(async g => { const all = leagueRows(g.slug); const t = await tablaDe(g.slug, all, 2500); return t ? { slug: g.slug, name: g.league, t: t.groups[0], calc: t.calc } : null }))).filter(Boolean)
    const allEv = rows.flatMap(evOf), withScore = rows.filter(r => r.gh != null && r.ga != null), goalsDay = withScore.reduce((a, r) => a + r.gh + r.ga, 0)
    const yel = allEv.filter(e => e.type === 'Card' && !/red/i.test(e.d)).length, red = allEv.filter(e => e.type === 'Card' && /red/i.test(e.d)).length, scDay0 = scorers(rows), scDay = scDay0.length >= 8 ? scDay0 : scorers(db.prepare("SELECT * FROM match_archive WHERE sport = 'futbol' AND day >= ? AND day <= ? AND ev != '[]' ORDER BY kickoff DESC LIMIT 300").all(dayOf(Date.parse(day + 'T12:00:00Z') - 6 * 864e5), day))
    const bucket = (id, title, list, newest) => list.length ? `<section class="bk${title === 'Por jugar hoy' ? ' v2nx' : ''}${title === 'En juego ahora' ? ' v2lv' + (list.length <= 3 ? ' sm' : '') : ''}" data-b="${id}"><h2 class="sph" style="--c:${id === 'live' ? '#ff4d6a' : id === 'fin' ? '#8e949c' : '#2fb59a'}">${title} · ${list.length}</h2><div class="lg flat"><div class="gr">${[...list].sort((x, y) => newest ? y.kickoff - x.kickoff : x.kickoff - y.kickoff).map(r => matchRow(r, true)).join('')}</div></div></section>` : ''
    const spKeys = Object.keys(SPN).filter(k => allRows0.some(r => (r.sport || 'futbol') === k))
    const spChips = `<div class="chips" data-spchips${hub ? ' data-go="1"' : ''}><button type="button" class="chip${sportF ? '' : ' on'}" data-sp="all">Todos los deportes <b class="n">${allRows0.length}</b></button>${spKeys.map(k => `<button type="button" class="chip${sportF === k ? ' on' : ''}" data-sp="${k}" style="--c:${SPN[k][1]}">${S().designOld === true ? '' : require('./preview').ic(k, 15)}${esc(SPN[k][0])} <b class="n">${allRows0.filter(r => (r.sport || 'futbol') === k).length}</b></button>`).join('')}</div>`
    const featured = (() => { const top = r => !!LG[r.slug], order = [...allRows.filter(isLive), ...allRows.filter(isDone).sort((x, y) => y.kickoff - x.kickoff), ...allRows.filter(r => !isLive(r) && !isDone(r))]
      const f = order.filter(top); return (f.length >= 4 ? f : [...f, ...order.filter(r => !top(r))]).slice(0, 12) })()
    const featBox = featured.length ? `<section class="livebox mbig"><h2>Destacados del día</h2><div class="lw"><button class="sl l" type="button" data-slide="-1" aria-label="Anteriores">‹</button><div class="lcs">${dupv(featured.map(r => S().designOld === true ? bigCard(r, true) : cardV2(r)).join(''))}</div><button class="sl r" type="button" data-slide="1" aria-label="Siguientes">›</button></div></section>` : ''
    // partido principal de la portada (con su cancha): primero los equipos grandes del panel, luego las ligas principales
    const bigT = new Set((S().sportsTeams || []).map(x => String(x).toLowerCase())), big = r => bigT.has(String(r.home).toLowerCase()) || bigT.has(String(r.away).toLowerCase())
    const lgKeys = Object.keys(LG), fame = r => (big(r) ? 3 : 0) + (LG[r.slug] ? 2 + (1 - lgKeys.indexOf(r.slug) / lgKeys.length) : 0) - (/^TBD$/i.test(r.home) || /^TBD$/i.test(r.away) ? 5 : 0), byFame = (x, y) => fame(y) - fame(x)   // fama: equipos del panel (3) + ligas principales (2); TBD al final
    const soon = r => !isLive(r) && !isDone(r) && !['PST', 'CANC', 'ABD'].includes(r.status) && (r.sport || 'futbol') === 'futbol'
    const fut = allRows.filter(r => (r.sport || 'futbol') === 'futbol'), byKo = (a, b) => a.kickoff - b.kickoff
    const mainM = [...fut].sort(byFame).filter(r => isLive(r) && big(r))[0] || [...fut].sort(byFame).filter(r => isLive(r) && LG[r.slug])[0] || fut.filter(r => soon(r) && big(r)).sort(byKo)[0] || fut.filter(r => soon(r) && LG[r.slug]).sort(byKo)[0] || [...fut].sort(byFame).filter(isLive)[0] || fut.filter(soon).sort(byKo)[0] || null
    const mainDet = mainM ? await Promise.race([detail(mainM).catch(() => null), new Promise(ok => setTimeout(() => ok(null), 1500))]) : null
    const lpHub = mainM ? lpHolder(withVenue(mainM), mainDet) : ''
    // datos del partido principal de cada deporte (para el escenario animado al elegir un deporte)
    const spData = (() => { const o = {}; for (const sp of ['baloncesto', 'hockey', 'nfl', 'tenis', 'beisbol', 'mma']) { const rs = allRows.filter(r => (r.sport || 'futbol') === sp); if (!rs.length) continue; const r = rs.find(isLive) || rs.find(isDone) || rs[0]
      o[sp] = { l: lgName(r), h: tn(r.home), a: tn(r.away), hl: r.hl || '', al: r.al || '', gh: r.gh, ga: r.ga, s: isLive(r) ? 'live' : isDone(r) ? 'done' : 'next', t: stLabel(r), u: matchUrl(r) } }
      const auto = !(mainM && isLive(mainM)) ? ['baloncesto', 'hockey', 'nfl', 'beisbol', 'tenis', 'mma'].find(k => o[k]?.s === 'live') || '' : ''   // sin fútbol en vivo: se muestra un partido en vivo de otro deporte
      return `<div id="sp-data" hidden data-auto="${esc(auto)}" data-j="${esc(JSON.stringify(o))}"></div>` })()
    // «Partido del día»: el más importante (en vivo con más goles; si no, el último terminado o el próximo de una liga principal)
    const motd = (() => { const rest = allRows.filter(r => r !== mainM), top = rest.filter(r => LG[r.slug]), pool = top.length ? top : rest, g = r => (r.gh || 0) + (r.ga || 0)
      return pool.filter(isLive).sort((a, b) => g(b) - g(a))[0] || pool.filter(isDone).sort((a, b) => b.kickoff - a.kickoff)[0] || pool.filter(r => !isLive(r) && !isDone(r)).sort((a, b) => a.kickoff - b.kickoff)[0] || null })()
    const motdBox = motd ? (() => { const r = withVenue(motd), evs = evOf(r), lv = isLive(r), dn = isDone(r)
      const sc = tm => evs.filter(e => sameT(e.team, tm) && e.type === 'Goal' && e.d !== 'Missed Penalty').slice(0, 6).map(e => `<li>⚽ ${esc(e.p || 'Gol')} <b>${esc(String(e.t || ''))}'${e.d === 'Penalty' ? ' (p)' : e.d === 'Own Goal' ? ' (ag)' : ''}</b></li>`).join('')
      return `<section class="motd" style="background-image:linear-gradient(90deg,#05080df0,#05080d99 50%,#05080df0),url('${STADIUM_BG.replace('w=800', 'w=1400')}')"><div class="mo-h">Partido del día · ${esc(lgName(r))}</div><a class="mo-r" href="${esc(matchUrl(r))}"><span class="mo-t">${logoOf(r.hl, r.home)}<b>${esc(tn(r.home))}</b><ul>${sc(r.home)}</ul></span><span class="mo-m">${(lv || dn) && r.gh != null ? `<span class="mo-s">${r.gh} - ${r.ga}</span>` : '<span class="mo-s vs">VS</span>'}<span class="mo-st${lv ? ' lv' : ''}">${lv ? '● EN VIVO · ' + esc(stLabel(r)) : dn ? 'FINAL' : esc(stLabel(r))}</span>${r.venue ? `<small>${esc(r.venue)}</small>` : ''}<span class="mo-go">Ver el partido ›</span>${betSlot(r)}</span><span class="mo-t">${logoOf(r.al, r.away)}<b>${esc(tn(r.away))}</b><ul>${sc(r.away)}</ul></span></a></section>` })() : ''
    // «Ligas de hoy»: casillas grandes por liga (partidos y en vivo), enlazan a su página
    const lgTiles = (() => { const gs2 = groups(allRows).slice(0, 8); if (gs2.length < 2) return ''
      const tile = g => { const sp = g.rows[0].sport || 'futbol', c = (SPN[sp] || SPN.futbol)[1], lv = g.rows.filter(isLive).length, logo = g.slug && LOGOS.get(g.slug) && img(LOGOS.get(g.slug))
        const bg = sp === 'futbol' ? `linear-gradient(180deg,#05080dd9,#05080da6 45%,#05080df0),url('${STADIUM_BG}')` : `linear-gradient(180deg,#0b0f15e6,#0b0f15f5),radial-gradient(circle at 50% 0,${c},transparent 75%)`
        return `<a href="${g.slug ? '/liga/' + esc(g.slug) : '#lista'}" class="lgt-i" style="background-image:${bg}"><span class="lgt-lo">${logo ? `<img src="${esc(logo)}" alt="" loading="lazy">` : `<b>${esc(String(g.league).slice(0, 2).toUpperCase())}</b>`}</span><b class="lgt-n">${esc(g.league)}</b><small>${g.rows.length} partido${g.rows.length === 1 ? '' : 's'}${lv ? ` · <em>● ${lv} en vivo</em>` : ''}</small></a>` }
      const tl = gs2.map(tile).join(''); return st.designOld === true ? `<section class="lgt"><h2>Ligas de hoy</h2><div class="lgt-g">${tl}</div></section>` : `<section class="lgt"><h2>Ligas de hoy</h2><div class="lgt-m"><div class="lgt-g" style="--d:${Math.max(24, gs2.length * 7)}s">${tl}<span class="lgt-dup" aria-hidden="true" style="display:contents">${tl.replace(/<a /g, '<a tabindex="-1" ')}</span></div></div></section>` })()
    const hubMain = allRows.length ? spChips + bucket('live', 'En juego ahora', allRows.filter(isLive)) + featBox + bucket('fin', 'Terminados hoy', allRows.filter(isDone), true) + motdBox + bucket('nx', 'Por jugar hoy', allRows.filter(r => !isLive(r) && !isDone(r))) + lgTiles + nextDays.map((x, i) => x.rows.length ? bucket('nx', i ? 'Pasado mañana · ' + longDay(x.d) : 'Mañana · ' + longDay(x.d), x.rows) + `<a class="more2" href="/partidos/${x.d}">Ver todos los partidos de ${i ? 'pasado mañana' : 'mañana'} ›</a>` : '').join('') : '<div class="lg"><div class="empty">Todavía no hay partidos guardados para este día.</div></div>'
    const xn = extra.length + (gs.length > 1 ? 1 : 0), xspan = i => (xn % 3 === 1 && i === xn - 1) ? 12 : (xn % 3 === 2 && i >= xn - 2) ? 6 : 4

    // portada con el diseno de la referencia (banner con fotos, lista de partidos y columna derecha). Se activa con designRef o PLANETA_REF=1
    const REF = hub && (st.designRef === true || process.env.PLANETA_REF === '1')
    let bodyRef = '', PORT = ''
    if (REF) {
      const bm = force ? force : (mainM && isLive(mainM)) ? mainM : (() => { const ok = r => (r.sport || 'futbol') === 'futbol' && !/^TBD$/i.test(r.home) && !/^TBD$/i.test(r.away); return [...allRows].sort(byFame).find(r => isLive(r) && ok(r)) || mainM || allRows.find(ok) || allRows.find(isLive) || allRows[0] || null })()
      const bdet = bm ? (bm === mainM ? mainDet : await Promise.race([detail(bm).catch(() => null), new Promise(ok => setTimeout(() => ok(null), force ? 4000 : 1500))])) : null
      const bigL = (u, n) => img(u) ? `<img src="${esc(img(u))}" alt="" loading="lazy" data-n="${esc(n || '')}">` : crest(n)
      // foto de un jugador del equipo: primero la alineación de este partido; si no hay, la de sus partidos anteriores guardados
      
      
      
      
      const bgi = /^(https:\/\/|\/uploads\/[a-f0-9]{24}\.(png|jpg|webp)$|\/media\/)[^\s"'<>]*$/.test(st.heroImage || st.stadiumImage || '') ? (st.heroImage || st.stadiumImage) : ''
      const bpos = k => { const pl = (bdet?.lineups?.[k]?.players || []).filter(x => x.st), g = { G: [], D: [], M: [], F: [] }
        pl.forEach(x => { const q = String(x.pos || ''); g[/^G/i.test(q) ? 'G' : /^(DM|CM|AM|LM|RM|M)/i.test(q) ? 'M' : /^(C?[DB]|LB|RB|SW|WB)/i.test(q) ? 'D' : /^(F|ST|CF|LW|RW|LF|RF|S)/i.test(q) ? 'F' : 'M'].push(x) })
        let L = [g.G, g.D, g.M, g.F]; if (pl.length !== 11 || !g.G.length) L = []; return L }
      // ---- campo 3D del banner (datos reales: alineaciones de este partido) ----
      const rfSeed = (s0 => () => (s0 = (s0 * 1664525 + 1013904223) >>> 0) / 4294967296)(7)
      const preInfo = m => {
        const h = db.prepare(`SELECT ${COLS} FROM match_archive WHERE sport = 'futbol' AND id != ? AND ((home = ? AND away = ?) OR (home = ? AND away = ?)) ORDER BY kickoff DESC LIMIT 5`).all(m.id, m.home, m.away, m.away, m.home)
        const cdo = cardOf(m).og
        return `<div class="rf-pre"><div class="rf-pre-h">${esc(lgName(m))} · ${esc(longDay(m.day))} · ${esc(hhmm(m.kickoff))}</div>${m.venue ? `<div class="rf-pre-v">${esc(m.venue)}${m.city ? ', ' + esc(m.city) : ''}</div>` : ''}<div class="rf-pre-g"><div class="rf-pre-im" data-m="${esc(JSON.stringify({ m: cardPayload(m).m, city: m.city || '' }))}" data-og="${esc(cdo)}" data-pre="${esc(JSON.stringify({ h: h.slice(0, 4).map(x => [tn(x.home), x.gh, x.ga, tn(x.away), x.day.slice(2)]), f: [form(m.home, '', m.id), form(m.away, '', m.id)] }))}"><img alt="" hidden></div><div class="rf-pre-c"><div><h5>Cara a cara</h5>${h.length ? h.map(x => `<a href="${esc(matchUrl(x))}"><span>${esc(tn(x.home))} <b>${x.gh ?? '–'} - ${x.ga ?? '–'}</b> ${esc(tn(x.away))}</span><small>${esc(x.day.slice(2))}</small></a>`).join('') : '<p>Sin enfrentamientos guardados.</p>'}</div><div><h5>Últimos partidos</h5>${[m.home, m.away].map(n => { const f = form(n, '', m.id); return `<p><b>${esc(tn(n))}</b></p>` + (f && f.length ? '<div class="rf-fm">' + fmHtml(f) + '</div>' : '<p>Sin partidos guardados.</p>') }).join('')}</div></div></div><div class="rf-pre-n">La alineación y la cancha aparecen cuando ESPN las publica, cerca del inicio.</div></div>`
      }
      const rfPitch = wide => {
        const TY = 100, BY = 284, rnd = rfSeed, P = (u, v) => [280 + (u - .5) * (330 + v * 250), TY + (v < 0 ? v : Math.pow(v, 1.08)) * (BY - TY)], f1 = n => n.toFixed(1)
        const pp = a2 => a2.map(q => P(q[0], q[1]).map(f1).join(',')).join(' '), full = [[0, 0], [1, 0], [1, 1], [0, 1]]
        const ln = 'stroke="#f4fbff" stroke-opacity=".88" stroke-width="1.5" fill="none" stroke-linejoin="round"', poly = a2 => `<polygon points="${pp(a2)}" ${ln}/>`
        let st2 = '', crowd = '', bd = '', goal = '', flags = '', L2 = ''
        for (let i = 0; i < 14; i++) st2 += `<polygon points="${pp([[i / 14, 0], [(i + 1) / 14, 0], [(i + 1) / 14, 1], [i / 14, 1]])}" fill="${i % 2 ? '#2f8a4a' : '#256f3b'}"/>`
        L2 = poly(full) + `<polyline points="${pp([[.5, 0], [.5, 1]])}" ${ln}/>` + poly([[0, .2], [.15, .2], [.15, .8], [0, .8]]) + poly([[1, .2], [.85, .2], [.85, .8], [1, .8]]) + poly([[0, .37], [.055, .37], [.055, .63], [0, .63]]) + poly([[1, .37], [.945, .37], [.945, .63], [1, .63]]) + `<polygon points="${Array.from({ length: 41 }, (_, t) => P(.5 + .075 * Math.cos(t / 40 * 6.283), .5 + .2 * Math.sin(t / 40 * 6.283)).map(f1).join(',')).join(' ')}" ${ln}/>`
        for (const [u, v] of [[.5, .5], [.105, .5], [.895, .5]]) { const [x, y] = P(u, v); L2 += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="2.4" ry="1.2" fill="#f4fbff"/>` }
        for (const [sx, o] of [[0, -1], [1, 1]]) { const a2 = P(sx, .43), b2 = P(sx, .57); goal += `<polygon points="${f1(a2[0])},${f1(a2[1])} ${f1(b2[0])},${f1(b2[1])} ${f1(b2[0] + o * 9)},${f1(b2[1] - 16)} ${f1(a2[0] + o * 9)},${f1(a2[1] - 16)}" fill="#ffffff14" stroke="#fff" stroke-opacity=".8" stroke-width="1.2"/>`
          for (let k = 1; k < 6; k++) { const t = k / 6, x = a2[0] + (b2[0] - a2[0]) * t, y = a2[1] + (b2[1] - a2[1]) * t; goal += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x + o * 9)}" y2="${f1(y - 16)}" stroke="#fff" stroke-opacity=".28" stroke-width=".6"/>` } }
        for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const [x, y] = P(u, v); flags += `<line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x)}" y2="${f1(y - 14)}" stroke="#eee" stroke-width="1.4"/><polygon points="${f1(x)},${f1(y - 14)} ${f1(x + (u ? -7 : 7))},${f1(y - 11)} ${f1(x)},${f1(y - 8)}" fill="#ffcc00"/>` }
        for (const [y0, op, r] of [[40, .9, 2.6], [56, .8, 2.3], [72, .72, 2]]) for (let i = 0; i < 130; i++) crowd += `<circle cx="${Math.floor(rnd() * 960 - 200)}" cy="${f1(y0 + (rnd() - .5) * 10)}" r="${f1(r * (.6 + rnd() * .4))}" fill="${['#c9a64a', '#d8d8d8', '#6f8fb5', '#b84a4a', '#7a5ab5', '#2a3d5c', '#3b4f73'][Math.floor(rnd() * 7)]}" opacity="${f1(op * (.4 + rnd() * .5))}"/>`
        const x0 = P(0, 0)[0], x1 = P(1, 0)[0], bc = ['#6d28d9', '#0891b2', '#6d28d9', '#0e7490', '#6d28d9', '#0891b2']
        for (let i = 0; i < 8; i++) bd += `<polygon points="${f1(x0 + i * (x1 - x0) / 8)},${TY - 10} ${f1(x0 + (i + 1) * (x1 - x0) / 8)},${TY - 10} ${f1(x0 + (i + 1) * (x1 - x0) / 8)},${TY - 1} ${f1(x0 + i * (x1 - x0) / 8)},${TY - 1}" fill="${bc[i % 6]}" stroke="#04101f" stroke-width=".6"/>`
        const lights = [-60, 60, 200, 360, 500, 620].map(x => `<circle cx="${x}" cy="10" r="5" fill="#fff"/><circle cx="${x}" cy="10" r="26" fill="url(#rblt)"/><circle cx="${x}" cy="10" r="48" fill="url(#rblt)" opacity=".4"/>`).join('')
        const beams = [-60, 60, 200, 360, 500, 620].map(x => `<polygon points="${x},10 ${x - 90},${TY + 30} ${x + 90},${TY + 30}" fill="url(#rbbm)"/>`).join('')
        const sk = ['#e3b190', '#c68c63', '#8d5a3b', '#efc6a3'], hr = ['#1b1411', '#3a2618', '#0e0b09', '#6b4a2a']
        const players = (k, home) => bpos(k).map((line, i) => line.map((x, j) => { const u = [.05, .2, .38, .6][i], uu = home ? u : 1 - u, v = .1 + .8 * (j + 1) / (line.length + 1), [cx, cy] = P(uu, v), z = .55 + .5 * v, nm = String(x.num ?? x.n ?? x.jersey ?? x.number ?? '').slice(0, 2), gk = i === 0, n2 = Math.floor(rnd() * 4)
          const ph = img(x.ph) ? `<image href="${esc(img(x.ph))}" x="-14.6" y="-14.6" width="29.2" height="29.2" preserveAspectRatio="xMidYMin slice" clip-path="url(#rbcl)" referrerpolicy="no-referrer"/>` : ''
          return `<g><g transform="translate(${f1(cx)},${f1(cy)}) scale(${z.toFixed(2)})"><ellipse cx="3" cy="19" rx="15" ry="4.2" fill="#000" opacity=".5" filter="url(#rbbl)"/><circle r="16" fill="#0a1220"/><circle r="15" fill="url(#rbbg)"/><g clip-path="url(#rbcl)"><path d="M-14 15 Q0 -4 14 15Z" fill="${gk ? '#d9a406' : home ? 'url(#rbjh)' : 'url(#rbja)'}"/><path d="M-3 2 L0 7 L3 2Z" fill="#fff" opacity=".85"/><ellipse cy="-4" rx="5.4" ry="6" fill="${sk[n2]}"/><path d="M-5.6 -5 Q0 -13 5.6 -5 Q3 -8 0 -8 Q-3 -8 -5.6 -5Z" fill="${hr[n2]}"/><ellipse cx="-1.8" cy="-6" rx="1.8" ry="2.6" fill="#fff" opacity=".18"/></g>${ph}<circle r="14.6" fill="url(#rbgl)"/><circle r="15.4" fill="none" stroke="${gk ? '#e9c46a' : '#ffffffcc'}" stroke-width="1.3"/><g transform="translate(10,11)"><circle r="6.2" fill="#0a1830" stroke="#fff" stroke-width=".8"/><text y="3" font-size="7.6" font-weight="800" fill="#fff" text-anchor="middle">${esc(nm)}</text></g></g></g>` }).join('')).join('')
        const ball = `<g transform="translate(${P(.5, .52).map(Math.round)})"><ellipse cx="2" cy="6" rx="6" ry="1.8" fill="#000" opacity=".55" filter="url(#rbbl)"/><circle r="5.6" fill="url(#rbb2)"/><polygon points="0,-2.8 2.7,-.9 1.7,2.4 -1.7,2.4 -2.7,-.9" fill="#1a1a1a" opacity=".85"/><circle r="5.6" fill="url(#rbg3)"/></g>`
        return `<svg class="rf-pt3" viewBox="${wide ? '-130 38 820 252' : '0 0 560 290'}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="rbsk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#02050b"/><stop offset=".6" stop-color="#0a1830"/><stop offset="1" stop-color="#14304f"/></linearGradient><linearGradient id="rbbm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfeeff" stop-opacity=".28"/><stop offset="1" stop-color="#dfeeff" stop-opacity="0"/></linearGradient><radialGradient id="rblt"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="rbbg" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#5f86b8"/><stop offset="1" stop-color="#14263f"/></radialGradient><radialGradient id="rbgl" cx=".35" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient><linearGradient id="rbjh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2563eb"/><stop offset=".5" stop-color="#1e3a8a"/><stop offset="1" stop-color="#2563eb"/></linearGradient><linearGradient id="rbja" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ef4444"/><stop offset="1" stop-color="#9f1239"/></linearGradient><radialGradient id="rbb2" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#a9b3c2"/></radialGradient><radialGradient id="rbg3" cx=".3" cy=".25" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="rblit" cx=".5" cy=".55" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient><linearGradient id="rbfog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1830" stop-opacity=".75"/><stop offset=".35" stop-color="#0a1830" stop-opacity="0"/></linearGradient><filter id="rbnz" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85 .35" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0"/></filter><filter id="rbbl"><feGaussianBlur stdDeviation="1.6"/></filter><filter id="rbbk"><feGaussianBlur stdDeviation=".9"/></filter><clipPath id="rbcl"><circle r="14.6"/></clipPath><clipPath id="rbpc"><polygon points="${pp(full)}"/></clipPath></defs><rect x="-200" width="960" height="290" fill="url(#rbsk)"/>${beams}<g filter="url(#rbbk)"><polygon points="-200,28 760,28 760,${TY - 3} -200,${TY - 3}" fill="#0b1a30"/>${crowd}</g>${lights}${bd}<polygon points="${pp([[-.03, -.02], [1.03, -.02], [1.03, 1.03], [-.03, 1.03]])}" fill="#0a2616"/>${st2}<g clip-path="url(#rbpc)"><rect x="-200" width="960" height="290" filter="url(#rbnz)"/><rect x="-200" width="960" height="290" fill="url(#rblit)"/><rect x="-200" y="${TY}" width="960" height="70" fill="url(#rbfog)"/></g>${L2}${goal}${flags}${players('home', true)}${players('away', false)}${ball}</svg>` }
      // lista de titulares (con posición) + resumen de suplentes
      const rfLst = k => { const d = bdet?.lineups?.[k], tm = k === 'home' ? bm?.home : bm?.away, all = d?.players || [], fb = all.length > 0 && !all.some(p => p.st)   // hockey, béisbol…: ESPN no marca titulares, se muestra la plantilla que jugó
        const ps = fb ? all.slice(0, 14) : all.filter(p => p.st).sort((x, y) => (x.fp || 99) - (y.fp || 99)).slice(0, 11), sb = fb ? all.slice(14) : all.filter(p => !p.st)
        const pos = q => { q = String(q || ''); if (fb) return q.slice(0, 3).toUpperCase(); return /^G/i.test(q) ? 'POR' : /^(DM|CM|AM|LM|RM|M)/i.test(q) ? 'MED' : /^(C?[DB]|LB|RB|SW|WB)/i.test(q) ? 'DEF' : /^(F|ST|CF|LW|RW|LF|RF|S)/i.test(q) ? 'DEL' : '' }
        return `<div class="rf-ll"><h4>${esc(tn(tm))}${d?.formation ? `<small>${esc(d.formation)}</small>` : ''}</h4>${ps.length ? `<ul>${ps.map(p => `<li><b class="${k === 'home' ? 'h' : 'a'}">${esc(p.n ?? '')}</b><span class="pbc" style="--s:22px"><i>${esc(String(p.name).split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase())}</i>${img(p.ph) ? `<img src="${esc(img(p.ph))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span><span class="pn">${esc(p.name)}</span><em>${pos(p.pos)}</em></li>`).join('')}</ul>` : '<p class="rf-na">Alineación aún no publicada.</p>'}${sb.length ? `<p class="rf-sb2">Suplentes · ${esc(sb.slice(0, 4).map(p => String(p.name).split(' ').slice(-1)[0]).join(', '))}${sb.length > 4 ? ' +' + (sb.length - 4) : ''}</p>` : ''}</div>` }
      // línea de tiempo con los eventos reales (goles, tarjetas, cambios)
      const rfTL = () => { const evs = evOf(bm || {}).filter(e => (e.type === 'Goal' && e.d !== 'Missed Penalty') || e.type === 'Card'), subs = (bdet?.subs || []).map(x => ({ t: x.t, type: 'Sub', p: x.inn, team: x.team })), all = [...evs, ...subs].filter(e => e.t != null)
        const tot = Math.max(90, ...all.map(e => +e.t || 0)), lbl = String(stLabel(bm) || ''), mnt = isDone(bm) ? tot : isLive(bm) ? (parseInt((lbl.match(/\d+/) || [0])[0], 10) || 0) : 0, pc = t => Math.min(99, Math.max(1, t / tot * 100)).toFixed(1)
        return `<div class="rf-tl"><i class="pg" style="width:${pc(mnt)}%"></i>${[15, 30, 45, 60, 75].filter(m => m < tot).map(m => `<u style="left:${pc(m)}%">${m}'</u>`).join('')}${all.map(e => `<span style="left:${pc(+e.t || 0)}%" title="${esc(e.t)}' ${esc(String(e.p || '').trim())} · ${esc(tn(e.team))}">${e.type === 'Goal' ? '⚽' : e.type === 'Sub' ? '🔁' : /red/i.test(e.d) ? '🟥' : '🟨'}</span>`).join('')}</div>` }
      // cajas de estadísticas del partido (solo las que ESPN publica)
      const rfSt = () => { const g = k => (bdet?.stats || []).find(x => x.k === k), num = v => parseFloat(String(v ?? '').replace('%', '')), defs = [['possessionPct', 'Posesión', '%'], ['totalShots', 'Tiros', ''], ['shotsOnTarget', 'A puerta', ''], ['totalPasses', 'Pases', '']]
        const c = defs.map(([k, l, s]) => { const x = g(k); if (!x || x.h === '' || x.a === '') return ''; const a2 = num(x.h) || 0, b2 = num(x.a) || 0, w = a2 + b2 ? Math.round(a2 / (a2 + b2) * 100) : 50, sh = v => String(v).replace(/\.0+$/, '').replace(/%$/, '') + s; return `<div><b>${esc(sh(x.h))}</b><span>${l}</span><b>${esc(sh(x.a))}</b><u><s style="width:${w}%"></s></u></div>` }).join('')
        return c ? `<div class="rf-st3">${c}</div>` : '' }
      const mu = bm ? matchUrl(bm) : ''
      const banner = bm ? `<div class="rf-bn2 rf-b3" id="rf-ban" data-bm="${bm.id}" data-lv="${isLive(bm) ? 1 : 0}"${bgi ? ` style="background-image:linear-gradient(180deg,#071a35cc,#071a3599),url('${esc(bgi)}')"` : ''}>
<div class="rf-hd"><a class="rf-tm2 l" href="${esc(mu)}">${bigL(bm.hl, bm.home)}<span><b>${esc(tn(bm.home))}</b><small>${esc(lgName(bm))}</small></span></a>
<div class="rf-c2"><small>${isLive(bm) ? 'PARTIDO EN VIVO' : 'PARTIDO PRINCIPAL'} · ${esc(lgName(bm))} <a href="${esc(mu)}">Ver el partido ›</a></small><span class="rf-sc2">${bm.gh == null ? 'VS' : esc(bm.gh) + ' - ' + esc(bm.ga)}</span><span class="rf-bd${isLive(bm) ? '' : ' n'}">${isLive(bm) ? 'EN VIVO' + (/\d/.test(stLabel(bm)) ? ' · ' + esc(stLabel(bm)) : '') : isDone(bm) ? 'FINAL' : 'EMPIEZA ' + esc(hhmm(bm.kickoff))}</span></div>
<a class="rf-tm2 r" href="${esc(mu)}"><span><b>${esc(tn(bm.away))}</b><small>${esc(lgName(bm))}</small></span>${bigL(bm.al, bm.away)}</a></div>
<div class="rf-tb2"><a class="on" href="${esc(mu)}">Resumen</a><a href="${esc(mu)}">Estadísticas</a><a href="${esc(mu)}">Alineaciones</a><a href="${esc(mu)}">Eventos</a>${bm.slug ? `<a href="/liga/${esc(bm.slug)}">Clasificación</a>` : ''}</div>
${rfTL()}<div class="rf-mm${(bdet?.lineups?.home?.players?.length || bdet?.lineups?.away?.players?.length) ? '' : ' nl'}">${rfLst('home')}<div class="rf-pc">${(() => { const ev = evOf(bm).filter(e => (e.type === 'Goal' && e.d !== 'Missed Penalty') || e.type === 'Card').sort((x, y) => (+y.t || 0) - (+x.t || 0)).slice(0, 4); const ch = ev.map(e => `<span class="e ${e.type === 'Goal' ? 'g' : /red/i.test(e.d) ? 'r' : 'y'}"><i></i>${esc(String(e.t || ''))}' ${esc(String(e.p || '').split(' ').slice(-1)[0] || (e.type === 'Goal' ? 'Gol' : 'Tarjeta'))}</span>`).join(''); return bm.venue ? `<div class="rf-top"><span class="v">${esc(bm.venue)}</span></div>` : '' })()}${(bm.sport || 'futbol') !== 'futbol' && isLive(bm) ? `<div class="rf-sb" data-sb="${esc(JSON.stringify({ sp: bm.sport, h: tn(bm.home), a: tn(bm.away), hl: img(bm.hl), al: img(bm.al), gh: bm.gh, ga: bm.ga, info: infoEs(bm.sport, bm.info) || '', st: bm.status, venue: bm.venue || '', lg: lgName(bm), pl: ['home', 'away'].map(k => typeof bdet === 'undefined' ? [] : [...(bdet?.lineups?.[k]?.players || [])].sort((x, y) => (y.st ? 1 : 0) - (x.st ? 1 : 0)).slice(0, 14).map(q => ({ n: String(q.n ?? '').slice(0, 3), nm: String(q.name || '').slice(0, 30), p: String(q.pos || '').slice(0, 3), ph: img(q.ph) || '' }))) }))}"></div>` : (bm.sport || 'futbol') !== 'futbol' ? `<div class="rf-pre"><div class="rf-pre-g"><div class="rf-pre-im" data-m="${esc(JSON.stringify({ m: cardPayload(bm).m, city: bm.city || '' }))}" data-og="${esc(cardOf(bm).og)}" data-pre="${esc(JSON.stringify({ nf: 1, sk: bm.sport || '', sp: (SPN[bm.sport] || [''])[0] }))}"><img alt="" hidden></div></div><div class="rf-nop">${esc((SPN[bm.sport] || [''])[0])}<small>${esc(lgName(bm))} · ${isLive(bm) ? esc(stLabel(bm)) : isDone(bm) ? 'Final' : 'Empieza ' + esc(hhmm(bm.kickoff))}</small></div></div>` : isLive(bm) || bm.status === 'HT' ? lpHolder(bm, bdet) : !(bdet?.lineups?.home?.players?.length || bdet?.lineups?.away?.players?.length) ? preInfo(bm) : lpHolder(bm, bdet)}</div>${rfLst('away')}</div>${rfSt()}</div>` : ''
      const top = r => !!LG[r.slug] || (r.sport && r.sport !== 'futbol')
      const sorted = [...allRows].sort((x, y) => (isLive(y) ? 1 : 0) - (isLive(x) ? 1 : 0) || x.kickoff - y.kickoff)
      let nd = 0
      const rowH = r => { const lv = isLive(r), dn = isDone(r), d = lv || (!dn && nd < 30 && top(r) && ++nd) || (dn && top(r)) ? 1 : 0
        return `<a class="rf-row" href="${esc(matchUrl(r))}" data-st="${lv ? 'live' : dn ? 'fin' : 'nx'}" data-sp="${esc(r.sport || 'futbol')}" data-d="${d}"><div class="rf-t"><b>${esc(hhmm(r.kickoff))}</b>${lv ? `<span class="rf-lv">VIVO</span>${esc(stLabel(r))}` : dn ? 'Final' : ''}</div><div class="rf-hm"><span>${esc(tn(r.home))}</span>${bigL(r.hl, r.home)}</div><div class="rf-s">${r.gh == null ? '–' : esc(r.gh) + ' - ' + esc(r.ga)}</div><div class="rf-aw">${bigL(r.al, r.away)}<span>${esc(tn(r.away))}</span></div><div class="rf-lg">${esc(lgName(r))}</div>${S().betsOn && !dn && r.id < 0 ? `<div class="rf-od" data-od="${-r.id}"></div>` : ''}</a>` }
      const list = sorted.map(rowH).join('')
      const nDest = (list.match(/data-d="1"/g) || []).length
      
      const tabs = [feat && { n: feat.name, h: stTable(feat.slug, feat.t, { mini: true }).replace(/^<div class="lg lgx">/, '<div class="lgx">'), s: feat.slug }, ...extra.map(x => ({ n: x.name, h: stTable(x.slug, x.t, { mini: true }).replace(/^<div class="lg lgx">/, '<div class="lgx">'), s: x.slug }))].filter(Boolean).slice(0, 6)
      const gd = (() => { try { const ds = Array.from({ length: 7 }, (_, i) => dayOf(Date.parse(day + 'T12:00:00Z') - (6 - i) * 864e5)), m = new Map(db.prepare("SELECT day, SUM(gh + ga) g, COUNT(*) n FROM match_archive WHERE day >= ? AND day <= ? AND sport = 'futbol' AND gh IS NOT NULL AND status IN ('FT','AET','PEN','2H','1H','HT','ET','P','LIVE') GROUP BY day").all(ds[0], ds[6]).map(r => [r.day, r])); return ds.map(d => ({ d, g: m.get(d)?.g || 0, n: m.get(d)?.n || 0 })) } catch { return [] } })()
      const gTot = gd.reduce((s, x) => s + x.g, 0), gMax = Math.max(1, ...gd.map(x => x.g))
      const gpts = gd.map((x, i) => [14 + i * 52, 70 - (x.g / gMax) * 56])
      const gLine = gpts.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ')
      const chartBox = gTot ? `<div class="rf-card"><h3>Goles por día<a href="#rf-list">Últimos 7 días</a></h3><div class="rf-big">${gd[6].g}<small>goles hoy · media ${gd[6].n ? (gd[6].g / gd[6].n).toFixed(2) : '0.00'}</small></div><svg class="rf-ch" viewBox="0 0 330 100" aria-hidden="true"><defs><linearGradient id="rfa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".38"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient><linearGradient id="rfg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#06b6d4"/><stop offset=".35" stop-color="#22c55e"/><stop offset=".7" stop-color="#f59e0b"/><stop offset="1" stop-color="#ef4444"/></linearGradient></defs><path d="M8 14H322M8 42H322M8 70H322" stroke="#ffffff" stroke-opacity=".12" stroke-width="1"/><path d="${gLine} L${gpts[6][0]} 78 L${gpts[0][0]} 78Z" fill="url(#rfa)"/><path d="${gLine}" fill="none" stroke="url(#rfg)" stroke-width="3" stroke-linejoin="round"/>${gpts.map(([x, y], i) => `<circle cx="${x}" cy="${y.toFixed(1)}" r="${i === 6 ? 4.5 : 3}" fill="${i === 6 ? '#fff' : ['#06b6d4', '#14c9a0', '#22c55e', '#a3d62e', '#f59e0b', '#f97316', '#ef4444'][i]}"/><text x="${x}" y="95" fill="#8ea3c2" font-size="9" font-weight="700" text-anchor="middle">${esc(gd[i].d.slice(8))}</text>`).join('')}</svg></div>` : ''
      RFSIDE = !allView ? '' : `<div class="v2h g">${require('./preview').ic('vivo', 16)} En vivo y próximos</div><div class="v2lvl">${sorted.filter(r => !isDone(r)).slice(0, allView ? 30 : 5).map(r => `<a href="${esc(matchUrl(r))}"><span class="t"><i class="${isLive(r) ? 'lv' : ''}"></i>${esc(tn(r.home))} <b>${r.gh == null ? 'vs' : esc(r.gh) + '-' + esc(r.ga)}</b> ${esc(tn(r.away))}</span><small>${isLive(r) ? esc(stLabel(r)) : esc(hhmm(r.kickoff))}</small></a>`).join('')}</div>`
      const spOn = Object.keys(SPN).filter(k => allRows0.some(r => (r.sport || 'futbol') === k))
      const SPC = { futbol: '#22c55e', baloncesto: '#fb923c', beisbol: '#f87171', hockey: '#7dd3fc', nfl: '#f97316', tenis: '#a3e635', mma: '#e879f9' }
      const wcard = r => `<a class="rf-wc" href="${esc(matchUrl(r))}"><small>${esc(lgName(r))}</small><span class="r3"><span>${bigL(r.hl, r.home)}${esc(tn(r.home))}</span><b>${r.gh == null ? 'vs' : esc(r.gh) + ' - ' + esc(r.ga)}<em>${isLive(r) ? esc(stLabel(r)) : esc(hhmm(r.kickoff))}</em></b><span>${bigL(r.al, r.away)}${esc(tn(r.away))}</span></span>${isLive(r) ? '<i class="lv">● EN VIVO</i>' : '<i>' + (isDone(r) ? 'Final' : 'Próximo') + '</i>'}</a>`
      const strip = [...live, ...sorted.filter(r => !isLive(r) && !isDone(r))].slice(0, Math.max(5, live.length))
      const resR = sorted.filter(r => isLive(r) || isDone(r)).slice(0, 5), nxR = sorted.filter(r => !isLive(r) && !isDone(r) && top(r)).slice(0, 5)
      const rrow = r => `<a class="rf-rr" href="${esc(matchUrl(r))}"><span>${esc(tn(r.home))}</span>${bigL(r.hl, r.home)}<b>${r.gh == null ? '–' : esc(r.gh) + ' - ' + esc(r.ga)}</b>${bigL(r.al, r.away)}<span>${esc(tn(r.away))}</span><em>${isLive(r) ? esc(stLabel(r)) : ''}</em></a>`
      const nrow = r => `<a class="rf-nr" href="${esc(matchUrl(r))}">${bigL(r.hl, r.home)}<span>${esc(tn(r.home))} vs ${esc(tn(r.away))}</span><small>${esc(hhmm(r.kickoff))}</small></a>`
      const kpi = (a2, b2) => `<div class="rf-kp"><span>${a2}</span><b>${b2}</b></div>`
      const box3 = `<div class="rf-r3" id="rf-box"><div class="rf-bx"><h3>Resultados de hoy<a href="/partidos/todos">Ver todos ›</a></h3>${resR.length ? resR.map(rrow).join('') : '<div class="rf-empty2">Aún no hay resultados hoy.</div>'}<a class="rf-more" href="/partidos/todos">Ver todos los resultados ›</a></div>
<div class="rf-bx"><h3>Próximos partidos<a href="/partidos/todos">Ver todos ›</a></h3>${nxR.length ? nxR.map(nrow).join('') : '<div class="rf-empty2">No hay más partidos por jugar.</div>'}</div>
<div class="rf-bx"><h3>Estadísticas rápidas</h3>${kpi('Partidos hoy', rows.length)}${kpi('Goles hoy', goalsDay)}${kpi('Promedio de goles', withScore.length ? (goalsDay / withScore.length).toFixed(2) : '–')}${kpi('Tarjetas', yel + red)}${kpi('En vivo ahora', rows.filter(isLive).length)}${kpi('Finalizados', rows.filter(isDone).length)}</div></div>`
      const spBox = `<div class="rf-card rf-wt"><h3>Partidos por deporte<a href="#rf-list">${allRows.length} hoy</a></h3>${spOn.map(k => { const n = allRows.filter(r => (r.sport || 'futbol') === k).length; return `<div class="rf-sb"><span class="spi" style="--c:${SPN[k][1]}">${require('./preview').ic(k === 'nfl' ? 'futbol' : k, 14)}${esc(SPN[k][0])}</span><i style="--w:${Math.max(6, Math.round(n / allRows.length * 100))}%;--c:${SPC[k] || '#22d3ee'}"></i><b>${n}</b></div>` }).join('')}</div>`
      const dest = [...sorted.filter(isLive).sort(byFame), ...sorted.filter(r => !isDone(r) && !isLive(r) && top(r)).sort(byFame)].slice(0, 3)
      bodyRef = `<div class="rf-main"><div class="rf-h"><div class="bar2" style="margin:0">${dayNav(day, '/partidos', '/partidos')}</div><div class="rf-tabs" id="rf-tabs"><button type="button" class="on" data-rftab="dest">Destacados<b>${nDest}</b></button><button type="button" data-rftab="live">En vivo<b>${nLive}</b></button><button type="button" data-rftab="fin">Finalizados<b>${nFin}</b></button><button type="button" data-rftab="nx">Programados<b>${nNx}</b></button></div></div>
<div class="rf-chips" id="rf-chips"><button type="button" class="${sportF ? '' : 'on'}" data-rfsp="all" style="--c:#22d3ee">Todos ${allRows0.length}</button>${spOn.map(k => `<button type="button" class="${sportF === k ? 'on' : ''}" data-rfsp="${k}" style="--c:${SPC[k] || '#22d3ee'}">${esc(SPN[k][0])} ${allRows0.filter(r => (r.sport || 'futbol') === k).length}</button>`).join('')}</div>
${strip.length ? `<div class="rf-wl" id="rf-live"><span class="rf-tg">${live.length ? '● EN VIVO' : 'PRÓXIMOS'}</span>${strip.map(wcard).join('')}</div>` : '<div id="rf-live"></div>'}
${banner}${box3}
</div>
<aside class="rf-side">${dest.length ? `<div class="rf-card"><h3>Partidos destacados</h3>${dest.map(r => `<div class="rf-ds"><span class="cr">${bigL(r.hl, r.home)}</span><span class="tx"><b>${esc(tn(r.home))} vs ${esc(tn(r.away))}</b><small>${isLive(r) ? 'En vivo · ' + esc(stLabel(r)) : 'Hoy · ' + esc(hhmm(r.kickoff))}</small></span><a href="${esc(matchUrl(r))}">Ver partido →</a></div>`).join('')}</div>` : ''}
${tabs.length ? `<div class="rf-card rf-wt"><h3>Clasificaciones<a href="/liga/${esc(tabs[0].s)}">Tabla completa</a></h3><div class="rf-pills" id="rf-pills">${tabs.map((x, i) => `<button type="button" class="${i ? '' : 'on'}" data-rfp="${i}">${esc(x.n)}</button>`).join('')}</div>${tabs.map((x, i) => `<div class="rf-pan${i ? '' : ' on'}" data-rfpan="${i}">${x.h}</div>`).join('')}</div>` : ''}
${scDay.length ? `<div class="rf-card rf-fill"><h3>${scDay0.length >= 8 ? 'Goleadores de hoy' : 'Goleadores · últimos 7 días'}</h3>${scDay.slice(0, 6).map(x => `<div class="rf-gp"><span class="rf-av"><i>${esc(String(x.p).split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase())}</i>${img(x.ph) ? `<img src="${esc(img(x.ph))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span><span class="rf-gn">${esc(x.p)}<small>${esc(tn(x.team))}</small></span><b>${x.g}</b></div>`).join('')}</div>` : ''}
${!allView ? (chartBox || '') + spBox : ''}
</aside>
<div class="rf-full"${allView ? '' : ' style="display:none"'}><div id="rf-list">${list || '<div class="rf-empty">Todavía no hay partidos para este día.</div>'}<div class="rf-empty" id="rf-none" style="display:none">No hay partidos en esta sección.</div></div>
${allView && tabs.length > 1 ? `<div class="rf-r3 rf-r3b">${tabs.slice(1, 4).map(x => `<div class="rf-bx rf-st"><h3>Clasificación · ${esc(x.n)}<a href="/liga/${esc(x.s)}">Tabla completa ›</a></h3>${x.h}</div>`).join('')}</div>` : ''}
<div class="rf-bot"${allView ? '' : ' style="display:none"'}>${gs.length ? `<div class="rf-lgs rf-pn"><h3>Ligas con partidos hoy<a href="/ligas">Todas las ligas ›</a></h3><div class="rf-lgg">${gs.slice(0, 18).map((g, i) => `<a href="${g.slug ? '/liga/' + esc(g.slug) : '#rf-list'}" style="--c:${['#22d3ee', '#a855f7', '#22c55e', '#f59e0b', '#f43f5e', '#3b82f6', '#e879f9'][i % 7]};--w:${Math.max(8, Math.round(g.rows.length / Math.max(1, gs[0].rows.length) * 100))}%"><b>${esc(g.league)}</b><span>${g.rows.length} partido${g.rows.length === 1 ? '' : 's'}</span><i></i></a>`).join('')}</div></div>` : ''}${chartBox ? chartBox.replace('<div class="rf-card">','<div class="rf-card rf-pn">') : ''}<div class="rf-card rf-pn"><h3>Partidos por deporte<a href="#rf-list">${allRows.length} hoy</a></h3>${spOn.map(k => { const n = allRows.filter(r => (r.sport || 'futbol') === k).length; return `<div class="rf-sb"><span class="spi" style="--c:${SPN[k][1]}">${require('./preview').ic(k === 'nfl' ? 'futbol' : k, 14)}${esc(SPN[k][0])}</span><i style="--w:${Math.max(6, Math.round(n / allRows.length * 100))}%;--c:${SPC[k] || '#22d3ee'}"></i><b>${n}</b></div>` }).join('')}</div></div></div>
<script>(function(){var ONE=${allView ? 0 : 1},tab='dest',sp='all',D=document;try{tab=sessionStorage.getItem('rftab')||'dest'}catch(e){}
function fl(){var L=D.getElementById('rf-list');if(!L)return;var r=[].filter.call(L.querySelectorAll('.rf-row'),function(x){return x.style.display!=='none'});r.forEach(function(x){x.style.gridColumn=''});var c=getComputedStyle(L).gridTemplateColumns.split(' ').length,pl=c/2;if(c<2||!r.length)return;var m=r.length%pl;if(m){var sp=c/m;for(var i=r.length-m;i<r.length;i++)r[i].style.gridColumn='span '+sp}}window.addEventListener('resize',fl);
function ap(){var n=0;D.querySelectorAll('.rf-row').forEach(function(r){var s=r.dataset.st,ok=(sp==='all'||r.dataset.sp===sp)&&(tab==='dest'?r.dataset.d==='1':tab==='live'?s==='live':tab==='fin'?s==='fin':s==='nx');r.style.display=ok?'':'none';if(ok)n++});var e=D.getElementById('rf-none');if(e)e.style.display=n?'none':'';fl();D.querySelectorAll('[data-rftab]').forEach(function(b){b.classList.toggle('on',b.dataset.rftab===tab)});D.querySelectorAll('[data-rfsp]').forEach(function(b){b.classList.toggle('on',b.dataset.rfsp===sp)})}
D.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-rftab],[data-rfsp],[data-rfp]');if(!b)return;ev.preventDefault();if(b.dataset.rftab){tab=b.dataset.rftab;try{sessionStorage.setItem('rftab',tab)}catch(e){}}else if(b.dataset.rfsp){location.href=b.dataset.rfsp==='all'?'/partidos':'/partidos/'+b.dataset.rfsp;return}else{D.querySelectorAll('[data-rfp]').forEach(function(x){x.classList.toggle('on',x===b)});D.querySelectorAll('[data-rfpan]').forEach(function(x){x.classList.toggle('on',x.dataset.rfpan===b.dataset.rfp)});return}if(ONE){location.href='/partidos/todos';return}ap()});
ap();
D.querySelectorAll('.rf-kp b,.rf-big').forEach(function(e){var t=e.firstChild&&e.firstChild.nodeType===3?e.firstChild:null;if(!t)return;var v=parseFloat(t.nodeValue);if(isNaN(v))return;var d=(t.nodeValue.split('.')[1]||'').length,t0=Date.now();(function f(){var k=Math.min(1,(Date.now()-t0)/900);t.nodeValue=(v*(1-Math.pow(1-k,3))).toFixed(d);if(k<1)requestAnimationFrame(f)})()});
function rl(){if(D.hidden||!D.querySelector('.rf-lv'))return;fetch(location.pathname,{cache:'no-store'}).then(function(r){return r.text()}).then(function(h){var d=new DOMParser().parseFromString(h,'text/html');['rf-ban','rf-list','rf-live','rf-box'].forEach(function(id){var a=D.getElementById(id),b=d.getElementById(id);if(a&&b)(window.__patch||function(x,y){x.innerHTML=y.innerHTML})(a,b)});ap();if(window.__fb)window.__fb()}).catch(function(){})}window.__rfl=rl;setInterval(function(){setTimeout(rl,Math.random()*15000)},120000)})()</script>`
      // ===== PORTADA con el diseño aprobado (maqueta final): página propia con datos reales =====
      if (hub) {
        const icp = require('./preview').ic, stg = S(), lgu = x => /^(https:\/\/|\/)[^\s"'<>]{1,300}$/.test(x || '') ? x : '', lgoI = lgu(stg.logoDark || stg.logoLight), brand = lgoI ? `<img class="lgi" src="${esc(lgoI)}" alt="">` : null, nm = esc(stg.name || 'PLANETA'), dstr = x => dayOf(Date.parse(day + 'T12:00:00Z') + x * 864e5), dlink = x => dstr(x) === dayOf(now()) ? '/partidos' : '/partidos/' + dstr(x)
        const wk = x => { const d = new Date(Date.parse(day + 'T12:00:00Z') + x * 864e5); return d.toLocaleDateString('es', { weekday: 'short', timeZone: 'UTC' }).replace('.', '') + ' ' + d.getUTCDate() }
        const dlab = x => x === -1 ? 'Ayer' : x === 0 ? 'Hoy' : x === 1 ? 'Mañana' : wk(x)
        const lk = (u, t) => `onclick="try{sessionStorage.setItem('${u}','${t}')}catch(e){}"`
        const cr = (u, n, s) => `<span class="pbc" style="--s:${s}px">${bigL(u, n)}</span>`
        
        const sc = r => r.gh == null ? 'vs' : esc(r.gh) + ' - ' + esc(r.ga)
        const liveNow = sorted.filter(isLive).sort(byFame), pool = (() => { const src = liveNow.length ? liveNow : sorted.filter(r => !isDone(r)).sort(byFame), by = {}; src.forEach(r => (by[r.sport || 'futbol'] ??= []).push(r)); const ks = Object.keys(by), o = []; for (let i = 0; o.length < Math.min(src.length, 20) && i < 20; i++) ks.forEach(k => { if (by[k][i]) o.push(by[k][i]) }); return o })()
        const lcard = r => `<a class="lc" href="${esc(matchUrl(r))}"><small>${esc(lgName(r))}</small><div class="lr">${cr(r.hl, r.home, 30)}<b>${sc(r)}</b>${cr(r.al, r.away, 30)}</div><div class="n2">${esc(tn(r.home))} · ${esc(tn(r.away))}</div><span class="${isLive(r) ? 'lv' : ''}">${isLive(r) ? esc(stLabel(r)) + ' EN VIVO' : esc(hhmm(r.kickoff))}</span></a>`
        const trk = pool.length ? pool.map(lcard).join('') : '', moving = pool.length > 3
        const SPG = ['linear-gradient(90deg,#22c55e,#a3e635)', 'linear-gradient(90deg,#f59e0b,#ef4444)', 'linear-gradient(90deg,#06b6d4,#3b82f6)', 'linear-gradient(90deg,#a855f7,#ec4899)', 'linear-gradient(90deg,#f97316,#facc15)', 'linear-gradient(90deg,#14b8a6,#22d3ee)', 'linear-gradient(90deg,#ef4444,#f472b6)']
        const spRows = [...spOn].sort((a2, b2) => allRows.filter(r => (r.sport || 'futbol') === b2).length - allRows.filter(r => (r.sport || 'futbol') === a2).length).slice(0, 4).map((k, i) => { const n = allRows.filter(r => (r.sport || 'futbol') === k).length; return `<div class="sb"><span class="spi" style="--c:${SPN[k][1]}">${require('./preview').ic(k === 'nfl' ? 'futbol' : k, 14)}${esc(SPN[k][0])}</span><i style="background:#dde4ef"><u style="width:${Math.max(6, Math.round(n / allRows.length * 100))}%;background:${SPG[i % SPG.length]}"></u></i><b>${n}</b></div>` }).join('')
        const stTabs = [feat && { n: feat.name, s: feat.slug, g: feat.t }, ...extra.map(x => ({ n: x.name, s: x.slug, g: x.t }))].filter(Boolean).slice(0, 14)
        const stPan = (x, i) => `<div class="stw" data-pbp="${i}"${i ? ' style="display:none"' : ''}><table><thead><tr><th>#</th><th style="text-align:left">Equipo</th><th>PJ</th><th>DG</th><th>Pts</th></tr></thead><tbody>${[...x.g.rows].sort((a, b) => (+a.rank || 99) - (+b.rank || 99) || (+b.pts || 0) - (+a.pts || 0)).map((t, j) => `<tr><td>${esc(t.rank ?? j + 1)}</td><td style="text-align:left"><span class="tnn">${img(t.logo) ? `<img src="${esc(img(t.logo))}" alt="" loading="lazy" data-n="${esc(t.team || '')}">` : ''}${esc(tn(t.team))}</span></td><td>${num(t.pj)}</td><td>${sgn(t.dg)}</td><td>${num(t.pts)}</td></tr>`).join('')}</tbody></table></div>`
        const gchart = (chartBox.match(/<svg class="rf-ch"[\s\S]*?<\/svg>/) || [''])[0].replace('class="rf-ch"', 'class="pbch"')
        const rwR = r => `<a class="rw" href="${esc(matchUrl(r))}"><b>${esc(tn(r.home))}</b>${cr(r.hl, r.home, 22)}<span class="sc">${r.gh == null ? '–' : esc(r.gh) + ' - ' + esc(r.ga)}</span>${cr(r.al, r.away, 22)}<b>${esc(tn(r.away))}</b><em>${isLive(r) ? esc(stLabel(r)) : isDone(r) ? 'Final' : ''}</em></a>`
        const rwN = r => `<a class="rw" href="${esc(matchUrl(r))}">${cr(r.hl, r.home, 22)}<b style="text-align:left">${esc(tn(r.home))} vs ${esc(tn(r.away))}</b><em>${esc(hhmm(r.kickoff))}</em></a>`
        const KPI = { 'Partidos hoy': 'calendario', 'Goles hoy': 'futbol', 'Promedio de goles': 'trofeo', 'Tarjetas': 'tarjeta', 'En vivo': 'vivo', 'Finalizados': 'estrella', 'Programados': 'calendario' }
        const kp = (a2, b2) => `<div class="kp"><span class="kpi">${KPI[a2] ? require('./preview').ic(KPI[a2], 15) : ''}${a2}</span><b>${b2}</b></div>`
        const mini = sorted.filter(isLive).slice(0, 5).map(r => `<a class="mini" href="${esc(matchUrl(r))}"><i class="d"></i>${cr(r.hl, r.home, 18)}<b class="ms">${sc(r).replace(' - ', '-')}</b>${cr(r.al, r.away, 18)}<span class="mn2">${esc(tn(r.home))} · ${esc(tn(r.away))}</span><em>${esc(stLabel(r))}</em></a>`).join('')
        const sdSp = [['/partidos/futbol', 'Fútbol', '#22c55e'], ...Object.keys(SP).map(k => ['/partidos/' + k, SP[k].es, ({ baloncesto: '#fb923c', beisbol: '#f87171', hockey: '#7dd3fc', nfl: '#f97316', tenis: '#a3e635', mma: '#e879f9' })[k] || '#7dd3fc'])]
        const LGN = { 'eng.1': 'Premier League', 'esp.1': 'LaLiga', 'ita.1': 'Serie A', 'ger.1': 'Bundesliga', 'fra.1': 'Ligue 1', 'mex.1': 'Liga MX', 'col.1': 'Liga BetPlay', 'arg.1': 'Liga Argentina', 'bra.1': 'Brasileirão', 'usa.1': 'MLS', 'por.1': 'Primeira Liga', 'ned.1': 'Eredivisie' }
        const sdLg = String(stg.portLigas ?? 'eng.1,esp.1,ita.1,ger.1,fra.1').split(',').filter(Boolean).slice(0, 8).map(x => [x, LGN[x] || (db.prepare('SELECT league FROM match_archive WHERE slug = ? LIMIT 1').get(x)?.league) || x])
        const own = `${/^#[0-9a-f]{6}$/i.test(stg.portAccent || '') ? `<style>:root{--ac2:${stg.portAccent};--ac:${stg.portAccent}}</style>` : ''}<div class="top"><a class="lg" href="/partidos">${brand || nm}</a><a class="on" href="/partidos">Inicio</a><a href="/partidos/resultados">Resultados</a><a href="/ligas">Ligas</a>${stg.leaguesOn === true ? '<a href="/partidos/amigos">Amigos</a>' : ''}<a href="/">Mapa</a>${stg.pronosOn === false ? '' : '<a href="/partidos/pronosticos">Pronósticos</a>'}<span class="q"><input type="search" data-search placeholder="Buscar equipos, ligas..." aria-label="Buscar equipo o liga"></span><span class="au" data-auth></span><button class="av" data-snd type="button" aria-label="Sonido de los partidos"></button></div>
<div class="w"><div class="sd"><a class="on" href="/partidos">${icp('futbol', 16)}Inicio</a>${sdSp.map(x => `<a href="${x[0]}">${icp(x[0].split('/').pop(), 16)}${esc(x[1])}</a>`).join('')}<h4>Mis ligas</h4>${sdLg.map(x => { const lo = LOGOS.get(x[0]) && img(LOGOS.get(x[0])); return `<a href="/liga/${x[0]}">${lo ? `<img src="${esc(lo)}" alt="" width="16" height="16">` : icp('trofeo', 16)}${x[1]}</a>` }).join('')}<h4>Herramientas</h4><div class="tl"><a href="/partidos/todos">${icp('vivo', 16)}Partidos de hoy</a><a href="/partidos/clasificaciones">${icp('trofeo', 16)}Clasificaciones</a><a href="/partidos/calendario">${icp('calendario', 16)}Calendario</a><a href="/partidos/pronosticos">${icp('estrella', 16)}Pronósticos</a><a href="/partidos/goleadores">${icp('futbol', 16)}Goleadores</a>${stg.leaguesOn === true ? `<a href="/partidos/amigos">${icp('trofeo', 16)}Ligas de amigos</a>` : ''}<a href="/">${icp('vivo', 16)}Mapa de partidos</a></div>${mini ? '<h4>En vivo ahora</h4><div id="pb-mini">' + mini + '</div>' : ''}<div class="cta">${esc(stg.portCtaTitle ?? 'Vive el Deporte en Tiempo Real')}<a class="btn" href="${esc(stg.portCtaUrl || (stg.leaguesOn === true ? '/partidos/amigos' : '/partidos/pronosticos'))}">${esc(stg.portCtaBtn || (stg.leaguesOn === true ? 'Crear mi liga' : 'Pronosticar'))}</a></div></div>
<div class="mn${allView ? ' all' : ''}"><div class="bar"><a class="ar2" href="${dlink(-1)}">‹</a>${[-3, -2, -1, 0, 1, 2, 3].map(x => `<a class="${x === 0 ? 'on' : ''}" href="${dlink(x)}">${dlab(x)}</a>`).join('')}<div class="tb">${allView ? `<a href="/partidos/todos?t=all" data-pbtab="all">Todos ${allRows0.length}</a>` : ''}<a class="on" href="/partidos/todos?t=dest" ${lk('rftab', 'dest')} data-pbtab="dest">Destacados ${nDest}</a><a href="/partidos/todos?t=live" ${lk('rftab', 'live')} data-pbtab="live">En vivo ${nLive}</a><a href="/partidos/todos?t=fin" ${lk('rftab', 'fin')} data-pbtab="fin">Finalizados ${nFin}</a><a href="/partidos/todos?t=nx" ${lk('rftab', 'nx')} data-pbtab="nx">Programados ${nNx}</a></div></div>
<div class="mbs"><select aria-label="Vista" onchange="location.href=this.value">${[['dest', 'Destacados ' + nDest], ['live', 'En vivo ' + nLive], ['fin', 'Finalizados ' + nFin], ['nx', 'Programados ' + nNx]].map(x => `<option value="/partidos/todos?t=${x[0]}">${x[1]}</option>`).join('')}</select><select aria-label="Deporte" onchange="location.href=this.value"><option value="/partidos"${sportF ? '' : ' selected'}>Todos ${allRows0.length}</option>${spOn.map(k => `<option value="/partidos/${k}"${sportF === k ? ' selected' : ''}>${esc(SPN[k][0])} ${allRows0.filter(r => (r.sport || 'futbol') === k).length}</option>`).join('')}</select></div>
<div class="ch"><a class="${sportF ? '' : 'on'}" href="/partidos" data-pbsp="all"><s style="background:#22d3ee"></s>Todos ${allRows0.length}</a>${spOn.map(k => `<a class="${sportF === k ? 'on' : ''}" href="/partidos/${k}" data-pbsp="${k}"><s style="background:${SPC[k] || '#22d3ee'}"></s>${esc(SPN[k][0])} ${allRows0.filter(r => (r.sport || 'futbol') === k).length}</a>`).join('')}</div>
${pool.length ? `<div class="lv2"><span class="tag">${liveNow.length ? 'EN VIVO' : 'PRÓXIMOS'}</span><button class="ar" data-d="l" type="button" aria-label="Anterior">‹</button><div class="vp"><div class="trk${moving ? '' : ' st'}" id="pb-sl">${moving ? trk + trk : trk}</div></div><button class="ar" data-d="r" type="button" aria-label="Siguiente">›</button></div>` : ''}
${bm ? `<div class="bn b2" id="rf-ban" data-bm="${bm.id}" data-lv="${isLive(bm) ? 1 : 0}"><div class="b2h"><a class="t" href="${esc(mu)}">${cr(bm.hl, bm.home, 84)}<div>${esc(tn(bm.home))}<small>${esc(bm.country && LG[bm.slug] ? bm.country : lgName(bm))}</small></div></a><div class="sc2">${bm.gh == null && ['PST', 'CANC', 'ABD', 'AWD', 'WO'].includes(bm.status) ? '<span class="vs">VS</span>' : `<b class="gl">${esc(bm.gh ?? 0)}</b>`}<div class="inf">${isLive(bm) ? (() => { const lb = String(stLabel(bm) || ''), mm = lb.match(/^(\d+)(?:\+(\d+))?/); return mm ? `<span class="ck" data-m="${(+mm[1]) + (+mm[2] || 0)}">${(+mm[1]) + (+mm[2] || 0)}:00</span>` : `<span class="ck">${esc(lb)}</span>` })() : ''}<small>${esc(lgName(bm))}</small><em style="${isLive(bm) ? '' : 'background:#ffffff26'}">${isLive(bm) ? 'EN VIVO' : isDone(bm) ? 'FINAL' : 'EMPIEZA ' + esc(hhmm(bm.kickoff))}</em></div>${bm.gh == null && ['PST', 'CANC', 'ABD', 'AWD', 'WO'].includes(bm.status) ? '' : `<b class="gl">${esc(bm.ga ?? 0)}</b>`}</div><a class="t" href="${esc(mu)}"><div>${esc(tn(bm.away))}<small>${esc(bm.country && LG[bm.slug] ? bm.country : lgName(bm))}</small></div>${cr(bm.al, bm.away, 84)}</a></div><div class="b2b"><div class="b2tabs"><a class="on" href="${esc(mu)}">Resumen</a><a href="${esc(mu)}">Estadísticas</a><a href="${esc(mu)}">Alineaciones</a><a href="${esc(mu)}">Eventos</a>${bm.slug ? `<a href="/liga/${esc(bm.slug)}">Clasificación</a>` : ''}</div><div class="rs" data-rs='${esc(JSON.stringify({ id: bm.id < 0 ? 'e' + -bm.id : 's' + bm.id, u: mu, t: `${tn(bm.home)} ${bm.gh ?? ''}${bm.gh == null ? 'vs' : '-' + bm.ga} ${tn(bm.away)} · ${lgName(bm)}` }))}'></div>${betSlot(bm, 'rf-bet')}${sponsorBox(bm)}</div>${rfTL()}<div class="rf-mm${(bdet?.lineups?.home?.players?.length || bdet?.lineups?.away?.players?.length) ? '' : ' nl'}">${rfLst('home')}<div class="rf-pc">${(() => { const ev = evOf(bm).filter(e => (e.type === 'Goal' && e.d !== 'Missed Penalty') || e.type === 'Card').sort((x, y) => (+y.t || 0) - (+x.t || 0)).slice(0, 4); const ch = ev.map(e => `<span class="e ${e.type === 'Goal' ? 'g' : /red/i.test(e.d) ? 'r' : 'y'}"><i></i>${esc(String(e.t || ''))}' ${esc(String(e.p || '').split(' ').slice(-1)[0] || (e.type === 'Goal' ? 'Gol' : 'Tarjeta'))}</span>`).join(''); return bm.venue ? `<div class="rf-top"><span class="v">${esc(bm.venue)}</span></div>` : '' })()}${(bm.sport || 'futbol') !== 'futbol' && isLive(bm) ? `<div class="rf-sb" data-sb="${esc(JSON.stringify({ sp: bm.sport, h: tn(bm.home), a: tn(bm.away), hl: img(bm.hl), al: img(bm.al), gh: bm.gh, ga: bm.ga, info: infoEs(bm.sport, bm.info) || '', st: bm.status, venue: bm.venue || '', lg: lgName(bm), pl: ['home', 'away'].map(k => typeof bdet === 'undefined' ? [] : [...(bdet?.lineups?.[k]?.players || [])].sort((x, y) => (y.st ? 1 : 0) - (x.st ? 1 : 0)).slice(0, 14).map(q => ({ n: String(q.n ?? '').slice(0, 3), nm: String(q.name || '').slice(0, 30), p: String(q.pos || '').slice(0, 3), ph: img(q.ph) || '' }))) }))}"></div>` : (bm.sport || 'futbol') !== 'futbol' ? `<div class="rf-pre"><div class="rf-pre-g"><div class="rf-pre-im" data-m="${esc(JSON.stringify({ m: cardPayload(bm).m, city: bm.city || '' }))}" data-og="${esc(cardOf(bm).og)}" data-pre="${esc(JSON.stringify({ nf: 1, sk: bm.sport || '', sp: (SPN[bm.sport] || [''])[0] }))}"><img alt="" hidden></div></div><div class="rf-nop">${esc((SPN[bm.sport] || [''])[0])}<small>${esc(lgName(bm))} · ${isLive(bm) ? esc(stLabel(bm)) : isDone(bm) ? 'Final' : 'Empieza ' + esc(hhmm(bm.kickoff))}</small></div></div>` : isLive(bm) || bm.status === 'HT' ? lpHolder(bm, bdet) : !(bdet?.lineups?.home?.players?.length || bdet?.lineups?.away?.players?.length) ? preInfo(bm) : lpHolder(bm, bdet)}</div>${rfLst('away')}</div>${rfSt()}</div>` : '<div class="bn b2" id="rf-ban"><div class="b2h"><div class="sc2">Sin partidos hoy</div></div></div>'}
${allView ? `<div class="bx pbl" id="pb-list"><h3>Partidos<a href="/partidos">Inicio</a></h3>${(() => { let cur = ""; return [...allRows].sort((a2, b2) => (Object.keys(SPN).indexOf(a2.sport || "futbol") - Object.keys(SPN).indexOf(b2.sport || "futbol")) || (isLive(b2) ? 1 : 0) - (isLive(a2) ? 1 : 0) || a2.kickoff - b2.kickoff).map(r => { const k = r.sport || "futbol", h = k !== cur ? (cur = k, `<div class="pbh" data-sp="${esc(k)}"><span>${esc((SPN[k] || [k])[0])}</span><span>${allRows.filter(x => (x.sport || "futbol") === k).length}</span></div>`) : ""; return h + `<a class="rw pbr" data-st="${isLive(r) ? 'live' : isDone(r) ? 'fin' : 'nx'}" data-sp="${esc(r.sport || 'futbol')}" data-d="${dest.some(d2 => d2.id === r.id) ? 1 : 0}" href="${esc(matchUrl(r))}"><b>${esc(tn(r.home))}</b>${cr(r.hl, r.home, 22)}<span class="sc">${r.gh == null ? esc(hhmm(r.kickoff)) : esc(r.gh) + ' - ' + esc(r.ga)}</span>${cr(r.al, r.away, 22)}<b>${esc(tn(r.away))}</b><em>${isLive(r) ? esc(stLabel(r)) : isDone(r) ? 'Final' : ''}</em>${S().betsOn && !isDone(r) && r.id < 0 ? `<span class="rf-od pbo" data-od="${-r.id}"></span>` : ''}</a>` }).join('') })()}<div class="kp" id="pb-none" style="display:none"><span>No hay partidos en esta selección.</span></div></div>` : ''}<div class="r3" id="rf-box"><div class="bx"><h3>Resultados de hoy<a href="/partidos/todos">Ver todos</a></h3>${resR.length ? resR.map(rwR).join('') : '<div class="kp"><span>Aún no hay resultados hoy.</span></div>'}</div><div class="bx"><h3>Próximos partidos<a href="/partidos/todos">Ver todos</a></h3>${nxR.length ? nxR.map(rwN).join('') : '<div class="kp"><span>No hay más partidos por jugar.</span></div>'}</div><div class="bx"><h3>Estadísticas rápidas</h3>${sportF ? kp('Partidos hoy', allRows.length) + kp('En vivo', nLive) + kp('Finalizados', nFin) + kp('Programados', nNx) : `${kp('Partidos hoy', rows.length)}${kp('Goles hoy', goalsDay)}${kp('Promedio de goles', withScore.length ? (goalsDay / withScore.length).toFixed(2) : '–')}${kp('Tarjetas', yel + red)}${kp('En vivo ahora', nLive)}${kp('Finalizados', nFin)}`}</div></div></div>
<div class="sdr">
${stTabs.length ? `<div class="cd wt"><h3>Clasificaciones<a href="/liga/${esc(stTabs[0].s)}">Tabla completa</a></h3><div class="pl">${stTabs.length > 3 ? `<select class="stsel" aria-label="Elegir liga">${stTabs.map((x, i) => `<option value="${i}">${esc(x.n)}</option>`).join('')}</select>` : ''}${stTabs.map((x, i) => `<b class="${i ? '' : 'on'}" data-pbt="${i}">${esc(x.n)}</b>`).join('')}</div>${stTabs.map(stPan).join('')}</div>` : ''}
${scDay.length ? `<div class="cd"><h3>Goleadores<a href="/partidos/goleadores">Ver más</a></h3>${scDay.slice(0, 3).map(x => `<div class="gp"><span class="pbc" style="--s:30px"><i>${esc(String(x.p).split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase())}</i>${img(x.ph) ? `<img src="${esc(img(x.ph))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span><span>${esc(x.p)}<small>${esc(tn(x.team))}</small></span><em>${x.g}</em></div>`).join('')}</div>` : ''}
${gTot ? `<div class="cd"><h3>Goles por día<a>Últimos 7 días</a></h3><div class="ch2"><b>${gd[6].g}</b><small> goles hoy · media ${gd[6].n ? (gd[6].g / gd[6].n).toFixed(2) : '0.00'}</small></div><div style="padding:0 10px 4px">${gchart}</div></div>` : ''}
<div class="cd wt fill"><h3>Partidos por deporte<a href="/partidos/todos">${allRows.length} hoy</a></h3><div style="padding:4px 11px">${spRows}</div></div></div></div>
<nav class="abn" aria-label="Navegación"><a href="/partidos">${icp('futbol', 22)}<span>Inicio</span></a><a href="/partidos/resultados">${icp('vivo', 22)}<span>Resultados</span></a><a href="/partidos/calendario">${icp('calendario', 22)}<span>Calendario</span></a><a href="/partidos/clasificaciones">${icp('trofeo', 22)}<span>Tablas</span></a>${stg.pronosOn === false ? '' : `<a href="/partidos/pronosticos">${icp('estrella', 22)}<span>Pronósticos</span></a>`}</nav>
<div class="ft"><span class="lg">${brand || nm}</span><span>${String(stg.portFooter || 'Resultados|/partidos\nLigas|/ligas\nMapa|/\nTérminos de uso|/terminos\nPrivacidad|/privacidad').split('\n').map(x => x.split('|')).filter(x => x[1]).map(x => `<a href="${esc(x[1])}">${esc(x[0])}</a>`).join(' · ')}</span><span>© ${new Date().getFullYear()} ${nm}</span></div>
<script>(function(){var D=document,t=D.getElementById('pb-sl'),x=0,p=false;function w(){return t?t.scrollWidth/2+3.5:0}
if(t&&!t.classList.contains('st')){var v=t.parentNode;v.addEventListener('mouseenter',function(){p=true});v.addEventListener('mouseleave',function(){p=false});var W=w(),wt=0,vis=true;if('IntersectionObserver'in window)new IntersectionObserver(function(es){vis=es[0].isIntersecting}).observe(v);(function f(ts){if(vis&&!D.hidden){if(ts-wt>2000){wt=ts;W=w()}if(W>0){if(!p)x-=.4;if(x<=-W)x+=W;if(x>0)x-=W;t.style.transform='translateX('+x+'px)'}}requestAnimationFrame(f)})(0);D.querySelectorAll('.lv2 .ar').forEach(function(b){b.addEventListener('click',function(){x+=(b.getAttribute('data-d')==='l'?1:-1)*221})})}
(function(){function fn(){D.querySelectorAll('.b2h .t>div').forEach(function(d){var k=d.textContent+'|'+d.parentNode.clientWidth;if(d._k===k)return;d._k=k;d.style.fontSize='';var z=parseFloat(getComputedStyle(d).fontSize)||26;while(d.scrollWidth>d.clientWidth+1&&z>12){z--;d.style.fontSize=z+'px'}})}var tm;function lazy(){clearTimeout(tm);tm=setTimeout(fn,250)}fn();addEventListener('resize',lazy);var bn=D.getElementById('rf-ban');if(bn)new MutationObserver(function(ms){for(var i=0;i<ms.length;i++){if(ms[i].target.closest&&ms[i].target.closest('.b2h')){lazy();return}}}).observe(bn,{childList:true,subtree:true})})();
(function(){var se=D.querySelector('.stsel');if(!se)return;se.addEventListener('change',function(){var b=D.querySelector('.cd.wt .pl b[data-pbt="'+se.value+'"]');if(b)b.click()});D.querySelectorAll('.cd.wt .pl b').forEach(function(b){b.addEventListener('click',function(){se.value=b.getAttribute('data-pbt')})})})();
setInterval(function(){D.querySelectorAll('.ck[data-m]').forEach(function(e){if(e._m!==e.dataset.m){e._m=e.dataset.m;e._t=Date.now()}var t=(+e.dataset.m)*60+Math.floor((Date.now()-e._t)/1000),m=Math.floor(t/60),x=t%60;e.textContent=m+':'+(x<10?'0':'')+x})},1000);
(function(){var pl=D.querySelector('.cd.wt .pl');if(!pl)return;var h=false;pl.parentNode.addEventListener('mouseenter',function(){h=true});pl.parentNode.addEventListener('mouseleave',function(){h=false});setInterval(function(){if(h||D.hidden)return;var b=pl.querySelectorAll('b');if(b.length<2)return;var k=0;b.forEach(function(e,j){if(e.classList.contains('on'))k=j});b[(k+1)%b.length].click()},7000)})();
var L=D.getElementById('pb-list');if(L){var AV=L.closest('.all'),tab=AV?'all':'dest',sp='all';try{if(!AV)tab=sessionStorage.getItem('rftab')||'dest';sp=sessionStorage.getItem('rfsp')||'all'}catch(e){}var qt=(location.search.match(/[?&]t=(dest|live|fin|nx|all)/)||[])[1];if(qt)tab=qt;function ap(){var n=0;L.querySelectorAll('.pbr').forEach(function(r){var s=r.dataset.st,ok=(sp==='all'||r.dataset.sp===sp)&&(tab==='all'?true:tab==='dest'?r.dataset.d==='1':tab==='live'?s==='live':tab==='fin'?s==='fin':s==='nx');r.style.display=ok?'':'none';if(ok)n++});L.querySelectorAll('.pbh').forEach(function(h){var x=h.nextElementSibling,v=0;while(x&&x.classList.contains('pbr')){if(x.style.display!=='none')v=1;x=x.nextElementSibling}h.style.display=v?'':'none'});var e=D.getElementById('pb-none');if(e)e.style.display=n?'none':'';D.querySelectorAll('[data-pbtab]').forEach(function(a){a.classList.toggle('on',a.dataset.pbtab===tab)});D.querySelectorAll('[data-pbsp]').forEach(function(a){a.classList.toggle('on',a.dataset.pbsp===sp)})}ap();D.addEventListener('click',function(ev){var a=ev.target.closest&&ev.target.closest('[data-pbtab],[data-pbsp]');if(!a)return;ev.preventDefault();if(a.dataset.pbtab)tab=a.dataset.pbtab;else sp=a.dataset.pbsp;try{sessionStorage.setItem('rftab',tab);sessionStorage.setItem('rfsp',sp)}catch(e){}ap()})}
D.querySelectorAll('[data-pbt]').forEach(function(b){b.addEventListener('click',function(){var i=b.getAttribute('data-pbt');D.querySelectorAll('[data-pbt]').forEach(function(e){e.classList.toggle('on',e===b)});D.querySelectorAll('[data-pbp]').forEach(function(e){e.style.display=e.getAttribute('data-pbp')===i?'':'none'})})});
var fitP=function(){D.querySelectorAll('.rf-pc svg').forEach(function(v){v.setAttribute('preserveAspectRatio','xMidYMax meet');var b=v.getAttribute('viewBox');if(b&&b!==v.dataset.z){var q=b.split(/[ ,]+/).map(Number);if(q.length==4&&q[3]>150&&innerWidth>1000){var c=q[3]*(v.closest('.rf-mm.nl')?.18:.42),n=q[0]+' '+(q[1]+c)+' '+q[2]+' '+(q[3]-c-18);v.setAttribute('viewBox',n);v.dataset.z=n}}})};fitP();var fpT;new MutationObserver(function(ms){for(var i=0;i<ms.length;i++){var n=ms[i].addedNodes;for(var j=0;j<n.length;j++){if(n[j].nodeType===1&&(n[j].tagName==='svg'||(n[j].querySelector&&n[j].querySelector('svg')))){clearTimeout(fpT);fpT=setTimeout(fitP,120);return}}}}).observe(D.body,{childList:true,subtree:true});var sq=D.querySelector('[data-search]');if(sq)sq.addEventListener('input',function(){var q=sq.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();D.querySelectorAll('.cd,.rw,.dst a,.gl a,.rf-bx a').forEach(function(e){var t=e.textContent.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');e.style.display=!q||t.indexOf(q)>-1?'':'none'})});
function rr(){var bn=D.getElementById('rf-ban');if(D.hidden||!(D.querySelector('.lv')||(bn&&bn.dataset.lv==='1')))return;fetch(location.pathname,{cache:'no-store'}).then(function(r){return r.text()}).then(function(h){var d=new DOMParser().parseFromString(h,'text/html');var nb=d.getElementById('rf-ban');if(bn&&nb&&(nb.dataset.bm!==bn.dataset.bm||(bn.dataset.lv==='1'&&nb.dataset.lv!=='1'))){location.reload();return}['rf-ban','rf-box','pb-mini'].forEach(function(id){var a=D.getElementById(id),b=d.getElementById(id);if(a&&b){if(id==='rf-ban'&&b.querySelector('.rf-mm.nl')&&a.querySelector('.rf-mm:not(.nl)'))return;if(!a.querySelector('.lp,#lp'))(window.__patch||function(x,y){x.innerHTML=y.innerHTML})(a,b);else if(id==='rf-ban'){['.b2h','.rf-tl','.rf-st3','.rf-top'].forEach(function(q){var x=a.querySelector(q),y=b.querySelector(q);if(x&&y&&x.innerHTML!==y.innerHTML)(window.__patch||function(x,y){x.innerHTML=y.innerHTML})(x,y)});var xs=a.querySelectorAll('.rf-mm>*:not(.rf-pc)'),ys=b.querySelectorAll('.rf-mm>*:not(.rf-pc)');xs.forEach(function(x,i){if(ys[i]&&x.innerHTML!==ys[i].innerHTML)(window.__patch||function(x,y){x.innerHTML=y.innerHTML})(x,ys[i])})}}});if(window.__fb)window.__fb()}).catch(function(){})}window.__rfr=rr;setInterval(function(){setTimeout(rr,Math.random()*15000)},120000)})()</script>`
        PORT = own
      }
    }
    const bodyOld = `<div class="hrow"><h1>${hub ? 'Resultados deportivos de hoy' : isToday ? 'Resultados de fútbol de hoy' : 'Resultados del ' + esc(longDay(day))}</h1><span class="sub">${esc(longDay(day))} · ${S().designOld === true ? '' : 'Total: '}${allRows.length} partido${allRows.length === 1 ? '' : 's'}</span></div>
${hub ? lpHub + spData : ''}${hub && mainM && st.designOld !== true ? `<nav class="v2tabs" aria-label="Detalle del partido principal"><a class="on" href="${esc(matchUrl(mainM))}">Resumen</a><a href="${esc(matchUrl(mainM))}">Estadísticas</a><a href="${esc(matchUrl(mainM))}">Alineaciones</a><a href="${esc(matchUrl(mainM))}">Eventos</a>${mainM.slug ? `<a href="/liga/${esc(mainM.slug)}">Clasificación</a>` : ''}</nav>` : ''}<div id="live-wrap">${live.length ? `<section class="livebox"><h2><i></i>En vivo ahora · ${live.length}<a class="more" href="#lista">Ver todos ↓</a></h2><div class="lw"><button class="sl l" type="button" data-slide="-1" aria-label="Anteriores">‹</button><div class="lcs">${dupv(live.slice(0, 30).map(r => liveCard2(r)).join(''))}</div><button class="sl r" type="button" data-slide="1" aria-label="Siguientes">›</button></div></section>` : ''}
${hub && recent.length ? `<section class="livebox res"><h2>Últimos resultados · ${recent.length}<a class="more" href="#lista">Ver todos ↓</a></h2><div class="lw"><button class="sl l" type="button" data-slide="-1" aria-label="Anteriores">‹</button><div class="lcs">${dupv(recent.map(r => liveCard2(r)).join(''))}</div><button class="sl r" type="button" data-slide="1" aria-label="Siguientes">›</button></div></section>` : ''}
</div>
<input class="f" type="radio" name="f" id="f-all" checked><input class="f" type="radio" name="f" id="f-live"><input class="f" type="radio" name="f" id="f-fin"><input class="f" type="radio" name="f" id="f-nxt">
<div class="bar2">${dayNav(day, '/partidos', hub ? '/partidos' : '/partidos/futbol')}<span class="grp"><label for="f-all">Todos ${allRows.length}</label><label class="lvl" for="f-live">En vivo <b>${nLive}</b></label><label for="f-fin">Finalizados ${nFin}</label><label for="f-nxt">Próximos ${nNx}</label></span>${hub ? '' : '<span class="rt grp"><button type="button" data-expand="all">Abrir todo</button><button type="button" data-expand="none">Cerrar todo</button></span>'}</div>
<input class="f" type="radio" name="rt" id="rt-t" checked><input class="f" type="radio" name="rt" id="rt-g"><input class="f" type="radio" name="rt" id="rt-p">
<div class="g2" id="lista"><main>${hub ? hubMain : (rows.length ? chipsBar(gs) : '') + (rows.length ? gs.map(g => leagueBlock(g, true)).join('') : '<div class="lg"><div class="empty">Todavía no hay partidos guardados para este día.</div></div>')}</main>
<aside class="side"><div class="box v2cl"><div class="tabs"><label for="rt-t">Clasificación</label><label for="rt-g">Goleadores</label><label for="rt-p">Próximos</label></div>
<div class="rp" id="rp-t">${feat ? `<div class="rh">${esc(feat.name)}</div>${stTable(feat.slug, feat.t, { mini: true }).replace(/^<div class="lg lgx">/, '<div class="lgx">')}<a href="/liga/${esc(feat.slug)}">Tabla completa ›</a>` : '<div class="empty">Sin tabla disponible hoy.</div>'}</div>
<div class="rp" id="rp-g">${feat ? `<div class="rh">${esc(feat.name)}</div>${scorersBox(feat.sc, 8)}<a href="/liga/${esc(feat.slug)}">Ver todos ›</a>` : '<div class="empty">Sin goleadores todavía.</div>'}</div>
<div class="rp" id="rp-p">${upc.length ? upc.map(nxL).join('') : '<div class="empty">No hay más partidos por jugar hoy.</div>'}</div></div>
${rows.length ? `<div class="box v2res"><h4>Resumen del día</h4><div class="kp2 kpx"><div style="--c:#38bdf8"><i>${require('./preview').ic('calendario',16)}</i><b>${rows.length}</b><span>Partidos</span></div><div style="--c:#1fe07a"><i>${require('./preview').ic('futbol',16)}</i><b>${goalsDay}</b><span>Goles</span></div><div style="--c:#a78bfa"><i>${require('./preview').ic('trofeo',16)}</i><b>${withScore.length ? (goalsDay / withScore.length).toFixed(2) : '–'}</b><span>Goles por partido</span></div><div style="--c:#fbbf24"><i>${require('./preview').ic('tarjeta',16)}</i><b>${yel}</b><span>Amarillas</span></div><div style="--c:#f87171"><i>${require('./preview').ic('tarjeta',16)}</i><b>${red}</b><span>Rojas</span></div><div style="--c:#fb7185"><i>${require('./preview').ic('vivo',16)}</i><b>${nLive}</b><span>En vivo</span></div></div></div>` : ''}
${scDay.length ? `<div class="box v2sc"><h4>${scDay0.length >= 8 ? 'Goleadores de hoy' : 'Goleadores · últimos 7 días'}</h4>${scorersBox(scDay, 8)}</div>` : ''}
${extra.map((x, i) => `<div class="box v2xt" style="grid-column:span ${xspan(i)}"><h4>Clasificación · ${esc(x.name)}</h4>${stTable(x.slug, x.t, { mini: true }).replace(/^<div class="lg lgx">/, '<div class="lgx">')}${x.calc ? '<div class="sub" style="padding:6px 12px">Calculada con los partidos guardados.</div>' : ''}<a href="/liga/${esc(x.slug)}">Tabla completa <small>›</small></a></div>`).join('')}
${gs.length > 1 ? `<div class="box v2xt" style="grid-column:span ${xspan(extra.length)}"><h4>Ligas con partidos hoy</h4>${gs.slice(0, 14).map(g => `<a href="${g.slug ? '/liga/' + esc(g.slug) : '#'}"><span>${esc(g.league)}</span><small>${g.rows.length}</small></a>`).join('')}</div>` : ''}
<div class="box"><h4>Compartir página</h4><div style="padding:6px 10px">${shareBar(hub ? '/partidos' : isToday ? '/partidos/futbol' : '/partidos/' + day, hub ? 'Resultados deportivos de hoy' : isToday ? 'Resultados de fútbol de hoy' : 'Resultados del ' + longDay(day), null)}</div></div></aside></div>`
    const body = REF ? bodyRef : bodyOld
    const t = isToday && hub && st.partidosTitle ? String(st.partidosTitle) : hub ? 'Resultados deportivos en vivo: fútbol, baloncesto, tenis y más' : isToday ? 'Resultados de fútbol de hoy: marcadores en vivo' : `Resultados del ${longDay(day)}`
    const d = isToday && hub && st.partidosDesc ? String(st.partidosDesc) : hub ? 'Marcadores en vivo y últimos resultados de fútbol, baloncesto, béisbol, hockey, fútbol americano, tenis y MMA, con tablas, goleadores y tarjetas.' : `Resultados, marcadores en vivo, goles, tarjetas y tablas de posiciones de los partidos de fútbol del ${longDay(day)}.`
    return { status: 200, cache: isToday ? 30 : 600, html: shell({ title: force ? `${tn(force.home)} ${force.gh == null ? 'vs' : force.gh + ' - ' + force.ga} ${tn(force.away)}${isLive(force) ? ' · en vivo' : isDone(force) ? ' · resultado final' : ''}` : t, seoTitle: force ? seoOf(force, !force.sport || force.sport === 'futbol').t : '', desc: force ? seoOf(force, !force.sport || force.sport === 'futbol').d : d, head: force ? ldOf(force) : '', path: force ? matchUrl(force) : hub ? (isToday ? '/partidos' : '/partidos/' + day) : isToday ? '/partidos/futbol' : '/partidos/' + day, body, nav: 'p', live: isToday, sp: hub ? 'inicio' : 'futbol', noindex: !allRows.length, kw: gs.slice(0, 8).map(g => g.league), ref: REF, own: PORT, og: force ? cardOf(force).og : '', card: force ? cardPayload(force) : null }) }
  }
  const EVL = e => e.type === 'Goal' ? (e.d === 'Own Goal' ? 'Autogol' : e.d === 'Penalty' ? 'Gol de penal' : e.d === 'Missed Penalty' ? 'Penal fallado' : 'Gol') : e.type === 'Card' ? (/red/i.test(e.d) ? 'Tarjeta roja' : 'Tarjeta amarilla') : ''
  const sv = x => { const n = parseFloat(String(x).replace('%', '').replace(',', '.')); return Number.isFinite(n) ? n : 0 }
  async function matchPage(r) {
    r = withVenue(r)
    if (r.sport && r.sport !== 'futbol') return sportMatchPage(r)
    if (REFON()) return dayPage(r.day, r.day === dayOf(now()), true, false, r)
    let ev = evOf(r).filter(e => EVL(e))
    const [det, tabla] = await Promise.all([detail(r).catch(() => null), r.slug ? tablaDe(r.slug, leagueRows(r.slug), 3000) : null])
    const tline = [...ev.map(e => ({ ...e, t: e.t, o: e.t * 100 + (e.x || 0) })), ...((det?.subs || []).map(x => ({ sub: 1, t: x.t, o: x.t * 100, inn: x.inn, out: x.out, team: x.team })))].sort((a, b) => a.o - b.o)
    if (!ev.length && det?.evs?.length) ev = det.evs.map(e => ({ t: e.time.elapsed, x: e.time.extra, type: e.type, d: e.detail, team: e.team.name, p: e.player.name })).filter(e => EVL(e))
    const title = `${tn(r.home)} ${r.gh == null ? 'vs' : r.gh + ' - ' + r.ga} ${tn(r.away)}`, canonical = matchUrl(r)
    const ld = { '@context': 'https://schema.org', '@type': 'SportsEvent', name: `${tn(r.home)} vs ${tn(r.away)}`, startDate: new Date(r.kickoff).toISOString(), sport: 'Fútbol',
      eventStatus: r.status === 'PST' ? 'https://schema.org/EventPostponed' : 'https://schema.org/EventScheduled', homeTeam: { '@type': 'SportsTeam', name: tn(r.home) }, awayTeam: { '@type': 'SportsTeam', name: tn(r.away) } }
    if (r.venue) ld.location = { '@type': 'Place', name: r.venue, address: r.city || r.country || r.venue }
    { const c0 = cardOf(r); if (c0.og) ld.image = c0.og.startsWith('/') ? '__ORIGIN__' + c0.og : c0.og }
    if (r.slug) ld.superEvent = { '@type': 'SportsEvent', name: lgName(r) }
    const same = r.slug ? db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE slug = ? AND day = ? AND id != ? ORDER BY kickoff LIMIT 8').all(r.slug, r.day, r.id) : []
    const h2h = db.prepare(`SELECT ${COLS} FROM match_archive WHERE sport = 'futbol' AND id != ? AND ((home = ? AND away = ?) OR (home = ? AND away = ?)) ORDER BY kickoff DESC LIMIT 6`).all(r.id, r.home, r.away, r.away, r.home)
    const big = (u, n) => img(u) ? `<img src="${esc(img(u))}" alt="" width="48" height="48" data-n="${esc(n || '')}">` : crest(n)
    const stats = (det?.stats || []).map(x => ({ ...x, o: (STAT_ES[x.k] || [x.l, 99])[1], label: (STAT_ES[x.k] || [LABEL_ES[x.l] || x.l])[0] })).sort((a, b) => a.o - b.o).slice(0, 40)
    const show = (v, lab) => { const t = String(v).replace(/\.0+$/, '').replace(/%$/, ''); return /%/.test(lab) ? t + '%' : t }
    const bar = x => { const h = sv(x.h), a = sv(x.a), t = h + a, hp = t ? Math.round(h / t * 100) : 50; return `<div class="sb"><div class="r"><b>${esc(show(x.h, x.label))}</b><span>${esc(x.label.replace(' (%)', ''))}</span><b>${esc(show(x.a, x.label))}</b></div><div class="bar"><span class="bh"><i class="h" style="width:${hp}%"></i></span><span class="ba"><i class="a" style="width:${100 - hp}%"></i></span></div></div>` }
    // cancha: la formación (4-3-3) reparte a los titulares por líneas; si falta el dato se usa la lista
    const face = p => img(p.ph) ? `<b class="fc"><img src="${esc(img(p.ph))}" alt="" loading="lazy" onerror="this.remove()"><i>${esc(p.n)}</i></b>` : `<b>${esc(p.n)}</b>`
    const pitch = (k, cls) => {
      const d = det?.lineups?.[k], st = (d?.players || []).filter(p => p.st).sort((a, b) => (a.fp || 99) - (b.fp || 99)), fm = String(d?.formation || '').split('-').map(Number).filter(n => n > 0)
      if (!d || st.length !== 11 || fm.reduce((a, b) => a + b, 0) !== 10) return ''
      const rows = [[st[0]]]; let at = 1; for (const n of fm) { rows.push(st.slice(at, at + n)); at += n }
      const top = [88, ...rows.slice(1).map((_, i) => 72 - i * (56 / Math.max(1, rows.length - 2)))]
      return `<div class="pitch">${rows.map((row, ri) => row.map((p, ci) => `<div class="pp ${cls}" style="left:${(ci + 1) / (row.length + 1) * 100}%;top:${top[ri]}%">${face(p)}<span>${esc(p.name.split(' ').slice(-1)[0])}</span>${p.to ? `<em>▼${esc(p.to)}'</em>` : ''}</div>`).join('')).join('')}</div>`
    }
    const subsOf = k => { const d = det?.lineups?.[k]; const sb = (d?.players || []).filter(p => !p.st); return sb.length ? `<div class="sbs"><small>Suplentes</small>${sb.map(p => `<div class="pl2"><b>${esc(p.n)}</b><span>${esc(p.name)} <small>${esc(p.pos)}</small>${p.ti ? ` <small class="in">▲ ${esc(p.ti)}'</small>` : ''}</span></div>`).join('')}</div>` : '' }
    const lu = k => { const d = det?.lineups?.[k]; if (!d || !d.players.length) return '<small>ESPN no publicó la alineación de este partido.</small>'; const st = d.players.filter(p => p.st); return `${d.formation ? `<small>Formación ${esc(d.formation)}</small>` : ''}${st.map(p => `<div class="pl2"><b>${esc(p.n)}</b><span>${esc(p.name)} <small>${esc(p.pos)}</small>${p.to ? ` <small class="out">▼ ${esc(p.to)}'</small>` : ''}</span></div>`).join('')}` }
    const pH = pitch('home', ''), pA = pitch('away', 'aw')
    const hasLu = !!(pH && pA) || !!(det?.lineups?.home?.players?.length || det?.lineups?.away?.players?.length), noData = !hasLu && !stats.length && !tline.length
    const gl = tm => evChips(ev, tm)
    // cancha animada (solo fútbol en vivo): datos para el navegador; la cancha se dibuja fuera de las partes que se renuevan
    const lpData = isLive(r) || r.status === 'HT' ? lpHolder(r, det) : ''
    const body = `${lpData}<i id="mm" hidden data-h="${esc(r.home)}" data-a="${esc(r.away)}"${isDone(r) && now() - r.kickoff < 4 * 36e5 ? ' data-fin="1"' : ''}></i>${sponsorBox(r)}${betSlot(r, 'betbox')}<div class="mh"><div class="mtb"><h1 class="mt">${r.slug ? esc(lgName(r)) + ' · ' : ''}${esc(longDay(r.day))}${r.venue ? ' · ' + esc(r.venue) + (r.city ? ', ' + esc(r.city) : '') : ''}</h1>${shareBar(canonical, title, { h: tn(r.home), a: tn(r.away), hl: img(r.hl), al: img(r.al), gh: r.gh, ga: r.ga, st: r.status, el: r.el, ko: r.kickoff, league: lgName(r), venue: r.venue || '' }, r.city, true)}</div>
<div class="mr"><div class="tm2">${big(r.hl, r.home)}<div class="nm" style="text-align:right">${esc(tn(r.home))}${det?.rec?.home ? `<div class="rec">${esc(det.rec.home)}</div>` : ''}<div><button type="button" class="fw1" data-s="1" data-follow="${esc(r.home)}" data-l="${esc(tn(r.home))}" aria-label="Seguir a ${esc(tn(r.home))}">☆ Seguir</button></div></div></div>
<div>${r.gh == null ? '<div class="vs">vs</div>' : `<div class="sc2">${esc(r.gh)} <span>-</span> ${esc(r.ga)}</div>`}<div class="st${isLive(r) ? ' lv' : ''}">${esc(isLive(r) ? 'EN VIVO · ' + stLabel(r) : isDone(r) ? 'FINALIZADO' : hhmm(r.kickoff))}</div></div>
<div class="tm2"><div class="nm">${esc(tn(r.away))}${det?.rec?.away ? `<div class="rec">${esc(det.rec.away)}</div>` : ''}<div><button type="button" class="fw1" data-s="1" data-follow="${esc(r.away)}" data-l="${esc(tn(r.away))}" aria-label="Seguir a ${esc(tn(r.away))}">☆ Seguir</button></div></div>${big(r.al, r.away)}</div></div>
${ev.length ? `<div class="ms"><div>${gl(r.home)}</div><div>${gl(r.away)}</div></div>` : ''}</div>
${PRED.on() && r.sport === 'futbol' ? `<div class="box pred" id="pred" data-mid="${r.id}" data-h="${esc(tn(r.home))}" data-a="${esc(tn(r.away))}" hidden></div>` : ''}
<div class="g3 mp">${!hasLu ? `<aside class="lu"><div class="lg"><h3>Cancha</h3><div class="pt1"><div class="pitch"></div></div><div class="sub" style="padding:0 12px 10px">${isDone(r) ? 'ESPN no publicó la alineación de este partido.' : 'ESPN todavía no publicó la alineación. Se llena sola cuando la entregue.'}</div></div></aside>` : ''}${hasLu ? `<aside class="lu"><input class="f" type="radio" name="pt" id="pt-h" checked><input class="f" type="radio" name="pt" id="pt-a">
<div class="lg"><h3>Formaciones y alineaciones</h3>${pH && pA ? `<div class="tabs"><label for="pt-h">${esc(tn(r.home))} · ${esc(det.lineups.home.formation)}</label><label for="pt-a">${esc(tn(r.away))} · ${esc(det.lineups.away.formation)}</label></div><div class="ph"><div class="pt1">${pH}</div>${subsOf('home')}</div><div class="pa"><div class="pt1">${pA}</div>${subsOf('away')}</div>` : `<div class="ln2"><div><h5>${esc(tn(r.home))}</h5>${lu('home')}${subsOf('home')}</div><div><h5>${esc(tn(r.away))}</h5>${lu('away')}${subsOf('away')}</div></div>`}</div>
${(det?.subs || []).length ? `<div class="lg"><h3>Sustituciones</h3>${det.subs.map(x => `<div class="sbl"><b>${esc(x.t)}'</b><span><i class="in">▲ ${esc(x.inn)}</i><br><small>▼ ${esc(x.out)} · ${esc(tn(x.team))}</small></span></div>`).join('')}</div>` : ''}</aside>` : ''}
<main>
${tline.length ? `<div class="lg"><h3>Línea de tiempo</h3>${tbar(ev, r)}${tline.length ? `<ul class="tl">${tline.map(e => e.sub ? `<li><b>${esc(e.t)}'</b><span class="sb2">⇄</span><span><i style="font-style:normal;color:var(--win)">▲ ${esc(e.inn)}</i> <small>▼ ${esc(e.out)} · ${esc(tn(e.team))}</small></span></li>` : `<li><b>${esc(e.t)}${e.x ? '+' + esc(e.x) : ''}'</b>${e.type === 'Goal' ? ICON.ball : `<i class="cd${/red/i.test(e.d) ? ' r' : ''}"></i>`}<span>${esc(e.p || tn(e.team))}${e.p && e.team ? ` <small>${esc(tn(e.team))}</small>` : ''}<small> · ${esc(EVL(e))}</small></span></li>`).join('')}</ul>` : '<div class="empty">ESPN no publicó los goles ni las tarjetas de este partido.</div>'}</div>` : ''}
${stats.length ? `<div class="lg"><h3>Estadísticas de equipo</h3>${stats.length ? `<div class="sbh"><span>${esc(tn(r.home))}</span><span>${esc(tn(r.away))}</span></div>${stats.map(bar).join('')}` : '<div class="empty">ESPN no publicó estadísticas de este partido (pasa en amistosos y ligas menores).</div>'}</div>` : ''}
${r.venue ? `<div class="lg"><h3>Información</h3><div class="empty" style="text-align:left;color:var(--tx)">${esc(r.venue)}${r.city ? ', ' + esc(r.city) : ''}${r.vh ? ' <span class="mu">(sede habitual del local)</span>' : ''}${r.country ? ' · ' + esc(tn(r.country)) : ''}${det?.attendance ? '<br><span class="mu">Asistencia: ' + esc(det.attendance.toLocaleString('es-CO')) + '</span>' : ''}${det?.src === 'af' ? '<br><span class="mu">Detalle: API-Football</span>' : ''}</div></div>` : det?.src === 'af' ? '<div class="note">Detalle: API-Football</div>' : ''}
${noData ? `<div class="note">${isDone(r) ? 'ESPN no publicó goles, estadísticas ni alineaciones de este partido (pasa en amistosos y ligas menores).' : 'ESPN todavía no publicó goles, estadísticas ni alineaciones de este partido; se llenan solas cuando las entregue.'} Abajo tienes la tabla y el historial.</div>${tabla ? tabla.groups.map(g => stTable(r.slug, g, { hl: [r.home, r.away] })).join('') : ''}` : ''}
</main>
<aside class="side"><div class="box"><h4>Cara a cara</h4>${h2h.length ? h2h.map(x => `<a href="${esc(matchUrl(x))}"><span>${esc(tn(x.home))} <b>${x.gh ?? '–'}–${x.ga ?? '–'}</b> ${esc(tn(x.away))}</span><small>${esc(x.day.slice(2))}</small></a>`).join('') : '<div class="empty">No hay enfrentamientos guardados entre estos equipos.</div>'}</div>
<div class="box"><h4>Forma reciente</h4><div class="ln2"><div><h5>${esc(tn(r.home))}</h5>${fmHtml(form(r.home, '', r.id)) || '<small>Sin partidos guardados.</small>'}</div><div><h5>${esc(tn(r.away))}</h5>${fmHtml(form(r.away, '', r.id)) || '<small>Sin partidos guardados.</small>'}</div></div></div>
${noData ? '' : `<div class="box"><h4>Posiciones${r.slug ? ' · ' + esc(lgName(r)) : ''}</h4>${tabla ? tabla.groups.map(g => stTable(r.slug, g, { mini: true, hl: [r.home, r.away] }).replace(/^<div class="lg lgx">/, '<div class="lgx">')).join('') + (tabla.calc ? '<div class="sub" style="padding:6px 10px">Tabla calculada con los partidos guardados (no es la oficial).</div>' : '') : '<div class="empty">La tabla de posiciones no está disponible para este torneo.</div>'}${r.slug ? `<a href="/liga/${esc(r.slug)}">Tabla y goleadores <small>›</small></a>` : ''}</div>`}
<div class="box"><h4>Compartir</h4><div style="padding:6px 10px">${cardImg(r)}${shareBar(canonical, title, { h: tn(r.home), a: tn(r.away), hl: img(r.hl), al: img(r.al), gh: r.gh, ga: r.ga, st: r.status, el: r.el, ko: r.kickoff, league: lgName(r), venue: r.venue || '' }, r.city)}</div></div>
${same.length ? `<div class="box"><h4>Más de ${esc(lgName(r))}</h4>${same.map(x => `<a href="${esc(matchUrl(x))}"><span>${esc(tn(x.home))} ${x.gh == null ? 'vs' : x.gh + '–' + x.ga} ${esc(tn(x.away))}</span></a>`).join('')}</div>` : ''}
<div class="bt"><a class="pill" href="${r.day === dayOf(now()) ? '/partidos' : '/partidos/' + r.day}">Todos los partidos</a></div></aside></div>`
    const mc = cardOf(r), mdata = { h: tn(r.home), a: tn(r.away), hl: img(r.hl), al: img(r.al), gh: r.gh, ga: r.ga, st: r.status, el: r.el, ko: r.kickoff, league: lgName(r), venue: r.venue || '' }
    return { status: 200, cache: isDone(r) ? 3600 : 30, canonical, html: shell({ live: isLive(r) || (!isDone(r) && r.kickoff - now() < 3600e3), og: mc.og, card: { id: mc.id, k: mc.k, t: mc.t, need: mc.need, m: mdata, city: r.city || '', link: '__HOST__' }, title: `${title}${isDone(r) ? ' · resultado final' : isLive(r) ? ' · en vivo' : ''}`, seoTitle: seoOf(r, true).t, desc: seoOf(r, true).d, path: canonical, body, nav: 'p', kw: [tn(r.home), tn(r.away), lgName(r)], head: ldOf(r, ld) }) }
  }
  async function leaguePage(slug) {
    const rows = db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE slug = ? ORDER BY kickoff DESC LIMIT 400').all(slug)
    if (!rows.length) return null
    const name = lgName(rows[0]), tabla = await tablaDe(slug, rows), kpi = leagueKpi(rows), sc = scorers(rows), cd = carders(rows), eq = teamAgg(rows)
    const byDay = new Map(), nx = rows.filter(r => !isDone(r) && !isLive(r)).sort((a, b) => a.kickoff - b.kickoff)
    for (const r of rows.filter(r => isDone(r) || isLive(r))) { if (!byDay.has(r.day)) byDay.set(r.day, []); byDay.get(r.day).push(r) }
    const pc = (a, b) => b ? Math.round(a / b * 100) + '%' : '–'
    const body = `<div style="display:flex;align-items:center;gap:12px">${badge(slug, name).replace('class="bd"', 'class="bd lg2"')}<div><h1>${esc(name)}</h1><div class="sub">${esc(lgRegion(slug))}${rows[0].country && rows[0].country !== lgRegion(slug) ? ' · ' + esc(tn(rows[0].country)) : ''}</div></div></div>
${kpi ? `<div class="kp">${kpi.map(([l, v]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>` : ''}
<input class="f" type="radio" name="l" id="l-cla" checked><input class="f" type="radio" name="l" id="l-res"><input class="f" type="radio" name="l" id="l-nxt"><input class="f" type="radio" name="l" id="l-gol"><input class="f" type="radio" name="l" id="l-tar"><input class="f" type="radio" name="l" id="l-equ">
<div class="tabs"><label for="l-cla">Clasificación</label><label for="l-res">Resultados</label><label for="l-nxt">Próximos</label><label for="l-gol">Goleadores</label><label for="l-tar">Tarjetas</label><label for="l-equ">Estadísticas de equipos</label></div>
<div class="g3"><aside class="left">${competitions(slug)}</aside><main>
<section class="pn" id="q-cla">${tabla ? tabla.groups.map(g => stTable(slug, g)).join('') + (tabla.calc ? '<div class="sub">Tabla calculada con los partidos guardados desde que se empezó a archivar (no es la oficial).</div>' : '') : '<div class="lg"><div class="empty">La tabla de posiciones no está disponible en este momento.</div></div>'}</section>
<section class="pn" id="q-res">${[...byDay.entries()].map(([d, rs]) => `<div class="mu" style="margin:8px 2px 4px;font-size:12px;font-weight:600">${esc(longDay(d))}</div><section class="lg"><div class="gr">${rs.sort((a, b) => a.kickoff - b.kickoff).map(r => matchRow(r)).join('')}</div></section>`).join('') || '<div class="lg"><div class="empty">Sin resultados guardados.</div></div>'}</section>
<section class="pn" id="q-nxt">${nx.length ? `<section class="lg"><div class="gr">${nx.slice(0, 40).map(r => matchRow(r)).join('')}</div></section>` : '<div class="lg"><div class="empty">No hay próximos partidos guardados.</div></div>'}</section>
<section class="pn" id="q-gol"><div class="lg lgx"><h3>Goleadores</h3>${scorersBox(sc, 30)}</div></section>
<section class="pn" id="q-tar"><div class="lg lgx"><h3>Disciplina</h3>${cd.length ? `<table class="tb"><thead><tr><th>#</th><th class="tn">Jugador</th><th>Equipo</th><th><i class="cdi y"></i>Amarillas</th><th><i class="cdi r"></i>Rojas</th></tr></thead><tbody>${cd.slice(0, 30).map((x, i) => `<tr><td class="rk">${i + 1}</td><td class="tn">${esc(x.p)}</td><td>${esc(tn(x.team))}</td><td>${x.y}</td><td>${x.r}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Todavía no hay tarjetas registradas en el archivo.</div>'}</div></section>
<section class="pn" id="q-equ"><div class="lg lgx"><h3>Estadísticas de equipos</h3>${eq.length ? `<table class="tb"><thead><tr><th class="tn">Equipo</th><th>PJ</th><th>GF</th><th>GC</th><th>DG</th><th class="hid">GF/PJ</th><th class="hid">GC/PJ</th><th class="hid">Portería 0</th><th class="hid">Ambos anotan</th><th class="hid">+2.5</th><th>Amar.</th><th>Rojas</th></tr></thead><tbody>${eq.map(x => `<tr><td class="tn">${esc(tn(x.team))}</td><td>${x.pj}</td><td>${x.gf}</td><td>${x.gc}</td><td>${sgn(x.gf - x.gc)}</td><td class="hid">${(x.gf / x.pj).toFixed(2)}</td><td class="hid">${(x.gc / x.pj).toFixed(2)}</td><td class="hid">${pc(x.cs, x.pj)}</td><td class="hid">${pc(x.btts, x.pj)}</td><td class="hid">${pc(x.o25, x.pj)}</td><td>${x.y}</td><td>${x.r}</td></tr>`).join('')}</tbody></table><div class="sub" style="padding:6px 10px">Calculado con los partidos guardados en el archivo.</div>` : '<div class="empty">Sin partidos terminados todavía.</div>'}</div></section>
</main><aside class="side"><div class="box"><h4>Compartir</h4><div style="padding:6px 10px">${shareBar('/liga/' + slug, name + ': resultados y tabla de posiciones', null)}</div></div><div class="box"><h4>Goleadores</h4>${scorersBox(sc, 6)}</div>${nx.length ? `<div class="box"><h4>Próximos</h4>${nx.slice(0, 6).map(nxL).join('')}</div>` : ''}</aside></div>`
    return { status: 200, cache: 600, html: shell({ title: `${name}: resultados, tabla de posiciones y goleadores`, desc: `Resultados recientes, tabla de posiciones, goleadores y estadísticas de ${name}.`, path: '/liga/' + slug, body, nav: 'l', kw: [name, 'tabla de posiciones ' + name, 'goleadores ' + name] }) }
  }
  // ---- páginas propias: calendario, clasificaciones y goleadores ----
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  function resultsPage(q, lk) {
    const today = dayOf(now()), day = /^\d{4}-\d{2}-\d{2}$/.test(q || '') && !isNaN(Date.parse(q)) ? q : today
    const rs = db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE day = ? ORDER BY kickoff').all(day).filter(isDone), by = new Map()
    const keyOf = r => r.slug || 'x-' + String(r.league || r.sport || 'otros').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    for (const r of rs) { const k = keyOf(r); if (!by.has(k)) by.set(k, { name: lgName(r), rows: [] }); by.get(k).rows.push(r) }
    const order = [...by.keys()].sort((a, b) => { const i1 = TOPORDER.indexOf(a), j1 = TOPORDER.indexOf(b); return (i1 < 0 ? 999 : i1) - (j1 < 0 ? 999 : j1) || by.get(b).rows.length - by.get(a).rows.length })
    const cur = lk && by.has(lk) ? lk : order[0], g = cur ? by.get(cur) : null
    const days = Array.from({ length: 8 }, (_, i) => dayOf(Date.parse(today + 'T12:00:00Z') - i * 864e5)).reverse(), dl = d => d === today ? 'Hoy' : d === dayOf(Date.parse(today + 'T12:00:00Z') - 864e5) ? 'Ayer' : new Date(d + 'T12:00:00Z').toLocaleDateString('es', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).replace('.', '')
    const chips = `<style>.rsd{display:flex;gap:6px;margin:10px 0 0;overflow-x:auto;scrollbar-width:none}.rsd::-webkit-scrollbar{display:none}@media(max-width:700px){.rsd{flex-wrap:wrap;overflow:visible}}.rsd a{flex:none;padding:7px 14px;border-radius:999px;background:#ffffff14;color:inherit;text-decoration:none;font-size:13px;text-transform:capitalize}.rsd a.on{background:#2563eb;color:#fff}</style><div class="rsd">${days.map(d => `<a class="${d === day ? 'on' : ''}" href="/partidos/resultados/${d}">${esc(dl(d))}</a>`).join('')}</div>`
    const lgs = order.map(k => [k, `${by.get(k).name} · ${by.get(k).rows.length}`])
    const list = g ? `<section class="lg"><h3>${esc(g.name)}</h3><div class="gr">${g.rows.map(r => matchRow(r)).join('')}</div></section>` : '<div class="lg"><div class="empty">No hay resultados guardados de este día.</div></div>'
    const body = `<h1>Resultados</h1><div class="sub">${esc(longDay(day))} · ${rs.length} partido${rs.length === 1 ? '' : 's'} terminado${rs.length === 1 ? '' : 's'} en ${order.length} liga${order.length === 1 ? '' : 's'}</div>${chips}${lgs.length ? lgChips('/partidos/resultados/' + day, cur, lgs, '') : ''}${list}`
    return { status: 200, cache: 120, html: shell({ title: `Resultados${g ? ' de ' + g.name : ''} del ${longDay(day)}`, desc: 'Resultados finales de los partidos de cada día, por liga.', path: '/partidos/resultados/' + day + (cur ? '/' + cur : ''), body, nav: 'i' }) }
  }
  function calendarPage(q) {
    const pad = n => String(n).padStart(2, '0'), t0 = new Date(now()); let y = t0.getUTCFullYear(), mo = t0.getUTCMonth(), sel = dayOf(now())
    const md = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(q || '')
    if (md && +md[2] >= 1 && +md[2] <= 12 && +md[1] > 2000 && +md[1] < 2100) { y = +md[1]; mo = +md[2] - 1; sel = md[3] ? `${md[1]}-${md[2]}-${md[3]}` : (y === t0.getUTCFullYear() && mo === t0.getUTCMonth() ? dayOf(now()) : `${y}-${pad(mo + 1)}-01`) }
    const first = `${y}-${pad(mo + 1)}-01`, nd = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), last = `${y}-${pad(mo + 1)}-${pad(nd)}`
    const cnt = new Map(db.prepare('SELECT day, COUNT(*) n, SUM(CASE WHEN status IN (' + LIVE.map(() => '?').join(',') + ') THEN 1 ELSE 0 END) v FROM match_archive WHERE day >= ? AND day <= ? GROUP BY day').all(...LIVE, first, last).map(r => [r.day, r]))
    const lead = (new Date(Date.UTC(y, mo, 1)).getUTCDay() + 6) % 7, today = dayOf(now()), nav = d => { const x = new Date(Date.UTC(y, mo + d, 1)); return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}` }
    let cells = ''; for (let i = 0; i < lead; i++) cells += '<span class="cl-e"></span>'
    for (let d = 1; d <= nd; d++) { const k = `${y}-${pad(mo + 1)}-${pad(d)}`, c = cnt.get(k); cells += `<a class="cl-d${k === today ? ' hoy' : ''}${c ? ' has' : ''}${k === sel ? ' sel' : ''}" href="/partidos/calendario/${k}"><b>${d}</b>${c ? `<small>${c.n}${c.v ? ' <i>●</i>' : ''}</small>` : ''}</a>` }
    const css = '<style>.cl-h{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:6px 0 10px}.cl-h a{padding:7px 14px;border-radius:8px;background:#ffffff14;color:inherit;text-decoration:none;white-space:nowrap}.cl-w,.cl-g{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.cl-w span{text-align:center;font-size:11px;opacity:.7;text-transform:uppercase}.cl-d{display:flex;align-items:center;justify-content:space-between;gap:4px;height:34px;padding:0 9px;border-radius:7px;background:#ffffff0d;color:inherit;text-decoration:none;overflow:hidden}.cl-d b{font-size:13px}.cl-d small{font-size:12px;font-weight:700;color:#7dd3fc}.cl-d.has{background:#2563eb33}.cl-d.hoy{outline:2px solid #22c55e}.cl-d.sel{background:#2563eb;color:#fff}.cl-d.sel small{color:#fff}.cl-d i{color:#f87171;font-style:normal}.cl-e{height:34px}.cl-t{margin:16px 0 6px;display:flex;justify-content:space-between;align-items:baseline;gap:10px}.cl-t h2{margin:0;font-size:16px;text-transform:none;min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cl-t h2::first-letter{text-transform:uppercase}.cl-t a{font-size:13px;white-space:nowrap}</style>'
    const rs = db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE day = ? ORDER BY kickoff').all(sel), byL = new Map()
    for (const r of rs) { const k = (r.sport && r.sport !== 'futbol' ? '' : '') + lgName(r); if (!byL.has(k)) byL.set(k, []); byL.get(k).push(r) }
    const list = rs.length ? [...byL.entries()].map(([n, a]) => `<section class="lg"><h3>${esc(n)}</h3><div class="gr">${a.map(r => matchRow(r)).join('')}</div></section>`).join('') : '<div class="lg"><div class="empty">No hay partidos guardados de este día.</div></div>'
    const mname = i => MESES[((mo + i) % 12 + 12) % 12]
    const body = `${css}<h1>Calendario de partidos</h1><div class="cl-h"><a href="/partidos/calendario/${nav(-1)}">‹ ${mname(-1)}</a><b style="text-transform:capitalize">${MESES[mo]} ${y}</b><a href="/partidos/calendario/${nav(1)}">${mname(1)} ›</a></div><div class="cl-w">${['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(x => `<span>${x}</span>`).join('')}</div><div class="cl-g">${cells}</div><div class="cl-t"><h2>${esc(longDay(sel))} · ${rs.length} partido${rs.length === 1 ? '' : 's'}</h2><a href="/partidos/${sel}">Ver el día completo ›</a></div>${list}`
    return { status: 200, cache: 300, html: shell({ title: `Partidos del ${longDay(sel)}`, desc: 'Calendario de partidos por día con resultados y horarios.', path: '/partidos/calendario/' + sel, body, nav: 'l' }) }
  }
  const lgChips = (base, cur, slugs, allLabel) => {
    warmLogos().catch(() => {})
    const li = sl => { const u = LOGOS.get(sl) && img(LOGOS.get(sl)); return u ? `<img src="${esc(u)}" alt="" width="18" height="18" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : require('./preview').ic('trofeo', 16) }
    const nv = allLabel ? 4 : 5, main = slugs.slice(0, nv), shown = cur && !main.some(x => x[0] === cur) ? [...main.slice(0, nv - 1), slugs.find(x => x[0] === cur)] : main
    return `<style>.lgc{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin:10px 0 14px;white-space:nowrap}.lgc a{display:inline-flex;align-items:center;gap:6px}.lgc a img,.lgc a svg{flex:none;width:18px;height:18px;object-fit:contain}.lgc>a{flex:none;padding:7px 9px;border-radius:999px;background:#ffffff14;color:inherit;text-decoration:none;font-size:12.5px}.lgc>a.on{background:#2563eb;color:#fff}.lgm{margin-left:0;flex:none}.lgm summary{list-style:none;cursor:pointer;padding:7px 11px;border-radius:999px;background:#0b1b33;border:1px solid #ffffff2a;font-size:13px}.lgm summary::-webkit-details-marker{display:none}.lgm[open] summary{background:#2563eb}.lgp{position:absolute;right:0;top:calc(100% + 6px);z-index:30;width:min(640px,100%);max-height:340px;overflow:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:10px;border-radius:12px;background:#0b1b33;border:1px solid #ffffff2a;box-shadow:0 18px 40px #000a;scrollbar-width:thin}.lgp a{display:flex;align-items:center;gap:8px;min-width:0;padding:7px 10px;border-radius:8px;color:inherit;text-decoration:none;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lgp a:hover{background:#ffffff14}.lgp a.on{background:#2563eb;color:#fff}@media(max-width:900px){.lgc{overflow:visible}.lgc>a:not(.on){display:none}.lgm{flex:1;margin-left:0}.lgm summary{text-align:center}.lgp{position:fixed;left:10px;right:10px;top:auto;bottom:70px;width:auto;grid-template-columns:repeat(2,minmax(0,1fr))}}</style><div class="lgc">${allLabel ? `<a class="${cur ? '' : 'on'}" href="${base}">${allLabel}</a>` : ''}${shown.map(([sl, nm]) => `<a class="${cur === sl ? 'on' : ''}" href="${base}/${esc(sl)}">${li(sl)}<span>${esc(nm)}</span></a>`).join('')}${slugs.length > nv ? `<details class="lgm"><summary>Más ligas (${slugs.length}) ▾</summary><div class="lgp">${slugs.map(([sl, nm]) => `<a class="${cur === sl ? 'on' : ''}" href="${base}/${esc(sl)}">${li(sl)}<span style="overflow:hidden;text-overflow:ellipsis">${esc(nm)}</span></a>`).join('')}</div></details>` : ''}</div>`
  }
  const lgList = () => { const rows = db.prepare("SELECT slug, MAX(league) league, MAX(country) country, COUNT(*) n FROM match_archive WHERE slug != '' AND sport = 'futbol' GROUP BY slug").all(), by = new Map(rows.map(r => [r.slug, r])); const top = TOPORDER.filter(x => by.has(x)), rest = rows.filter(r => !TOPORDER.includes(r.slug)).sort((a, b) => b.n - a.n).map(r => r.slug); return [...top, ...rest].slice(0, 60).map(sl => [sl, lgName(by.get(sl))]) }
  async function standingsPage(slug) {
    const L = lgList(); if (!slug) slug = L[0]?.[0]
    if (slug && !L.some(x => x[0] === slug)) return null
    let inner = '<div class="lg"><div class="empty">Todavía no hay ligas con partidos guardados.</div></div>', nm = 'Clasificaciones'
    if (slug) { const rows = db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE slug = ? ORDER BY kickoff DESC LIMIT 400').all(slug), t = await tablaDe(slug, rows, 5000).catch(() => null); nm = lgName(rows[0]); inner = t ? t.groups.map(g => stTable(slug, g)).join('') + (t.calc ? '<div class="sub">Tabla calculada con los partidos guardados (no es la oficial).</div>' : '') : '<div class="lg"><div class="empty">La tabla de esta liga no está disponible en este momento.</div></div>'; inner += `<div class="sub" style="margin-top:8px"><a href="/liga/${esc(slug)}">Resultados, goleadores y estadísticas de ${esc(nm)} ›</a></div>` }
    const body = `<style>@media(max-width:900px){.stp .lgx{overflow:hidden}.stp .tb{table-layout:fixed;width:100%;font-size:12px}.stp .tb th:last-child,.stp .tb td:last-child{display:none}.stp .tb th,.stp .tb td{padding-left:4px;padding-right:4px}.stp .tb th:nth-child(1),.stp .tb td:nth-child(1){width:30px}.stp .tb th:nth-child(n+3),.stp .tb td:nth-child(n+3){width:42px}.stp .tb td.tn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.stp .tb td.tn small{display:none}}</style><h1>Clasificaciones${slug ? ' · ' + esc(nm) : ''}</h1>${lgChips('/partidos/clasificaciones', slug, L, '')}<div class="stp">${inner}</div>`
    return { status: 200, cache: 600, html: shell({ title: `Clasificación ${nm}: tabla de posiciones`, desc: `Tabla de posiciones de ${nm}.`, path: '/partidos/clasificaciones' + (slug ? '/' + slug : ''), body, nav: 'l' }) }
  }
  function scorersPage(slug) {
    const L = lgList(); if (slug && !L.some(x => x[0] === slug)) return null
    const rows = slug ? db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE slug = ? ORDER BY kickoff DESC LIMIT 600').all(slug) : db.prepare('SELECT ' + COLS + " FROM match_archive WHERE sport = 'futbol' AND kickoff > ? ORDER BY kickoff DESC LIMIT 1500").all(now() - 60 * 864e5), sc = scorers(rows), nm = slug ? (L.find(x => x[0] === slug) || [])[1] : ''
    const body = `<h1>Goleadores${nm ? ' · ' + esc(nm) : ''}</h1><div class="sub">${slug ? 'Máximos goleadores de la liga' : 'Máximos goleadores de los últimos 60 días en todas las ligas'}</div>${lgChips('/partidos/goleadores', slug, L, 'Todas las ligas')}<div class="lg lgx"><style>.sctb .tb{table-layout:fixed;width:100%}.sctb .tb th:nth-child(1),.sctb .tb td:nth-child(1){width:34px}.sctb .tb th:nth-child(4),.sctb .tb td:nth-child(4),.sctb .tb th:nth-child(5),.sctb .tb td:nth-child(5){width:64px}.sctb .tb td{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}</style><h3>Goleadores</h3><div class="sctb">${sc.length ? scorersBox(sc, 50) : '<div class="empty">Todavía no hay goles guardados.</div>'}</div></div>`
    return { status: 200, cache: 600, html: shell({ title: `Goleadores${nm ? ' de ' + nm : ''}: máximos anotadores`, desc: 'Máximos goleadores del fútbol.', path: '/partidos/goleadores' + (slug ? '/' + slug : ''), body, nav: 'l' }) }
  }
  function leaguesPage() {
    warmLogos().catch(() => {})
    const rows = db.prepare("SELECT slug, MAX(league) league, MAX(country) country, COUNT(*) n, MAX(kickoff) k FROM match_archive WHERE slug != '' AND sport = 'futbol' GROUP BY slug").all()
    const reg = new Map()
    for (const r of rows) { const g = lgRegion(r.slug); if (!reg.has(g)) reg.set(g, []); reg.get(g).push({ ...r, name: lgName(r) }) }
    const ORDER = ['Selecciones', 'Europa', 'Sudamérica', 'Norte y Centroamérica', 'Torneos de clubes', 'Asia y Oceanía', 'África', 'Otras ligas']
    const body = `<h1>Ligas y torneos</h1><div class="sub">${rows.length} ligas con resultados guardados</div>${[...reg.entries()].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])).map(([g, ls]) => `<h2>${esc(g)}</h2><div class="rg">${ls.sort((a, b) => { const i = TOPORDER.indexOf(a.slug), j = TOPORDER.indexOf(b.slug); return (i < 0 ? 999 : i) - (j < 0 ? 999 : j) || a.name.localeCompare(b.name) }).map(l => `<a href="/liga/${esc(l.slug)}">${badge(l.slug, l.name)}<span><b>${esc(l.name)}</b><small>${l.n} partido${l.n === 1 ? '' : 's'}</small></span></a>`).join('')}</div>`).join('') || '<div class="lg"><div class="empty">Todavía no hay ligas guardadas.</div></div>'}`
    return { status: 200, cache: 600, html: shell({ title: 'Ligas y torneos de fútbol: tablas, goleadores y resultados', desc: 'Todas las ligas y torneos de fútbol con sus tablas de posiciones, goleadores y resultados.', path: '/ligas', body, nav: 'l', noindex: !rows.length }) }
  }

  // ---- otros deportes (ESPN): baloncesto, béisbol, hockey, fútbol americano, tenis y MMA ----
  // pide a ESPN; si el servidor principal rechaza (403/400/5xx) se intenta con site.web.api.espn.com
  const espnFetch = async (url, opt) => { let r = await fetch(url, opt); if (!r.ok && [400, 403, 429, 500, 502, 503].includes(r.status) && url.includes('//site.api.espn.com/')) { const r2 = await fetch(url.replace('//site.api.espn.com/', '//site.web.api.espn.com/'), opt).catch(() => null); if (r2 && r2.ok) r = r2 } return r }
  const logoU = x => /^https:\/\//.test(String(x || '')) ? String(x) : ''
  const insSp = db.prepare(`INSERT INTO match_archive (id, mkey, day, kickoff, status, league, slug, country, venue, city, home, away, hl, al, gh, ga, el, ev, updated, sport, info)
    VALUES (?,?,?,?,?,?,?,'',?,?,?,?,?,?,?,?,NULL,'[]',?,?,?)
    ON CONFLICT(mkey) DO UPDATE SET status = excluded.status, kickoff = excluded.kickoff, day = excluded.day, gh = excluded.gh, ga = excluded.ga, info = excluded.info,
      venue = CASE WHEN excluded.venue != '' THEN excluded.venue ELSE match_archive.venue END, hl = CASE WHEN excluded.hl != '' THEN excluded.hl ELSE match_archive.hl END,
      al = CASE WHEN excluded.al != '' THEN excluded.al ELSE match_archive.al END, updated = excluded.updated`)
  // convierte la respuesta de ESPN en partidos de 2 contendientes (equipos, tenistas o peleadores); lo que no tiene 2 (carreras, golf) se omite
  function parseSport(key, spSlug, lgSlug, lgEs, d) {
    const out = [], lg = d?.leagues?.[0]
    const lgLogo = (lg?.logos || []).find(x => (x.rel || []).includes('default'))?.href || lg?.logos?.[0]?.href
    if (/^https:\/\/[a-z0-9.-]*espncdn\.com\//i.test(lgLogo || '') && LOGOS.get(spSlug + '/' + lgSlug) !== lgLogo) { LOGOS.set(spSlug + '/' + lgSlug, lgLogo); try { db.prepare('INSERT OR REPLACE INTO match_logos (slug, url) VALUES (?, ?)').run(spSlug + '/' + lgSlug, lgLogo) } catch { /* nada */ } }
    for (const e of d?.events || []) {
      const comps = (e.competitions && e.competitions.length) ? e.competitions : (e.groupings || []).flatMap(g => g.competitions || [])
      for (const c of comps) {
        const cs = c.competitors || []; if (cs.length !== 2) continue
        const h = cs.find(x => x.homeAway === 'home') || cs[0], a = cs.find(x => x.homeAway === 'away') || cs[1]
        const nm = x => String(x.team?.displayName || x.athlete?.displayName || x.roster?.displayName || x.team?.name || '').slice(0, 80); if (!nm(h) || !nm(a)) continue   // dobles de tenis: la pareja viene en roster
        const type = (c.status || e.status)?.type || {}, state = type.state, tname = String(type.name || '')
        const status = /postponed|cancel|suspend|forfeit/i.test(tname) ? 'PST' : state === 'in' ? 'LIVE' : state === 'post' ? 'FT' : 'NS'
        const ko = Date.parse(c.date || c.startDate || e.date); const cid = Number(c.id || e.id); if (!ko || !Number.isFinite(cid)) continue
        let gh = Number.isFinite(+h.score) && h.score !== '' && h.score != null ? +h.score : null, ga = Number.isFinite(+a.score) && a.score !== '' && a.score != null ? +a.score : null, info = ''
        if (spSlug === 'tennis') {
          const ls = (x, i) => +(x.linescores?.[i]?.value ?? NaN), n = Math.max(h.linescores?.length || 0, a.linescores?.length || 0); let sh = 0, sa = 0; const sets = []
          for (let i = 0; i < n; i++) { const x = ls(h, i), y = ls(a, i); if (Number.isNaN(x) || Number.isNaN(y)) continue; sets.push(x + '-' + y); if (x > y) sh++; else if (y > x) sa++ }
          if (n) { gh = sh; ga = sa }
          if (status === 'FT') info = sets.join('  ')
        } else if (spSlug === 'mma' && status === 'FT') { const w = h.winner ? nm(h) : a.winner ? nm(a) : ''; info = w ? 'Ganador: ' + w : ''; gh = null; ga = null }
        if (status === 'LIVE') info = String(type.shortDetail || type.detail || '').slice(0, 24)
        out.push({ id: -(5e9 + cid), mkey: spSlug + '/' + lgSlug + '|' + cid, day: dayOf(ko), ko, status, lgEs, slug: spSlug + '/' + lgSlug, venue: String(c.venue?.fullName || e.venue?.displayName || '').slice(0, 120), city: String(c.venue?.address?.city || '').slice(0, 60), home: nm(h), away: nm(a), hl: logoU(h.team?.logo || h.athlete?.flag?.href || h.roster?.athletes?.[0]?.flag?.href), al: logoU(a.team?.logo || a.athlete?.flag?.href || a.roster?.athletes?.[0]?.flag?.href), gh, ga, key, info })
      }
    }
    return out
  }
  // avisos en vivo de los otros deportes (inicio, entretiempo, final y goles de hockey): llegan al mapa y al portal con pitido y voz
  function announceSport(o, old) {
    if (!broadcast) return
    const base = { type: 'matchev', imp: 1, h: o.home, a: o.away, gh: o.gh ?? 0, ga: o.ga ?? 0, sport: o.key, min: null, logo: '' }
    if (old.status === 'NS' && o.status === 'LIVE') broadcast({ ...base, kind: 'start' })
    else if (old.status === 'LIVE' && o.status === 'FT') broadcast({ ...base, kind: 'end' })
    else if (o.status === 'LIVE' && /half/i.test(o.info) && !/half/i.test(old.info || '')) broadcast({ ...base, kind: 'ht' })
    if (o.key === 'hockey' && o.status === 'LIVE') for (const [side, team] of [['gh', o.home], ['ga', o.away]]) if ((o[side] ?? 0) > (old[side] ?? 0)) broadcast({ ...base, kind: 'goal', team })
  }
  let sportSync = false
  const emptyUntil = new Map(), qOldSp = db.prepare('SELECT status, gh, ga, info FROM match_archive WHERE mkey = ?')
  async function syncSports(dates, wideRun = false) {
    if (sportSync || S().partidosOn === false || S().partidosSports === false) return 0
    sportSync = true; let n = 0
    try {
      for (const [key, cfg] of Object.entries(SP)) for (const [spSlug, lgSlug, lgEs] of cfg.lg) {
        const lk = spSlug + '/' + lgSlug; if (!wideRun && (emptyUntil.get(lk) || 0) > now()) continue   // sin partidos en la última vuelta: se vuelve a mirar en 30 minutos
        let got = 0
        for (const dt of dates) {
        try {
          const r = await espnFetch(`https://site.api.espn.com/apis/site/v2/sports/${spSlug}/${lgSlug}/scoreboard?dates=${dt}&limit=300`, { headers: { 'User-Agent': 'Mozilla/5.0 (resultados deportivos)' }, signal: AbortSignal.timeout(8000) })
          if (!r.ok) continue
          for (const o of parseSport(key, spSlug, lgSlug, lgEs, await r.json())) { const old = qOldSp.get(o.mkey); got++; insSp.run(o.id, o.mkey, o.day, o.ko, o.status, o.lgEs, o.slug, o.venue, o.city, o.home, o.away, o.hl, o.al, o.gh, o.ga, now(), o.key, o.info); n++; pushScore(o.id, old, o.gh, o.ga, o.status, null); if (old) { try { announceSport(o, old) } catch { /* el aviso es un extra */ } } }
        } catch { /* esta liga se intenta en el próximo ciclo */ }
        }
        if (!wideRun) { if (got) emptyUntil.delete(lk); else emptyUntil.set(lk, now() + 30 * 60e3) } else emptyUntil.delete(lk)
      }
    } finally { sportSync = false }
    return n
  }
  const near = () => [...new Set([ESPN.ymd(now() - 12 * 3600e3), ESPN.ymd(now()), ESPN.ymd(now() + 12 * 3600e3)])]
  const wide = () => { const o = []; for (let i = -3; i <= 4; i++) o.push(ESPN.ymd(now() + i * 864e5)); return o }
  setTimeout(() => syncSports(wide(), true).catch(() => {}), 70e3).unref()
  // ritmo según lo que pasa: con partidos en juego o por empezar se mira cada 2 min; sin ellos, cada 10 min (antes siempre cada 4)
  let nearAt = 0
  const qSoon = db.prepare('SELECT 1 FROM match_archive WHERE kickoff BETWEEN ? AND ? AND status NOT IN (' + [...LIVE, ...DONE].map(() => '?').join(',') + ') LIMIT 1')
  setInterval(() => { try {
    const busy = hasLive() || qSoon.get(now() - 3 * 3600e3, now() + 25 * 60e3, ...LIVE, ...DONE)
    if (now() - nearAt < (busy ? 110e3 : 590e3)) return
    nearAt = now(); syncSports(near()).catch(() => {})
  } catch { /* se reintenta en el próximo minuto */ } }, 60e3).unref()
  setInterval(() => syncSports(wide(), true).catch(() => {}), 6 * 3600e3).unref()

  async function sportPage(key, day, isToday) {
    if (REFON()) return dayPage(day, isToday, true, false, null, key)
    const cfg = SP[key], base = '/partidos/' + key
    const rows = db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE sport = ? AND day = ? ORDER BY kickoff, id').all(key, day)
    const nLive = rows.filter(isLive).length, nFin = rows.filter(isDone).length, nNx = rows.length - nLive - nFin, gs = groups(rows), live = rows.filter(isLive)
    const upc = rows.filter(r => !isLive(r) && !isDone(r)).slice(0, 10)
    const body = `<div class="hrow"><h1>${isToday ? 'Resultados de ' + esc(cfg.es.toLowerCase()) + ' de hoy' : esc(cfg.es) + ': resultados del ' + esc(longDay(day))}</h1><span class="sub">${esc(longDay(day))} · ${rows.length} partido${rows.length === 1 ? '' : 's'}</span></div>
<div id="live-wrap">${live.length ? `<section class="livebox"><h2><i></i>En vivo ahora · ${live.length}<a class="more" href="#lista">Ver todos ↓</a></h2><div class="lw"><button class="sl l" type="button" data-slide="-1" aria-label="Anteriores">‹</button><div class="lcs">${live.slice(0, 30).map(r => liveCard(r)).join('')}</div><button class="sl r" type="button" data-slide="1" aria-label="Siguientes">›</button></div></section>` : ''}
</div>
<input class="f" type="radio" name="f" id="f-all" checked><input class="f" type="radio" name="f" id="f-live"><input class="f" type="radio" name="f" id="f-fin"><input class="f" type="radio" name="f" id="f-nxt">
<div class="bar2">${dayNav(day, base)}<span class="grp"><label for="f-all">Todos ${rows.length}</label><label class="lvl" for="f-live">En vivo <b>${nLive}</b></label><label for="f-fin">Finalizados ${nFin}</label><label for="f-nxt">Próximos ${nNx}</label></span><span class="rt grp"><button type="button" data-expand="all">Abrir todo</button><button type="button" data-expand="none">Cerrar todo</button></span></div>
${rows.length ? chipsBar(gs) : ''}
<div class="g2" id="lista"><main>${rows.length ? gs.map(g => leagueBlock(g, true, true)).join('') : `<div class="lg"><div class="empty">No hay partidos de ${esc(cfg.es.toLowerCase())} guardados para este día.</div></div>`}</main>
<aside class="side"><div class="box"><h4>Próximos</h4><div class="rp" style="display:block">${upc.length ? upc.map(nxL).join('') : '<div class="empty">No hay más partidos por jugar.</div>'}</div></div><div class="box"><h4>Compartir página</h4><div style="padding:6px 10px">${shareBar(isToday ? base : base + '/' + day, cfg.es + ': resultados ' + (isToday ? 'de hoy' : 'del ' + longDay(day)), null)}</div></div></aside></div>`
    return { status: 200, cache: isToday ? 30 : 600, html: shell({ title: isToday ? `Resultados de ${cfg.es.toLowerCase()} de hoy: marcadores en vivo` : `${cfg.es}: resultados del ${longDay(day)}`, desc: `Marcadores en vivo y resultados de ${cfg.es.toLowerCase()} (${cfg.lg.map(x => x[2]).join(', ')}) del ${longDay(day)}.`, path: isToday ? base : base + '/' + day, body, nav: 'p', live: isToday, sp: key, noindex: !rows.length, kw: [cfg.es, ...cfg.lg.map(x => x[2]), 'resultados de ' + cfg.es.toLowerCase()] }) }
  }
  // canchas de cada deporte (SVG sencillo) y lugar de cada titular según su posición
  const COURT = {
    baloncesto: { bg: '#b9833f', svg: '<rect x="3" y="3" width="94" height="124" fill="none" stroke="#fff" stroke-width="1"/><line x1="3" y1="65" x2="97" y2="65" stroke="#fff"/><circle cx="50" cy="65" r="9" fill="none" stroke="#fff"/><rect x="33" y="3" width="34" height="26" fill="none" stroke="#fff"/><path d="M20 3v14a30 30 0 0 0 60 0V3" fill="none" stroke="#fff"/><rect x="33" y="101" width="34" height="26" fill="none" stroke="#fff"/><path d="M20 127v-14a30 30 0 0 1 60 0v14" fill="none" stroke="#fff"/>', pos: { PG: [50, 78], SG: [80, 64], SF: [20, 64], PF: [66, 40], C: [50, 22], G: [50, 78], F: [26, 52] }, slots: [[50, 82], [80, 64], [20, 64], [66, 40], [34, 40]] },
    hockey: { bg: '#dbeaf4', svg: '<rect x="3" y="3" width="94" height="124" rx="22" fill="none" stroke="#c0392b" stroke-width="1.2"/><line x1="3" y1="65" x2="97" y2="65" stroke="#c0392b" stroke-width="1.5"/><circle cx="50" cy="65" r="9" fill="none" stroke="#2980b9"/><line x1="3" y1="40" x2="97" y2="40" stroke="#2980b9"/><line x1="3" y1="90" x2="97" y2="90" stroke="#2980b9"/><rect x="42" y="8" width="16" height="6" fill="none" stroke="#c0392b"/><rect x="42" y="116" width="16" height="6" fill="none" stroke="#c0392b"/>', pos: { G: [50, 90], D: [34, 68], C: [50, 46], LW: [26, 28], RW: [74, 28], W: [30, 30] }, slots: [[50, 92], [34, 70], [66, 70], [50, 48], [28, 30], [72, 30]] },
    beisbol: { bg: '#3d8b4a', svg: '<path d="M50 118 8 62 50 8l42 54Z" fill="#b8884f" opacity=".55"/><path d="M50 118 8 62 50 8l42 54Z" fill="none" stroke="#fff"/><path d="M50 108 20 64 50 22l30 42Z" fill="#3d8b4a" stroke="#fff"/><rect x="47" y="104" width="6" height="6" fill="#fff"/>', pos: { P: [50, 68], C: [50, 100], '1B': [74, 70], '2B': [62, 50], '3B': [26, 70], SS: [38, 50], LF: [18, 28], CF: [50, 16], RF: [82, 28], DH: [88, 96] }, slots: [] },
    nfl: { bg: '#2f7d3f', svg: '<rect x="3" y="3" width="94" height="124" fill="none" stroke="#fff"/>' + Array.from({ length: 9 }, (_, k) => `<line x1="3" y1="${3 + (k + 1) * 12.4}" x2="97" y2="${3 + (k + 1) * 12.4}" stroke="#fff" opacity=".6"/>`).join(''), pos: { QB: [50, 80], RB: [50, 96], WR: [14, 70], TE: [76, 70], OL: [50, 70], C: [50, 70], G: [40, 70], T: [62, 70] }, slots: [] },
    tenis: { bg: '#2e6fb0', svg: '<rect x="14" y="8" width="72" height="114" fill="#3f86c6" stroke="#fff"/><line x1="14" y1="65" x2="86" y2="65" stroke="#fff" stroke-width="1.6"/><rect x="26" y="8" width="48" height="114" fill="none" stroke="#fff"/><line x1="26" y1="36" x2="74" y2="36" stroke="#fff"/><line x1="26" y1="94" x2="74" y2="94" stroke="#fff"/><line x1="50" y1="36" x2="50" y2="94" stroke="#fff"/>', pos: {}, slots: [[50, 100], [50, 30]] },
    mma: { bg: '#23272d', svg: '<polygon points="30,8 70,8 92,30 92,100 70,122 30,122 8,100 8,30" fill="#31363d" stroke="#fff" opacity=".9"/><circle cx="50" cy="65" r="14" fill="none" stroke="#ef4444" stroke-width="1.2"/>', pos: {}, slots: [[50, 98], [50, 32]] }
  }
  const courtOf = (sport, players, flip) => {
    const c = COURT[sport]; if (!c) return ''
    const st = (players || []).filter(p => p.st); const pl = (st.length ? st : players || []).slice(0, sport === 'baloncesto' ? 5 : sport === 'hockey' ? 6 : sport === 'beisbol' ? 9 : sport === 'nfl' ? 11 : 2)
    const used = new Set(); let si = 0
    const dots = pl.map(p => {
      let xy = c.pos[String(p.pos).toUpperCase()]
      if (!xy || used.has(xy)) { xy = c.slots[si++ % Math.max(1, c.slots.length)] || [20 + (si * 17) % 60, 30 + (si * 23) % 60] }
      used.add(xy); const x = xy[0], y = flip ? 130 - xy[1] : xy[1]
      return `<div class="pp ${flip ? 'aw' : ''}" style="left:${x}%;top:${y / 1.3}%">${img(p.ph) ? `<b class="fc"><img src="${esc(img(p.ph))}" alt="" loading="lazy" onerror="this.remove()"><i>${esc(p.n || (p.name || '?')[0])}</i></b>` : `<b>${esc(p.n || (p.name || '?')[0])}</b>`}<span>${esc(String(p.name).split(' ').slice(-1)[0])}</span></div>`
    }).join('')
    return `<div class="pitch court" style="background:${c.bg}"><svg viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true">${c.svg}</svg>${dots}</div>`
  }
  async function sportMatchPage(r) {
    if (REFON()) return dayPage(r.day, r.day === dayOf(now()), true, false, r)
    r = withVenue(r)
    const cfg = SP[r.sport] || { es: 'Deporte' }, canonical = matchUrl(r), title = `${tn(r.home)} ${r.gh == null ? 'vs' : r.gh + ' - ' + r.ga} ${tn(r.away)}`
    const det = await detail(r).catch(() => null)
    const mdata = { h: tn(r.home), a: tn(r.away), hl: img(r.hl), al: img(r.al), gh: r.gh, ga: r.ga, st: r.status, el: null, info: infoEs(r.sport, r.info), ko: r.kickoff, league: lgName(r), venue: r.venue || '' }
    const big = (u, n) => img(u) ? `<img src="${esc(img(u))}" alt="" width="56" height="56" data-n="${esc(n || '')}">` : crest(n)
    const same = db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE slug = ? AND day = ? AND id != ? ORDER BY kickoff LIMIT 12').all(r.slug, r.day, r.id)
    const stats = (det?.stats || []).filter(x => x.h !== '' || x.a !== '').slice(0, 30).map(x => ({ ...x, label: LABEL_ES[x.l] || x.l }))
    const sv2 = x => { const n = parseFloat(String(x).replace('%', '').replace(',', '.')); return Number.isFinite(n) ? n : 0 }
    const bar2 = x => { const h = sv2(x.h), a = sv2(x.a), t = h + a, hp = t ? Math.round(h / t * 100) : 50; return `<div class="sb"><div class="r"><b>${esc(x.h)}</b><span>${esc(x.label)}</span><b>${esc(x.a)}</b></div><div class="bar"><span class="bh"><i class="h" style="width:${hp}%"></i></span><span class="ba"><i class="a" style="width:${100 - hp}%"></i></span></div></div>` }
    const pH = courtOf(r.sport, det?.lineups?.home?.players, false), pA = courtOf(r.sport, det?.lineups?.away?.players, false)
    const list = k => { const d = det?.lineups?.[k]; return d?.players?.length ? d.players.slice(0, 18).map(p => `<div class="pl2"><b>${esc(p.n)}</b><span>${esc(p.name)} <small>${esc(p.pos)}${p.st ? ' · titular' : ''}</small></span></div>`).join('') : '' }
    const hasPl = !!(det?.lineups?.home?.players?.length || det?.lineups?.away?.players?.length), singles = r.sport === 'tenis' || r.sport === 'mma'
    const phList = (d, k) => (d?.lineups?.[k]?.players || []).slice().sort((x, y) => (y.st ? 1 : 0) - (x.st ? 1 : 0)).map(p => p.ph).filter(Boolean).slice(0, 12)
    const spTitle = { baloncesto: 'Baloncesto', hockey: 'Hockey', nfl: 'Fútbol americano', tenis: 'Tenis', beisbol: 'Béisbol', mma: 'MMA' }[r.sport || '']
    const spStage = spTitle && isLive(r) ? `<section class="sp-stage sp-m" data-sp="${esc(r.sport)}" data-ph="${esc(JSON.stringify({ h: phList(det, 'home'), a: phList(det, 'away') }))}"><div class="sp-hd">${esc(spTitle)} · en vivo · ${esc(tn(r.home))} vs ${esc(tn(r.away))}</div><canvas class="sp-cv"></canvas><div class="sp-note">Animación ilustrativa · marcador y estado reales</div></section>` : ''
    const body = `<i id="mm" hidden data-h="${esc(r.home)}" data-a="${esc(r.away)}"${isDone(r) && now() - r.kickoff < 4 * 36e5 ? ' data-fin="1"' : ''}></i>${betSlot(r, 'betbox')}<div class="mh"><div class="mtb"><h1 class="mt">${esc(cfg.es)} · ${esc(lgName(r))} · ${esc(longDay(r.day))}${r.venue ? ' · ' + esc(r.venue) : ''}</h1>${shareBar(canonical, title, mdata, r.city, true)}</div>
<div class="mr"><div class="tm2">${big(r.hl, r.home)}<div class="nm" style="text-align:right">${esc(tn(r.home))}${det?.rec?.home ? `<div class="rec">${esc(det.rec.home)}</div>` : ''}<div><button type="button" class="fw1" data-s="1" data-follow="${esc(r.home)}" data-l="${esc(tn(r.home))}" aria-label="Seguir a ${esc(tn(r.home))}">☆ Seguir</button></div></div></div><div>${r.gh == null ? '<div class="vs">vs</div>' : `<div class="sc2">${esc(r.gh)} <span>-</span> ${esc(r.ga)}</div>`}<div class="st${isLive(r) ? ' lv' : ''}">${esc(isLive(r) ? 'EN VIVO · ' + stLabel(r) : isDone(r) ? 'FINALIZADO' : hhmm(r.kickoff))}</div></div><div class="tm2"><div class="nm">${esc(tn(r.away))}${det?.rec?.away ? `<div class="rec">${esc(det.rec.away)}</div>` : ''}<div><button type="button" class="fw1" data-s="1" data-follow="${esc(r.away)}" data-l="${esc(tn(r.away))}" aria-label="Seguir a ${esc(tn(r.away))}">☆ Seguir</button></div></div>${big(r.al, r.away)}</div></div>${r.info && isDone(r) ? `<div class="ms" style="grid-template-columns:1fr"><div style="text-align:center;justify-content:center">${esc(r.info)}</div></div>` : ''}</div>
${spStage}<div class="g3 mp"><aside class="lu"><input class="f" type="radio" name="pt" id="pt-h" checked><input class="f" type="radio" name="pt" id="pt-a"><div class="lg"><h3>${singles || !hasPl ? 'Cancha' : 'Titulares'}</h3>
${!hasPl && !singles ? `<div class="pt1">${courtOf(r.sport, [], false)}</div><div class="sub" style="padding:0 12px 10px">ESPN todavía no publicó los titulares.</div>` : singles ? `<div class="pt1">${courtOf(r.sport, [{ name: tn(r.home), n: '1', st: true }, { name: tn(r.away), n: '2', st: true }], false)}</div>` : `<div class="tabs"><label for="pt-h">${esc(tn(r.home))}</label><label for="pt-a">${esc(tn(r.away))}</label></div><div class="ph"><div class="pt1">${pH}</div>${list('home')}</div><div class="pa"><div class="pt1">${pA}</div>${list('away')}</div>`}</div></aside>
<main>${stats.length ? `<div class="lg"><h3>Estadísticas de equipo</h3><div class="sbh"><span>${esc(tn(r.home))}</span><span>${esc(tn(r.away))}</span></div>${stats.map(bar2).join('')}</div>` : `<div class="note">ESPN todavía no publicó estadísticas de este partido. Se llenan solas cuando las entregue.</div>`}
<div class="lg"><h3>Información</h3><div class="empty" style="text-align:left;color:var(--tx)">${esc(lgName(r))} · ${esc(cfg.es)}<br>${esc(longDay(r.day))} · ${esc(hhmm(r.kickoff))}${r.venue ? '<br>' + esc(r.venue) + (r.city ? ', ' + esc(r.city) : '') : ''}${det?.attendance ? '<br><span class="mu">Asistencia: ' + esc(det.attendance.toLocaleString('es-CO')) + '</span>' : ''}</div></div></main>
<aside class="side">${same.length ? `<div class="box"><h4>Más de ${esc(lgName(r))} hoy</h4>${same.map(x => `<a href="${esc(matchUrl(x))}"><span>${esc(tn(x.home))} ${x.gh == null ? 'vs' : x.gh + '–' + x.ga} ${esc(tn(x.away))}</span></a>`).join('')}</div>` : ''}<div class="box"><h4>Compartir</h4><div style="padding:6px 10px">${shareBar(canonical, title, mdata, r.city)}</div></div><div class="bt"><a class="pill" href="/partidos/${esc(r.sport)}">Todos los partidos de ${esc(cfg.es.toLowerCase())}</a></div></aside></div>`
    const mc = cardOf(r)
    return { status: 200, cache: isDone(r) ? 3600 : 30, canonical, html: shell({ live: isLive(r) || (!isDone(r) && r.kickoff - now() < 3600e3), og: mc.og, card: { id: mc.id, k: mc.k, t: mc.t, need: mc.need, m: mdata, city: r.city || '', link: '__HOST__' }, title: `${title}${isDone(r) ? ' · resultado final' : isLive(r) ? ' · en vivo' : ''}`, seoTitle: seoOf(r, false).t, desc: seoOf(r, false).d, path: canonical, body, nav: 'p', sp: r.sport, kw: [tn(r.home), tn(r.away), lgName(r), cfg.es], head: ldOf(r) }) }
  }


  // ---- enrutador: devuelve { status, html, cache } o null si la ruta no es de esta sección ----
  const notFound = (path, title, msg) => ({ status: 404, html: shell({ title, desc: '', path, body: `<h1>${esc(title)}</h1><p class="mu">${esc(msg)}</p><p><a class="pill" href="/partidos">Ver resultados de hoy</a></p>`, nav: 'p', noindex: true }) })
  // las páginas internas (ligas, liga, pronósticos, amigos) usan el MISMO marco y columna derecha de la portada; solo cambia el centro
  async function portInner(res, pathname) {
    const bi = res.html.indexOf('<!--pb-->'), bj = res.html.indexOf('<!--/pb-->')
    if (bi < 0 || bj < bi) return res.html
    const body = res.html.slice(bi + 9, bj)
    const P = (await dayPage(dayOf(now()), true, true)).html, i = P.indexOf('<div class="mn">'), j = P.indexOf('<div class="sdr">')
    if (i < 0 || j < i) return res.html
    const scoped = `<style>.inx{--bg:#06142e;--sf:#0f2547;--tx:#e8eef9;--mu:#9fb3d1;--ln:#ffffff24;--lk:#7dd3fc;--soft:#12305c;--sel:var(--ac2);--selx:#fff;--hl:#ffffff12;--sh:none;--r:3px;--lv:#e11d48;--win:#22d3ee;color:#e8eef9;${V2CSS.slice(0, 0)}}.inx{${CSS.replace(/@font-face\{[^}]*\}/g, '')}}</style>`
    let out = P.slice(0, i) + '<div class="mn">' + scoped + '<div class="inx">' + body + '</div></div>' + P.slice(j)
    out = out.replace('<a class="on" href="/partidos">Inicio</a>', '<a href="/partidos">Inicio</a>').replace('<a class="on" href="/partidos">', '<a href="/partidos">')
    const act = /^\/liga/.test(pathname) ? '/ligas' : /pronosticos/.test(pathname) ? '/partidos/pronosticos' : /amigos/.test(pathname) ? '/partidos/amigos' : ''
    if (act) out = out.replace(`<a href="${act}">`, `<a class="on" href="${act}">`)
    const grab = re => (re.exec(res.html) || [])[0]
    for (const re of [/<title>[\s\S]*?<\/title>/, /<meta name="description"[^>]*>/, /<link rel="canonical"[^>]*>/, /<meta property="og:title"[^>]*>/, /<meta property="og:description"[^>]*>/, /<meta property="og:url"[^>]*>/, /<meta name="robots"[^>]*>/, /<meta property="og:image"[^>]*>/, /<meta property="og:image:width"[^>]*>/, /<meta property="og:image:height"[^>]*>/, /<meta name="twitter:card"[^>]*>/, /<meta name="twitter:image"[^>]*>/, /<meta name="twitter:title"[^>]*>/, /<meta name="twitter:description"[^>]*>/]) { const g = grab(re); if (g) out = re.test(out) ? out.replace(re, () => g) : out.replace('</head>', () => g + '</head>') }
    // la tarjeta del partido (data-card) viaja en el <body> de la página del partido: sin ella no se genera la imagen para compartir
    { const dc = / data-card='[^']*'/.exec(res.html)?.[0]; if (dc) out = / data-card='[^']*'/.test(out) ? out.replace(/ data-card='[^']*'/, () => dc) : out.replace('<body', () => '<body' + dc) }
    return out
  }
  async function page(pathname) {
    const res = await page0(pathname)
    if (!res || res.status !== 200 || !REFON() || S().designOld === true || !/^\/(ligas\/?|liga\/[^/]+|partidos\/(pronosticos|amigos|resultados(\/[0-9a-z._-]+)*|calendario(\/[0-9-]+)?|(clasificaciones|goleadores)(\/[a-z0-9._-]+)?)\/?)$/.test(pathname)) return res
    try { return { ...res, html: await portInner(res, pathname) } } catch (e) { console.error('[portada interna]', e.message); return res }
  }
  async function page0(pathname) {
    if (S().partidosOn === false) return null
    let m
    if (pathname === '/partidos/todos' || pathname === '/partidos/todos/') return dayPage(dayOf(now()), true, true, true)
    if (pathname === '/partidos' || pathname === '/partidos/') return dayPage(dayOf(now()), true, true)
    if (pathname === '/partidos/futbol' || pathname === '/partidos/futbol/') return dayPage(dayOf(now()), true, REFON(), false, null, REFON() ? 'futbol' : '')
    if (pathname === '/ligas' || pathname === '/ligas/') return leaguesPage()
    { const mr = /^\/partidos\/resultados(?:\/(\d{4}-\d{2}-\d{2})(?:\/([a-z0-9._-]+))?)?\/?$/.exec(pathname); if (mr) return resultsPage(mr[1], mr[2]) }
    { const mc = /^\/partidos\/calendario(?:\/(\d{4}-\d{2}(?:-\d{2})?))?\/?$/.exec(pathname); if (mc) return calendarPage(mc[1]) }
    { const mq = /^\/partidos\/(clasificaciones|goleadores)(?:\/([a-z0-9._-]+))?\/?$/.exec(pathname); if (mq) return mq[1] === 'clasificaciones' ? standingsPage(mq[2]) : scorersPage(mq[2]) }
    if (pathname === '/partidos/clasico' || pathname === '/partidos/clasico/') return dayPage(dayOf(now()), true, true)
    if (pathname === '/partidos/vista-previa' || pathname === '/partidos/vista-previa/'){
      const t = now(), rows = db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE kickoff > ? AND kickoff < ? ORDER BY kickoff LIMIT 300').all(t - 14 * 3600e3, t + 30 * 3600e3)
      const D = { matches: rows.map(x => ({ id: x.id, sp: x.sport || 'futbol', slug: x.slug, lg: lgName(x), h: tn(x.home), a: tn(x.away), hl: img(x.hl), al: img(x.al), gh: x.gh ?? 0, ga: x.ga ?? 0, k: x.kickoff, live: LIVE.includes(x.status), done: DONE.includes(x.status), url: matchUrl(x), venue: x.venue || '' })), posts: [], rank: [], main: null, tabla: null, scor: [], cards: 0 }
      try { D.posts = db.prepare('SELECT title, image, city FROM posts ORDER BY created_at DESC LIMIT 3').all().map(p => ({ title: p.title, image: img(p.image), city: p.city })) } catch { /* sin posts */ }
      try { D.rank = PRED.top('week').slice(0, 5).map(r => ({ name: r.name, pts: r.pts })) } catch { /* sin ranking */ }
      try { D.cards = rows.reduce((n, r) => n + evOf(r).filter(e => e.type === 'Card').length, 0) } catch { /* sin eventos */ }
      try {
        const fut = rows.filter(r => (r.sport || 'futbol') === 'futbol' && !(r.status === 'NS' && r.kickoff > t + 6 * 3600e3)).sort((x, y) => (LIVE.includes(y.status) - LIVE.includes(x.status)) || ((LG[y.slug] ? 1 : 0) - (LG[x.slug] ? 1 : 0)))
        const getDet = id => { try { return JSON.parse(db.prepare('SELECT detail FROM match_archive WHERE id = ?').get(id)?.detail || 'null') } catch { return null } }
        for (const r of fut.slice(0, 25)) { const det = getDet(r.id), h = lpXI(det, 'home'); if (h.p.length === 11) { D.main = { id: r.id, h, a: lpXI(det, 'away') }; break } }
        if (!D.main && fut[0]) D.main = { id: fut[0].id, h: { p: [], f: '', s: [] }, a: { p: [], f: '', s: [] } }
        const fl = (D.main && rows.find(r => r.id === D.main.id)) || rows.find(r => LG[r.slug])
        const slug = (rows.find(r => LG[r.slug] && DONE.concat(LIVE).includes(r.status)) || fl || {}).slug
        if (slug) { const all = leagueRows(slug), tb = await tablaDe(slug, all, 2500); if (tb) D.tabla = { name: (LG[slug] && LG[slug][0]) || slug, rows: (tb.groups[0]?.rows || []).slice(0, 5).map(r => ({ team: tn(r.team), logo: r.logo || '', pj: r.pj, pts: r.pts })) }; D.scor = scorers(all).slice(0, 5).map(x => ({ p: x.p, team: tn(x.team), g: x.g })) }
      } catch { /* sin tabla */ }
      return { status: 200, cache: 0, html: require('./preview')(D, { name: S().siteName || 'WORBITA', leaguesOn: S().leaguesOn === true, preview: pathname.startsWith('/partidos/vista-previa') }) }
    }
    if (pathname === '/partidos/amigos' || pathname === '/partidos/amigos/') {
      if (S().leaguesOn !== true) return notFound(pathname, 'Ligas de amigos', 'Las ligas de amigos no están activas todavía.')
      const body = `<div class="hrow"><h1>🏆 Ligas de amigos</h1><span class="sub">Compite con tus amigos: gana quien más puntos sume con sus pronósticos</span></div><div class="box" style="padding:14px"><div id="lg-app"><div class="empty">Cargando…</div></div></div>`
      return { status: 200, cache: 0, html: shell({ title: 'Ligas de amigos: pronostica y compite', desc: 'Crea una liga con tus amigos, invítalos con un código y compite por quién pronostica mejor los partidos.', path: '/partidos/amigos', body, nav: 'a', kw: ['liga de amigos', 'quiniela con amigos'] }) }
    }
    if (pathname === '/partidos/pronosticos' || pathname === '/partidos/pronosticos/') return predPage()
    if ((m = /^\/partidos\/(baloncesto|beisbol|hockey|nfl|tenis|mma)(?:\/(\d{4}-\d{2}-\d{2}))?$/.exec(pathname))) {
      if (S().partidosSports === false) return null
      const day = m[2] || dayOf(now()); if (isNaN(Date.parse(day))) return notFound(pathname, 'Fecha no válida', 'Esa fecha no existe.')
      return sportPage(m[1], day, day === dayOf(now()))
    }
    if ((m = /^\/partidos\/(\d{4}-\d{2}-\d{2})$/.exec(pathname))) { if (isNaN(Date.parse(m[1]))) return notFound(pathname, 'Fecha no válida', 'Esa fecha no existe.'); return dayPage(m[1], m[1] === dayOf(now()), REFON()) }
    if ((m = /^\/partido\/([es])(\d+)(?:-[a-z0-9-]*)?$/.exec(pathname))) { const r = db.prepare('SELECT * FROM match_archive WHERE id = ?').get(m[1] === 'e' ? -m[2] : +m[2]); if (!r) { const g = db.prepare('SELECT slug, sport FROM match_gone WHERE id = ?').get(m[1] === 'e' ? -m[2] : +m[2]); if (g) return { status: 301, location: g.sport && g.sport !== 'futbol' ? '/partidos/' + g.sport : g.slug ? '/liga/' + g.slug : '/partidos/futbol' } } return r ? matchPage(r) : notFound(pathname, 'Partido no encontrado', 'Ese partido ya no está en el archivo.') }
    if ((m = /^\/liga\/([a-z0-9._-]{1,60})$/i.exec(pathname))) return (await leaguePage(m[1])) || notFound(pathname, 'Liga no encontrada', 'Todavía no hay partidos guardados de esa liga.')
    return null
  }
  // direcciones para el sitemap
  function sitemapUrls(origin) {
    if (S().partidosOn === false) return ''
    const u = [], add = (p, lm, ch) => u.push(`<url><loc>${origin}${esc(p)}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ''}${ch ? `<changefreq>${ch}</changefreq>` : ''}</url>`)
    add('/partidos', dayOf(now()), 'always'); add('/partidos/todos', dayOf(now()), 'always'); add('/partidos/futbol', dayOf(now()), 'always'); add('/ligas', dayOf(now()), 'daily')
    if (S().partidosSports !== false) for (const k of Object.keys(SP)) add('/partidos/' + k, dayOf(now()), 'hourly')
    for (let i = 1; i < 8; i++) { const d = dayOf(now() - i * 864e5); if (db.prepare('SELECT 1 FROM match_archive WHERE day = ? LIMIT 1').get(d)) add('/partidos/' + d, d) }
    for (const r of db.prepare("SELECT slug, MAX(kickoff) k FROM match_archive WHERE slug != '' AND sport = 'futbol' AND kickoff > ? GROUP BY slug ORDER BY k DESC LIMIT 400").all(now() - 14 * 864e5)) add('/liga/' + r.slug, dayOf(r.k), 'daily')
    for (const r of db.prepare('SELECT ' + COLS + ' FROM match_archive WHERE kickoff > ? ORDER BY kickoff DESC LIMIT 3000').all(now() - 30 * 864e5)) add(matchUrl(r), dayOf(r.updated))
    return u.join('')
  }
  const hasLive = () => !!db.prepare(`SELECT 1 FROM match_archive WHERE status IN (${LIVE.map(() => '?').join(',')}) AND kickoff > ? LIMIT 1`).get(...LIVE, now() - 5 * 3600e3)
  return { markShared, postMatch, goneInfo, PRED, save, hide, page, sitemapUrls, finalizeOld, purgeOld, dayOf, hasLive, syncSports, cardKey, cardTokOk, fillCandidates, fillSave, fillMark, photoCandidates, photoSave, fillSample, fillInfo, fillReset, cardPayloadById, css: () => CSS, build: BUILD }
}
