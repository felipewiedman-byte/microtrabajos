// Vista previa del rediseño del portal (/partidos/vista-previa): el diseño nuevo con los datos REALES de la web (partidos, noticias, ranking y ligas del usuario).
// No reemplaza ninguna página: es una página aparte para ver cómo quedaría. No se indexa.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const CSS = `:root{--bg:#070d17;--sf:#0e1726;--sf2:#121e31;--line:#1b2a42;--tx:#e8eef7;--mu:#8a9ab3;--ac:#19e07a;--red:#ff4d5e;--gold:#ffc83d}
*{box-sizing:border-box;margin:0;padding:0}body{background:var(--bg);color:var(--tx);font:14px/1.35 Inter,system-ui,Segoe UI,Arial,sans-serif}a{color:inherit;text-decoration:none}
.top{height:64px;display:flex;align-items:center;gap:22px;padding:0 24px;border-bottom:1px solid var(--line);background:#080f1b;position:sticky;top:0;z-index:5}
.logo{font-weight:900;font-style:italic;font-size:24px;letter-spacing:-1px;white-space:nowrap}.logo i{color:var(--ac);font-style:normal}
.nav{display:flex;gap:4px;flex:1;overflow-x:auto;scrollbar-width:none}.nav a{white-space:nowrap;padding:10px 12px;border-radius:10px;color:var(--mu);font-weight:600}.nav a.on{color:var(--ac);background:#0d2a1f}
.nav a.hot{background:linear-gradient(90deg,#ffb020,#ff7a18);color:#1a0f00;font-weight:800}.nav a.hot small{background:#1a0f00;color:var(--gold);border-radius:6px;padding:1px 6px;margin-left:6px;font-size:10px}
.srch{width:240px;height:38px;border-radius:12px;background:var(--sf);border:1px solid var(--line);color:var(--tx);padding:0 14px;font:inherit}
.wrap{display:grid;grid-template-columns:230px minmax(0,1fr) 330px;gap:16px;padding:16px 24px;max-width:1500px;margin:0 auto}
.box{background:var(--sf);border:1px solid var(--line);border-radius:16px;padding:14px;margin-bottom:14px}.box h4{font-size:12px;color:var(--mu);text-transform:uppercase;letter-spacing:.08em;margin-bottom:10px}
.sp{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;color:var(--mu);font-weight:600}.sp.on{background:#0d2a1f;color:var(--ac)}.sp b{margin-left:auto;font-size:12px;opacity:.7}
.amigos{background:linear-gradient(160deg,#124d34,#0b2a45);border:1px solid #1d6b4a;text-align:center;padding:18px 14px}.amigos .tr{font-size:40px}.amigos b{display:block;font-size:16px;margin:4px 0}.amigos p{color:#b9d3c6;font-size:12px;margin-bottom:10px}
.btn{display:inline-block;background:var(--ac);color:#04200f;font-weight:800;border-radius:10px;padding:9px 16px;font-size:13px;border:0;cursor:pointer}.btn.o{background:transparent;border:1px solid var(--ac);color:var(--ac)}
.hero{border-radius:16px;background:radial-gradient(circle at 80% 40%,#1c6f5a 0,#0a1c2a 55%,#070d17);padding:26px 30px;margin-bottom:14px;border:1px solid var(--line)}
.hero h1{font-size:30px;font-style:italic;font-weight:900;line-height:1.05}.hero h1 span{color:var(--ac)}.hero p{color:var(--mu);margin:8px 0 14px}
.chips{display:flex;gap:8px;margin:0 0 14px;flex-wrap:wrap}.chip{padding:8px 14px;border-radius:999px;background:var(--sf);border:1px solid var(--line);color:var(--mu);font-weight:700;font-size:13px;cursor:pointer}.chip.on{background:var(--ac);color:#04200f;border-color:var(--ac)}
.live{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}.lc{background:var(--sf);border:1px solid var(--line);border-radius:14px;padding:12px;display:block}.lc:hover{border-color:var(--ac)}
.lc .t{display:flex;justify-content:space-between;gap:6px;color:var(--mu);font-size:12px;margin-bottom:8px}.lc .t span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge{background:var(--red);color:#fff;border-radius:6px;padding:2px 7px;font-size:11px;font-weight:800;white-space:nowrap}.badge.g{background:#26354f;color:var(--mu)}
.tm2{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:700;margin:3px 0}.tm2 span:first-child{display:flex;align-items:center;gap:8px;min-width:0}.tm2 span:first-child em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tm2 b{font-size:18px}
.lg{width:26px;height:26px;border-radius:50%;object-fit:contain;background:#ffffff10;flex:none}.lgi{width:26px;height:26px;border-radius:50%;background:#1d4d8a;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;flex:none}
.main{background:linear-gradient(180deg,#0c2a3a,#08131f);border:1px solid var(--line);border-radius:16px;padding:18px;margin-bottom:14px;display:block}
.mt{display:flex;justify-content:space-between;color:var(--mu);font-size:12px;font-weight:700}.big{display:flex;align-items:center;justify-content:space-around;padding:14px 0}.big .tm{text-align:center;font-weight:900;font-size:20px;max-width:34%}
.big .lg,.big .lgi{width:72px;height:72px;font-size:22px;margin:0 auto 8px;display:flex}.big .sc{font-size:54px;font-weight:900;letter-spacing:6px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:14px}.li{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid var(--line)}.li:last-child{border:0}.li span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pr{display:flex;gap:4px}.pr b{background:var(--sf2);border:1px solid var(--line);border-radius:7px;padding:3px 9px;font-size:12px}
.news{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.nw{border-radius:12px;overflow:hidden;background:var(--sf2);display:block}.nw .im{height:100px;background:linear-gradient(135deg,#1c6f5a,#12304a) center/cover}.nw div+div{padding:8px 10px;font-weight:700;font-size:13px}
.sum{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.sum div{background:var(--sf2);border-radius:12px;padding:12px;text-align:center}.sum b{display:block;font-size:24px}.sum span{color:var(--mu);font-size:12px}
.liga{border:1px solid #1d6b4a;background:linear-gradient(170deg,#0f3b2a,#0c1a2c)}.liga .code{display:flex;align-items:center;justify-content:space-between;background:#07121c;border-radius:10px;padding:8px 12px;margin:8px 0}.liga .code b{letter-spacing:4px;font-size:18px;color:var(--gold)}
.pos{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #ffffff12}.pos i{font-style:normal;width:22px;color:var(--mu);font-weight:800}.pos em{margin-left:auto;font-style:normal;font-weight:900;color:var(--ac)}
.empty{color:var(--mu);font-size:13px;padding:6px 0}.foot{border-top:2px solid var(--ac);padding:22px 24px;color:var(--mu);font-size:13px;display:flex;gap:30px;flex-wrap:wrap;justify-content:space-between;background:#060b13}.foot a{color:var(--tx);margin-right:14px}
.pv{background:#2a2000;color:var(--gold);text-align:center;padding:6px;font-size:12px}
@media(max-width:1100px){.wrap{grid-template-columns:1fr}.live{grid-template-columns:repeat(2,1fr)}.cols,.news{grid-template-columns:1fr}.side{display:none}}`

const JS = `
const D = window.__D, $ = s => document.querySelector(s), e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const hm = t => new Date(t).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })
const dm = t => new Date(t).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' })
const crest = (u, n) => u ? '<img class="lg" src="' + e(u) + '" alt="" loading="lazy" onerror="this.outerHTML=&quot;<span class=lgi>' + e(String(n).slice(0, 2).toUpperCase()) + '</span>&quot;">' : '<span class="lgi">' + e(String(n).slice(0, 2).toUpperCase()) + '</span>'
const state = m => m.live ? '<span class="badge">EN VIVO</span>' : m.done ? '<span class="badge g">FINAL</span>' : '<span class="badge g">' + hm(m.k) + '</span>'
const score = (m, v) => m.live || m.done ? v : '–'
let sport = 'all', tab = 'live'
function lists() {
  const all = D.matches.filter(m => sport === 'all' || m.sp === sport)
  return { live: all.filter(m => m.live), today: all, next: all.filter(m => !m.live && !m.done).sort((a, b) => a.k - b.k), done: all.filter(m => m.done).sort((a, b) => b.k - a.k) }
}
function card(m) { return '<a class="lc" href="' + e(m.url) + '"><div class="t"><span>' + e(m.lg) + '</span>' + state(m) + '</div>' +
  '<div class="tm2"><span>' + crest(m.hl, m.h) + '<em>' + e(m.h) + '</em></span><b>' + score(m, m.gh) + '</b></div><div class="tm2"><span>' + crest(m.al, m.a) + '<em>' + e(m.a) + '</em></span><b>' + score(m, m.ga) + '</b></div></a>' }
function render() {
  const L = lists(), strip = tab === 'live' ? L.live : tab === 'next' ? L.next : tab === 'done' ? L.done : L.today
  $('#strip').innerHTML = strip.length ? strip.slice(0, 8).map(card).join('') : '<div class="empty" style="grid-column:1/-1">No hay partidos en esta vista ahora mismo.</div>'
  const main = L.live[0] || L.next[0] || L.done[0]
  $('#main').innerHTML = main ? '<a class="main" href="' + e(main.url) + '"><div class="mt"><span class="' + (main.live ? 'badge' : 'badge g') + '">' + (main.live ? 'EN VIVO' : main.done ? 'FINAL' : dm(main.k) + ' · ' + hm(main.k)) + '</span><span>' + e(main.lg) + (main.venue ? ' · ' + e(main.venue) : '') + '</span><span style="color:var(--ac)">Ver detalle →</span></div>' +
    '<div class="big"><div class="tm">' + crest(main.hl, main.h) + e(main.h) + '</div><div class="sc">' + (main.live || main.done ? main.gh + ' | ' + main.ga : 'VS') + '</div><div class="tm">' + crest(main.al, main.a) + e(main.a) + '</div></div></a>' : ''
  $('#live').innerHTML = L.live.length ? L.live.slice(0, 6).map(m => '<a class="li" href="' + e(m.url) + '"><span>' + e(m.lg) + ' · ' + e(m.h) + ' ' + m.gh + '-' + m.ga + ' ' + e(m.a) + '</span><span class="badge">EN VIVO</span></a>').join('') : '<div class="empty">No hay partidos en vivo ahora.</div>'
  $('#next').innerHTML = L.next.length ? L.next.slice(0, 6).map(m => '<a class="li" href="' + e(m.url) + '"><span>' + dm(m.k) + ' ' + hm(m.k) + ' · ' + e(m.h) + ' – ' + e(m.a) + '</span><span class="pr"><b>1</b><b>X</b><b>2</b></span></a>').join('') : '<div class="empty">No hay próximos partidos.</div>'
  $('#done').innerHTML = L.done.length ? L.done.slice(0, 6).map(m => '<a class="li" href="' + e(m.url) + '"><span>' + e(m.lg) + ' · ' + e(m.h) + ' ' + m.gh + '-' + m.ga + ' ' + e(m.a) + '</span><span class="badge g">FINAL</span></a>').join('') : '<div class="empty">Todavía no hay resultados hoy.</div>'
  const g = L.today.reduce((s, m) => s + (m.live || m.done ? (m.gh || 0) + (m.ga || 0) : 0), 0)
  $('#sum').innerHTML = [[L.today.length, 'Partidos'], [g, 'Goles'], [L.live.length, 'En vivo'], [L.done.length, 'Finalizados']].map(([n, l]) => '<div><b>' + n + '</b><span>' + l + '</span></div>').join('')
  document.querySelectorAll('[data-t]').forEach(c => c.classList.toggle('on', c.dataset.t === tab))
  document.querySelectorAll('[data-sp]').forEach(c => c.classList.toggle('on', c.dataset.sp === sport))
}
document.querySelectorAll('[data-t]').forEach(c => c.onclick = () => { tab = c.dataset.t; render() })
document.querySelectorAll('[data-sp]').forEach(c => c.onclick = ev => { ev.preventDefault(); sport = c.dataset.sp; render() })
$('#q').oninput = ev => { const q = ev.target.value.toLowerCase(); document.querySelectorAll('#strip .lc').forEach(c => { c.style.display = !q || c.textContent.toLowerCase().includes(q) ? '' : 'none' }) }
render()
// mis ligas de amigos (si hay sesión): la primera liga con su tabla real
;(async () => {
  const box = $('#liga')
  try {
    const r = await fetch('/api/ligas', { cache: 'no-store' }); if (r.status === 401) { box.innerHTML = '<h4 style="color:var(--gold)">🏆 Ligas de amigos</h4><p class="empty">Entra a tu cuenta para ver tus ligas y crear una.</p><a class="btn" href="/partidos/amigos">Jugar con amigos</a>'; return }
    const c = await r.json(); if (!c.on) { box.remove(); return }
    const l = c.leagues[0]
    if (!l) { box.innerHTML = '<h4 style="color:var(--gold)">🏆 Ligas de amigos</h4><p class="empty">Aún no estás en ninguna liga. Crea la tuya e invita con un código.</p><a class="btn" href="/partidos/amigos">Crear mi liga</a> <a class="btn o" href="/partidos/amigos">Duelo 1 vs 1</a>'; return }
    const d = await (await fetch('/api/ligas/' + l.id, { cache: 'no-store' })).json()
    box.innerHTML = '<h4 style="color:var(--gold)">🏆 Mi liga de amigos</h4><b style="font-size:18px">' + (d.duel ? '⚔️ ' : '') + e(d.name) + '</b><div class="empty">' + (d.fee ? 'Entrada ' + new Intl.NumberFormat('es-CO').format(d.fee) : 'Gratis') + '</div><div class="code"><span class="empty">Código</span><b>' + e(d.code) + '</b></div>' +
      d.standings.slice(0, 5).map((s, i) => '<div class="pos"><i>' + (i + 1) + '</i>' + e(s.name) + '<em>' + s.pts + ' pts</em></div>').join('') +
      (d.fee ? '<div class="empty" style="margin-top:8px">Bote actual</div><div style="font-size:24px;font-weight:900;color:var(--ac)">$ ' + new Intl.NumberFormat('es-CO').format(d.pot.prize) + '</div>' : '') +
      '<div style="margin-top:10px"><a class="btn" href="/partidos/amigos#liga-' + d.id + '">Abrir mi liga</a></div>'
  } catch { box.remove() }
})()
`

module.exports = function preview(D, { name = 'WORBITA', leaguesOn = false } = {}) {
  const sports = [['all', 'Todos'], ['futbol', 'Fútbol'], ['baloncesto', 'Baloncesto'], ['beisbol', 'Béisbol'], ['hockey', 'Hockey'], ['nfl', 'Fútbol americano'], ['tenis', 'Tenis'], ['mma', 'MMA']]
  const cnt = k => k === 'all' ? D.matches.length : D.matches.filter(m => m.sp === k).length
  const json = JSON.stringify(D).replace(/</g, '\\u003c')
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Vista previa del rediseño · ${esc(name)}</title><style>${CSS}</style></head><body>
<div class="pv">Vista previa del rediseño con datos reales. La web actual no ha cambiado: <a href="/partidos" style="text-decoration:underline">volver a /partidos</a></div>
<div class="top"><a class="logo" href="/partidos">${esc(String(name).toUpperCase())}</a>
<nav class="nav"><a class="on" href="/partidos/vista-previa">Inicio</a><a href="/partidos/futbol">Fútbol</a><a href="/partidos/baloncesto">Baloncesto</a><a href="/partidos/beisbol">Béisbol</a><a href="/partidos/hockey">Hockey</a><a href="/partidos/tenis">Tenis</a><a href="/partidos/pronosticos">Pronósticos</a>${leaguesOn ? '<a class="hot" href="/partidos/amigos">🏆 Ligas de amigos<small>NUEVO</small></a>' : ''}<a href="/ligas">Ligas</a><a href="/">Mapa</a></nav>
<input id="q" class="srch" type="search" placeholder="Buscar partidos o equipos…" aria-label="Buscar"></div>
<div class="wrap">
<aside class="side"><div class="box"><h4>Deportes</h4>${sports.map(([k, l]) => `<a class="sp${k === 'all' ? ' on' : ''}" href="#" data-sp="${k}">${esc(l)}<b>${cnt(k)}</b></a>`).join('')}</div>
${leaguesOn ? '<div class="box amigos"><div class="tr">🏆</div><b>Ligas de amigos</b><p>Crea tu liga, invita con un código y compite. También duelos 1 contra 1.</p><a class="btn" href="/partidos/amigos">Crear mi liga</a></div>' : ''}</aside>
<section>
<div class="hero"><h1>TODOS LOS PARTIDOS,<br><span>EN UN SOLO LUGAR</span></h1><p>Resultados en vivo, pronósticos y ligas con tus amigos</p><a class="btn" href="/partidos/futbol">Ver partidos →</a></div>
<div class="chips"><span class="chip on" data-t="live">● EN VIVO</span><span class="chip" data-t="today">HOY</span><span class="chip" data-t="next">PRÓXIMOS</span><span class="chip" data-t="done">FINALIZADOS</span></div>
<div class="live" id="strip"></div><div id="main"></div>
<div class="cols"><div class="box"><h4>Partidos en vivo</h4><div id="live"></div></div><div class="box"><h4>Próximos · pronostica y suma</h4><div id="next"></div></div></div>
<div class="cols"><div class="box"><h4>Resultados recientes</h4><div id="done"></div></div><div class="box"><h4>Resumen del día</h4><div class="sum" id="sum"></div></div></div>
${D.posts.length ? `<div class="box"><h4>Lo más reciente en ${esc(name)}</h4><div class="news">${D.posts.map(p => `<a class="nw" href="/"><div class="im"${p.image ? ` style="background-image:url('${esc(p.image)}')"` : ''}></div><div>${esc(p.title)}<div class="empty">${esc(p.city || '')}</div></div></a>`).join('')}</div></div>` : ''}
</section>
<aside><div class="box liga" id="liga"><div class="empty">Cargando tus ligas…</div></div>
<div class="box"><h4>Ranking semanal de pronósticos</h4>${D.rank.length ? D.rank.map((r, i) => `<div class="pos"><i>${i + 1}</i>${esc(r.name)}<em>${r.pts}</em></div>`).join('') : '<div class="empty">Todavía nadie suma puntos esta semana. ¡Sé el primero!</div>'}<div style="margin-top:10px"><a class="btn o" href="/partidos/pronosticos">Pronosticar</a></div></div></aside>
</div>
<div class="foot"><span>${esc(name)} · Resultados, tablas y estadísticas. Datos de ESPN.</span><span><a href="/partidos">Resultados</a><a href="/ligas">Ligas</a><a href="/partidos/pronosticos">Pronósticos</a><a href="/terminos">Términos</a><a href="/privacidad">Privacidad</a></span></div>
<script>window.__D=${json}</script><script>${JS}</script></body></html>`
}
