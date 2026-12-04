// Vista previa del rediseño (/partidos/vista-previa): sigue el diseño de referencia del dueño, con los datos REALES de la web. No se indexa.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const IC = {
  futbol: '<circle cx="12" cy="12" r="9"/><path d="M12 8l3 2.2-1.2 3.6h-3.6L9 10.2z"/><path d="M12 3v5M15 10.2l5-1.6M13.8 13.8l3 4M10.2 13.8l-3 4M9 10.2L4 8.6"/>',
  baloncesto: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8"/>',
  beisbol: '<circle cx="12" cy="12" r="9"/><path d="M6 5c2.5 2.5 2.5 11.5 0 14M18 5c-2.5 2.5-2.5 11.5 0 14"/>',
  hockey: '<path d="M6 3l8 14h5v2h-7L4 4z"/><ellipse cx="7" cy="20" rx="3" ry="1.2"/>',
  nfl: '<ellipse cx="12" cy="12" rx="9.5" ry="5.5" transform="rotate(-35 12 12)"/><path d="M9.5 12h5M10.8 10.4v3.2M13.2 10.4v3.2"/>',
  tenis: '<circle cx="12" cy="12" r="9"/><path d="M5.5 5.5c4 3 4 10 0 13M18.5 5.5c-4 3-4 10 0 13"/>',
  mma: '<path d="M7 11V6a3 3 0 016 0v1h2a3 3 0 013 3v4a6 6 0 01-6 6h-2a3 3 0 01-3-3z"/><path d="M7 14h8"/>',
  trofeo: '<path d="M8 4h8v5a4 4 0 01-8 0zM8 6H5v1a3 3 0 003 3M16 6h3v1a3 3 0 01-3 3M12 13v4M8 20h8M10 17h4"/>',
  campana: '<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0"/>',
  usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>',
  calendario: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  estrella: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.2 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  tarjeta: '<rect x="7" y="4" width="10" height="16" rx="2"/>',
  vivo: '<circle cx="12" cy="12" r="4"/><path d="M5 5a10 10 0 000 14M19 5a10 10 0 010 14"/>',
  flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
}
const ic = (n, z = 16) => `<svg class="ic" width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[n] || ''}</svg>`

const CSS = `:root{--bg:#050c14;--sf:#0a1624;--sf2:#0e1d2f;--line:#16283d;--tx:#eaf1f9;--mu:#8da0b8;--ac:#1fe07a;--red:#ff3b4e;--gold:#ffc83d}
*{box-sizing:border-box;margin:0;padding:0}body{background:var(--bg);color:var(--tx);font:13px/1.35 Inter,system-ui,Segoe UI,Arial,sans-serif}a{color:inherit;text-decoration:none}
.top{height:54px;display:flex;align-items:center;gap:18px;padding:0 18px;background:#050c14;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:9}
.logo{font-weight:900;font-style:italic;font-size:23px;letter-spacing:-1px}
.nav{display:flex;gap:2px;flex:1;overflow-x:auto;scrollbar-width:none}.nav a{white-space:nowrap;padding:8px 11px;border-radius:8px;color:#c7d3e2;font-weight:600}.nav a.on{color:var(--ac);border-bottom:2px solid var(--ac);border-radius:0}
.nav a.hot{color:#1a0f00;background:linear-gradient(90deg,#ffb020,#ff7a18);font-weight:800;border-radius:8px}.nav a.hot small{background:#1a0f00;color:var(--gold);border-radius:5px;padding:1px 5px;margin-left:5px;font-size:9px}
.srch{width:230px;height:32px;border-radius:16px;background:var(--sf);border:1px solid var(--line);color:var(--tx);padding:0 14px;font:inherit;font-size:12px}
.ic{vertical-align:-3px;flex:none}.icb{width:30px;height:30px;border-radius:50%;background:var(--sf);display:flex;align-items:center;justify-content:center}
.wrap{display:grid;grid-template-columns:150px minmax(0,1fr);gap:0}
.side{background:#07101b;border-right:1px solid var(--line);padding:10px 8px;min-height:calc(100vh - 54px)}
.sh{display:flex;align-items:center;gap:8px;font-weight:800;color:var(--ac);padding:8px;background:#0a2a1d;border-radius:8px;margin-bottom:6px}.sh2{color:var(--gold);background:#2a2208}
.sp{display:flex;align-items:center;gap:8px;padding:7px 8px;color:#c7d3e2;font-weight:600;border-radius:6px}.sp:hover{background:#0e1d2f}.sp .d{width:16px;height:16px;border-radius:50%;background:#2c3c52;flex:none;font-size:10px;display:flex;align-items:center;justify-content:center}
.promo{margin-top:14px;border:1px solid #6b5416;border-radius:10px;background:linear-gradient(160deg,#2a2208,#0a1624);text-align:center;padding:12px 6px}.promo .tr{font-size:34px}.promo b{display:block;font-size:12px;margin:4px 0 8px}
.btn{display:inline-block;background:var(--ac);color:#04200f;font-weight:800;border-radius:8px;padding:7px 14px;font-size:12px;border:0;cursor:pointer}
.cont{padding:0 10px 14px;min-width:0}
.hero{height:112px;margin:0 -10px 10px;background:radial-gradient(ellipse at 78% 40%,#e9f3ff 0,#9ec6e8 6%,#1f6a55 22%,#0b2f3a 52%,#050c14),repeating-linear-gradient(90deg,#0a3a2c 0 40px,#0c4331 40px 80px);display:flex;align-items:center;padding:0 20px;position:relative;overflow:hidden}
.hero .ball{position:absolute;right:12%;top:50%;transform:translateY(-50%);color:#e9f3ff;opacity:.9}
.hero .lg1{font-weight:900;font-style:italic;font-size:34px;letter-spacing:-1px}.hero h1{font-size:19px;font-weight:900;line-height:1.1;margin-top:2px;max-width:300px}
.bar{display:flex;align-items:center;gap:10px;margin-bottom:8px;font-weight:700}.bar .sp2{flex:1}.bar a{color:var(--ac)}
.bar .ar{width:24px;height:24px;border-radius:50%;background:var(--sf);display:flex;align-items:center;justify-content:center;color:var(--mu);cursor:pointer}
.sec{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800;margin:10px 0 7px}.sec .pill{background:var(--ac);color:#04200f;border-radius:6px;padding:2px 8px;font-size:11px}
.row{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(230px,260px);gap:8px;overflow-x:auto;scrollbar-width:none}
.lc{background:var(--sf);border:1px solid var(--line);border-radius:10px;padding:9px 10px;display:block}.lc:hover{border-color:var(--ac)}
.lc .t{display:flex;justify-content:space-between;color:var(--mu);font-size:11px;margin-bottom:6px;gap:6px}.lc .t span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lc .t b{color:var(--ac)}
.tm2{display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:700;margin:3px 0}.tm2 span{display:flex;align-items:center;gap:7px;min-width:0}.tm2 em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tm2 b{font-size:15px}
.lc .m{color:var(--ac);font-weight:800;font-size:11px;margin-top:5px;display:block}.lc .m.f{color:var(--mu)}
.lg{width:24px;height:24px;border-radius:50%;object-fit:contain;flex:none}.lgi{width:24px;height:24px;border-radius:50%;background:#1d4d8a;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:9px;font-weight:900;flex:none}
.fl{display:flex;align-items:center;gap:6px;margin:8px 0}.fl .sp2{flex:1}.chip{padding:5px 12px;border-radius:7px;background:var(--sf);border:1px solid var(--line);color:#c7d3e2;font-weight:700;font-size:12px;cursor:pointer}.chip.on{background:var(--ac);color:#04200f;border-color:var(--ac)}
.sports{display:flex;gap:4px;background:var(--sf);border:1px solid var(--line);border-radius:10px;padding:6px;margin-bottom:8px;overflow-x:auto}.sports a{flex:1;white-space:nowrap;text-align:center;padding:7px 10px;border-radius:7px;font-weight:700;color:#c7d3e2;cursor:pointer}.sports a.on{background:#0e2a3a;color:#fff;box-shadow:inset 0 -2px var(--ac)}
.stage{background:linear-gradient(180deg,#0a2a3c,#07121e);border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:block}
.sh1{display:flex;align-items:center;justify-content:space-between;gap:10px}.sh1 .c{text-align:center;color:var(--mu);font-size:11px;font-weight:700}.sh1 .c b{display:block;font-size:34px;color:#fff;letter-spacing:4px}
.sh1 .t{display:flex;align-items:center;gap:12px;font-weight:900;font-size:15px;text-transform:uppercase}.sh1 .t .lg,.sh1 .t .lgi{width:54px;height:54px;font-size:16px}
.lay{display:grid;grid-template-columns:150px minmax(0,1fr) 150px;gap:8px;margin-top:8px}.lay .xi{font-size:11px;color:#c7d3e2;max-height:300px;overflow:hidden}.lay .xi h5{color:var(--ac);font-size:11px;margin:3px 0}.lay .xi div{padding:1.5px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lay .xi i{font-style:normal;color:var(--ac);display:inline-block;width:22px;font-weight:800}
.pitch{height:300px;border-radius:8px;background:repeating-linear-gradient(90deg,#1d7a34 0 8.33%,#1a6f2f 8.33% 16.66%);position:relative;border:2px solid #fff3;overflow:hidden}
.pitch:before{content:'';position:absolute;left:50%;top:0;bottom:0;border-left:2px solid #fff4}.pitch:after{content:'';position:absolute;left:50%;top:50%;width:70px;height:70px;border:2px solid #fff4;border-radius:50%;transform:translate(-50%,-50%)}
.pl{position:absolute;transform:translate(-50%,-50%);text-align:center;font-size:9px;font-weight:700;text-shadow:0 1px 2px #000;white-space:nowrap;z-index:1}.pl b{display:block;width:20px;height:20px;border-radius:50%;margin:0 auto 1px;line-height:16px;font-size:10px;background:#2c5fc4;border:2px solid #fff}.pl.a b{background:#d93b3b}
.tabs{display:flex;gap:18px;border-bottom:1px solid var(--line);margin:10px 0;color:var(--mu);font-weight:700;padding:0 6px;overflow-x:auto}.tabs span{padding:7px 0;white-space:nowrap}.tabs .on{color:var(--ac);border-bottom:2px solid var(--ac)}
.g2{display:grid;grid-template-columns:1.5fr 1fr;gap:10px}.g3{display:grid;grid-template-columns:.8fr 1.1fr 1fr;gap:10px;margin-top:10px}.g4{display:grid;grid-template-columns:1.1fr 1fr;gap:10px;margin-top:10px}
.box{background:var(--sf);border:1px solid var(--line);border-radius:12px;padding:10px 12px}.box h3{font-size:15px;font-weight:800;display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}.box h3 a{font-size:11px;color:var(--ac);font-weight:600}
.li{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #ffffff0d;font-size:12px}.li:last-child{border:0}.li .lgn{width:90px;color:#c7d3e2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.li .tt{flex:1;display:flex;align-items:center;gap:6px;min-width:0}.li .tt em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.li .mi{color:var(--ac);font-weight:800}.li .go{width:22px;height:22px;border-radius:50%;border:1px solid var(--ac);color:var(--ac);display:flex;align-items:center;justify-content:center;font-size:9px}
.ne{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.ne a{background:var(--sf2);border-radius:9px;overflow:hidden;display:block}.ne .im{height:70px;background:linear-gradient(135deg,#1c6f5a,#12304a) center/cover}.ne div+div{padding:6px 8px;font-weight:700;font-size:11px}.ne small{display:block;color:var(--mu);font-weight:500}
table{width:100%;border-collapse:collapse;font-size:12px}th{color:var(--mu);text-align:left;font-weight:600;padding:3px 0}td{padding:5px 0;border-top:1px solid #ffffff0d}td.n,th.n{text-align:center}td.t{display:flex;align-items:center;gap:7px}td.r{width:20px;color:var(--ac);font-weight:800}
.sum{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.sum div{background:var(--sf2);border-radius:9px;padding:9px;display:flex;align-items:center;gap:8px}.sum b{font-size:20px;display:block;line-height:1}.sum span{color:var(--mu);font-size:11px}.sum .e{font-size:22px}
.ld{display:flex;justify-content:space-around;gap:6px}.ld a{text-align:center;font-size:11px;font-weight:700;color:#c7d3e2}.ld .c{width:42px;height:42px;border-radius:50%;background:#12253a;display:flex;align-items:center;justify-content:center;margin:0 auto 4px;font-size:18px}
.empty{color:var(--mu);font-size:12px;padding:6px 0}
.foot{margin-top:16px;border-top:2px solid var(--ac);background:#050c14;padding:18px 24px;display:grid;grid-template-columns:1.3fr repeat(4,1fr) 1fr;gap:20px;font-size:12px;color:var(--mu)}.foot h6{color:#fff;font-size:12px;margin-bottom:6px}.foot a{display:block;padding:1.5px 0}.foot .lg1{font-weight:900;font-style:italic;font-size:28px;color:#fff}
.copy{border-top:1px solid var(--line);padding:8px 24px;display:flex;justify-content:space-between;color:var(--mu);font-size:11px}
.dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor;margin-right:5px}.soc{display:inline-block;width:26px;height:26px;border-radius:50%;background:#12253a;margin-right:8px}.sp svg{color:var(--mu)}.nav a svg{margin-right:3px}.tr svg{color:var(--gold)}.hero:after{content:none}.pv{background:#2a2000;color:var(--gold);text-align:center;padding:4px;font-size:11px}
@media(max-width:1000px){.wrap{grid-template-columns:1fr}.side{display:none}.g2,.g3,.g4,.lay,.foot{grid-template-columns:1fr}.lay .xi{display:none}.ne{grid-template-columns:1fr}}`

const JS = `
const IC = window.__IC, ic = (n, z = 16) => '<svg class="ic" width="' + z + '" height="' + z + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (IC[n] || '') + '</svg>'
const D = window.__D, $ = s => document.querySelector(s), e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const hm = t => new Date(t).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })
const dm = t => new Date(t).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' })
const ini = n => e(String(n).slice(0, 2).toUpperCase())
const crest = (u, n) => u ? '<img class="lg" src="' + e(u) + '" alt="" loading="lazy" onerror="this.outerHTML=&quot;<span class=lgi>' + ini(n) + '</span>&quot;">' : '<span class="lgi">' + ini(n) + '</span>'
let sport = 'futbol', flt = 'all', day = 0
const SP = { futbol: 'Fútbol', baloncesto: 'Baloncesto', beisbol: 'Béisbol', hockey: 'Hockey', nfl: 'F. Americano', tenis: 'Tenis', mma: 'MMA' }
const dayKey = t => new Date(t).toLocaleDateString('en-CA')
const dayList = () => { const d = new Date(); d.setDate(d.getDate() + day); const k = d.toLocaleDateString('en-CA'); return D.matches.filter(m => dayKey(m.k) === k) }
const card = m => '<a class="lc" href="' + e(m.url) + '"><div class="t"><span>' + e(m.lg) + '</span><span>' + (m.live ? '<b>EN VIVO</b>' : m.done ? 'FINAL' : hm(m.k)) + '</span></div>' +
  '<div class="tm2"><span>' + crest(m.hl, m.h) + '<em>' + e(m.h) + '</em></span><b>' + (m.live || m.done ? m.gh : '') + '</b></div><div class="tm2"><span>' + crest(m.al, m.a) + '<em>' + e(m.a) + '</em></span><b>' + (m.live || m.done ? m.ga : '') + '</b></div>' +
  (m.live ? '<span class="m"><i class="dot"></i>EN VIVO</span>' : m.done ? '<span class="m f">FINAL</span>' : '<span class="m f">' + hm(m.k) + '</span>') + '</a>'
function pitch(M) {
  if (!M || !M.h.p.length) return '<div class="pitch"></div>'
  const place = (xi, side) => { const f = (xi.f || '4-4-2').split('-').map(Number), rows = [[xi.p[0]]]; let i = 1; for (const n of f) { rows.push(xi.p.slice(i, i + n)); i += n }
    return rows.map((r, ri) => r.map((p, pi) => { if (!p) return ''; const x = 6 + ri * (40 / (rows.length - 1)), y = (pi + 1) * 100 / (r.length + 1); return '<div class="pl ' + (side ? 'a' : '') + '" style="left:' + (side ? 100 - x : x) + '%;top:' + y + '%"><b>' + e(p[0]) + '</b>' + e(p[1]) + '</div>' }).join('')).join('') }
  return '<div class="pitch">' + place(M.h, 0) + (M.a.p.length ? place(M.a, 1) : '') + '</div>'
}
const xiList = xi => '<h5>TITULARES</h5>' + (xi.p.length ? xi.p.map(p => '<div><i>' + e(p[0]) + '</i>' + e(p[2]) + '</div>').join('') : '<div class="empty">Alineación por confirmar</div>') + (xi.s.length ? '<h5 style="color:#c7d3e2">SUPLENTES</h5>' + xi.s.slice(0, 7).map(p => '<div><i style="color:#8da0b8">' + e(p[0]) + '</i>' + e(p[1]) + '</div>').join('') : '')
function render() {
  const all = dayList(), L = all.filter(m => m.sp === sport)
  const view = flt === 'live' ? L.filter(m => m.live) : flt === 'done' ? L.filter(m => m.done) : flt === 'next' ? L.filter(m => !m.live && !m.done) : L
  const live = D.matches.filter(m => m.live)
  $('#tot').textContent = 'Total: ' + all.length + ' Partidos'
  $('#dl').textContent = day === 0 ? 'Hoy, ' + new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : day === -1 ? 'Ayer' : 'Mañana'
  $('#nl').textContent = live.length
  $('#live').innerHTML = live.length ? live.slice(0, 12).map(card).join('') : '<div class="empty">No hay partidos en vivo ahora mismo.</div>'
  const dn = all.filter(m => m.done).sort((a, b) => b.k - a.k)
  $('#rec').innerHTML = dn.length ? dn.slice(0, 12).map(card).join('') : '<div class="empty">Todavía no hay resultados en este día.</div>'
  $('#sp').innerHTML = Object.keys(SP).map(k => '<a class="' + (k === sport ? 'on' : '') + '" data-s="' + k + '">' + SP[k] + ' (' + all.filter(m => m.sp === k).length + ')</a>').join('')
  document.querySelectorAll('#sp a').forEach(a => a.onclick = () => { sport = a.dataset.s; render() })
  document.querySelectorAll('[data-f]').forEach(c => c.classList.toggle('on', c.dataset.f === flt))
  document.querySelectorAll('[data-d]').forEach(c => c.classList.toggle('on', +c.dataset.d === day))
  const mm = view.concat(L).find(m => D.main && m.id === D.main.id) || view.concat(L).find(m => m.live) || view[0] || L[0], isMain = mm && D.main && D.main.id === mm.id
  $('#stage').innerHTML = mm ? '<a class="stage" href="' + e(mm.url) + '"><div style="text-align:center;font-size:11px;color:var(--mu);font-weight:700">PARTIDO PRINCIPAL · ' + e(mm.lg).toUpperCase() + '</div><div class="sh1"><div class="t">' + crest(mm.hl, mm.h) + '<span>' + e(mm.h) + '</span></div><div class="c"><b>' + (mm.live || mm.done ? mm.gh + ' | ' + mm.ga : 'VS') + '</b>' + (mm.live ? '<span style="color:var(--ac)"><i class="dot"></i>EN VIVO</span>' : mm.done ? 'FINAL' : dm(mm.k) + ' · ' + hm(mm.k)) + '</div><div class="t"><span>' + e(mm.a) + '</span>' + crest(mm.al, mm.a) + '</div></div>' +
    '<div class="lay"><div class="xi">' + (isMain ? xiList(D.main.h) : '<h5>TITULARES</h5><div class="empty">Alineación por confirmar</div>') + '</div>' + pitch(isMain ? D.main : null) + '<div class="xi">' + (isMain ? xiList(D.main.a) : '<h5>TITULARES</h5><div class="empty">Alineación por confirmar</div>') + '</div></div></a>' : '<div class="box empty">No hay partidos de ' + SP[sport] + ' en este día.</div>'
  $('#lv').innerHTML = (live.length ? live : view).slice(0, 5).map(m => '<a class="li" href="' + e(m.url) + '"><span class="lgn">' + e(m.lg) + '</span><span class="tt">' + crest(m.hl, m.h) + '<em>' + e(m.h) + '</em><b>' + m.gh + '-' + m.ga + '</b><em>' + e(m.a) + '</em>' + crest(m.al, m.a) + '</span><span class="mi">' + (m.live ? 'EN VIVO' : m.done ? 'FIN' : hm(m.k)) + '</span><span class="go">▶</span></a>').join('') || '<div class="empty">Sin partidos.</div>'
  const nx = D.matches.filter(m => !m.live && !m.done).sort((a, b) => a.k - b.k).slice(0, 4)
  $('#nx').innerHTML = nx.map(m => '<a class="li" href="' + e(m.url) + '" style="display:grid;grid-template-columns:1fr auto;gap:2px"><span style="color:var(--mu);font-size:11px;grid-column:1/3">' + dm(m.k) + ' · ' + hm(m.k) + ' · ' + e(m.lg) + '</span><span class="tt">' + crest(m.hl, m.h) + '<em>' + e(m.h) + '</em></span><span class="tt">' + crest(m.al, m.a) + '<em>' + e(m.a) + '</em></span></a>').join('') || '<div class="empty">No hay próximos partidos.</div>'
  const g = all.filter(m => m.sp === 'futbol').reduce((s, m) => s + (m.live || m.done ? (m.gh || 0) + (m.ga || 0) : 0), 0)
  $('#sum').innerHTML = [['futbol', all.length, 'Partidos'], ['futbol', g, 'Goles'], ['tarjeta', D.cards, 'Tarjetas'], ['vivo', all.filter(m => m.live).length, 'En vivo']].map(([i, n, l]) => '<div><span class="e">' + ic(i, 24) + '</span><span><b>' + n + '</b>' + l + '</span></div>').join('')
  const ls = [...new Map(D.matches.map(m => [m.slug, m])).values()].filter(m => m.slug).slice(0, 5)
  $('#ld').innerHTML = ls.map(m => '<a href="/liga/' + e(m.slug) + '"><div class="c">' + ic('trofeo', 20) + '</div>' + e(m.lg) + '</a>').join('')
}
document.querySelectorAll('[data-f]').forEach(c => c.onclick = () => { flt = c.dataset.f; render() })
document.querySelectorAll('[data-d]').forEach(c => c.onclick = () => { day = +c.dataset.d; render() })
$('#prev').onclick = () => { day = Math.max(-1, day - 1); render() }; $('#next').onclick = () => { day = Math.min(1, day + 1); render() }
$('#q').oninput = ev => { const q = ev.target.value.toLowerCase(); document.querySelectorAll('.lc').forEach(c => { c.style.display = !q || c.textContent.toLowerCase().includes(q) ? '' : 'none' }) }
render()
;(async () => {
  const box = $('#mis'); if (!box) return
  try {
    const r = await fetch('/api/ligas', { cache: 'no-store' }); if (!r.ok) return
    const c = await r.json(); if (!c.on || !c.leagues || !c.leagues.length) return
    box.innerHTML = c.leagues.slice(0, 5).map(l => '<a class="sp" href="/partidos/amigos"><span class="d">' + ic('trofeo', 11) + '</span>' + e(l.name).slice(0, 16) + '</a>').join('')
  } catch { /* sin ligas */ }
})()
`

module.exports = function preview(D, { name = 'WORBITA', leaguesOn = false, preview = false } = {}) {
  const n = String(name).toUpperCase(), json = JSON.stringify(D).replace(/</g, '\\u003c')
  const sp = [['futbol', 'Fútbol'], ['baloncesto', 'Baloncesto'], ['beisbol', 'Béisbol'], ['hockey', 'Hockey'], ['nfl', 'Fútbol Americano'], ['tenis', 'Tenis'], ['mma', 'MMA']]
  const tb = D.tabla && D.tabla.rows.length ? `<table><tr><th>#</th><th>Equipo</th><th class="n">PJ</th><th class="n">Pts</th></tr>${D.tabla.rows.map((r, i) => `<tr><td class="r">${i + 1}</td><td class="t">${r.logo ? `<img class="lg" src="${esc(r.logo)}" alt="">` : ''}${esc(r.team)}</td><td class="n">${r.pj ?? ''}</td><td class="n"><b>${r.pts ?? ''}</b></td></tr>`).join('')}</table>` : '<div class="empty">Sin tabla disponible hoy.</div>'
  const sc = D.scor.length ? `<table><tr><th>#</th><th>Jugador</th><th class="n">Goles</th></tr>${D.scor.map((r, i) => `<tr><td class="r">${i + 1}</td><td>${esc(r.p)}<div class="empty" style="padding:0">${esc(r.team)}</div></td><td class="n"><b>${r.g}</b></td></tr>`).join('')}</table>` : '<div class="empty">Todavía no hay goleadores registrados.</div>'
  const nw = D.posts.length ? `<div class="ne">${D.posts.map(p => `<a href="/"><div class="im"${p.image ? ` style="background-image:url('${esc(p.image)}')"` : ''}></div><div>${esc(p.title)}<small>${esc(p.city || '')}</small></div></a>`).join('')}</div>` : '<div class="empty">Sin noticias todavía.</div>'
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${preview ? '<meta name="robots" content="noindex">' : '<meta name="description" content="Resultados en vivo, marcadores, tablas y goleadores de fútbol, baloncesto, béisbol, hockey, tenis y más. Pronósticos y ligas con amigos.">'}<title>${preview ? 'Vista previa del rediseño · ' + esc(name) : 'Resultados en vivo y partidos de hoy · ' + esc(name)}</title><style>${CSS}</style></head><body>
${preview ? '<div class="pv">Vista previa del rediseño con datos reales · la web actual no ha cambiado · <a href="/partidos" style="text-decoration:underline">volver a /partidos</a></div>' : ''}
<div class="top"><a class="logo" href="/partidos">${esc(n)}</a><nav class="nav"><a class="on" href="/partidos/vista-previa">Inicio</a>${sp.map(([k, l]) => `<a href="/partidos/${k}">${ic(k, 15)} ${l}</a>`).join('')}<a href="/partidos/pronosticos">Pronósticos</a>${leaguesOn ? `<a class="hot" href="/partidos/amigos">${ic('trofeo', 14)} Ligas de amigos<small>NUEVO</small></a>` : ''}<a href="/ligas">Ligas</a><a href="/">Mapa</a></nav>
<input id="q" class="srch" type="search" placeholder="Buscar partidos, equipos o ligas…" aria-label="Buscar"><span class="icb">${ic('campana', 16)}</span><span class="icb">${ic('usuario', 16)}</span></div>
<div class="wrap"><aside class="side"><div class="sh">${ic('futbol', 16)} Deportes</div>${sp.map(([k, l]) => `<a class="sp" href="/partidos/${k}">${ic(k, 16)}${l}</a>`).join('')}<a class="sp" href="/partidos">· Otros Deportes</a>
<div class="sh sh2" style="margin-top:12px">${ic('estrella', 16)} Mis Ligas</div><div id="mis"><a class="sp" href="/liga/eng.1">Premier League</a><a class="sp" href="/liga/esp.1">LaLiga</a><a class="sp" href="/liga/ita.1">Serie A</a><a class="sp" href="/liga/ger.1">Bundesliga</a></div>${leaguesOn ? `<a class="sp" href="/partidos/amigos" style="color:var(--gold)"><span class="d">${ic('trofeo', 12)}</span>Ligas de amigos</a>` : ''}<a class="sp" href="/ligas" style="color:var(--ac)">Todas las ligas →</a>
<div class="promo"><div class="tr">${ic('trofeo', 44)}</div><b>Vive el Deporte en Tiempo Real</b>${leaguesOn ? '<a class="btn" href="/partidos/amigos">Crear mi liga</a>' : '<a class="btn" href="/partidos/pronosticos">Pronostica</a>'}</div></aside>
<main class="cont"><div class="hero"><div><div class="lg1">${esc(n)}</div><h1>TODOS LOS PARTIDOS,<br>EN UN SOLO LUGAR</h1></div><div class="ball">${ic('futbol', 96)}</div></div>
<div class="bar"><span>${ic('calendario', 15)} <span id="dl">Hoy</span></span><span id="tot" style="color:var(--mu);font-weight:600"></span><span class="sp2"></span><span class="ar" id="prev">‹</span><span class="ar" id="next">›</span><a href="/partidos">Ver calendario ${ic('flecha', 13)}</a></div>
<div class="sec"><span class="pill"><i class="dot"></i>EN VIVO (<span id="nl">0</span>)</span></div><div class="row" id="live"></div>
<div class="sec">${ic('trofeo', 17)} Resultados Recientes</div><div class="row" id="rec"></div>
<div class="fl"><span class="sp2"></span><span class="chip" data-d="-1">Ayer</span><span class="chip on" data-d="0">Hoy</span><span class="chip" data-d="1">Mañana</span><span style="width:14px"></span><span class="chip on" data-f="all">Todos</span><span class="chip" data-f="live">En vivo</span><span class="chip" data-f="done">Finalizados</span><span class="chip" data-f="next">Próximos</span></div>
<div class="sports" id="sp"></div><div id="stage"></div>
<div class="tabs"><span class="on">Resumen</span><span>Estadísticas</span><span>Alineaciones</span><span>Eventos</span><span>Clasificación</span></div>
<div class="g2"><div class="box"><h3>Partidos en Vivo <a href="/partidos">Ver todos →</a></h3><div id="lv"></div></div><div class="box"><h3>Próximos Partidos <a href="/partidos">Ver todos →</a></h3><div id="nx"></div></div></div>
<div class="g3"><div class="box"><h3>Lo Más Destacado</h3>${nw}</div><div class="box"><h3>Tabla · ${esc(D.tabla ? D.tabla.name : 'Liga')} <a href="/ligas">Ver tabla →</a></h3>${tb}</div><div class="box"><h3>Goleadores <a href="/ligas">Ver más →</a></h3>${sc}</div></div>
<div class="g4"><div class="box"><h3>Resumen del Día</h3><div class="sum" id="sum"></div></div><div class="box"><h3>Ligas Destacadas <a href="/ligas">Ver todas las ligas →</a></h3><div class="ld" id="ld"></div></div></div>
</main></div>
<div class="foot"><div><div class="lg1">${esc(n)}</div>Pasión por el Deporte</div><div><h6>Deportes</h6>${sp.map(([k, l]) => `<a href="/partidos/${k}">${l}</a>`).join('')}</div><div><h6>Ligas</h6><a href="/liga/eng.1">Premier League</a><a href="/liga/esp.1">LaLiga</a><a href="/liga/ita.1">Serie A</a><a href="/liga/ger.1">Bundesliga</a><a href="/liga/fra.1">Ligue 1</a></div><div><h6>Utilidades</h6><a href="/partidos">Calendario</a><a href="/">Mapa</a><a href="/partidos/pronosticos">Pronósticos</a><a href="/ligas">Estadísticas</a></div><div><h6>Legal</h6><a href="/terminos">Términos de uso</a><a href="/privacidad">Política de privacidad</a></div><div><h6>Síguenos en:</h6>${[1,2,3,4].map(() => '<span class="soc"></span>').join('')}</div></div>
<div class="copy"><span>© 2026 ${esc(name)}. Todos los derechos reservados.</span><span>Todos los partidos, en un solo lugar.</span></div>
<script>window.__IC=${JSON.stringify(IC)};window.__D=${json}</script><script>${JS}</script></body></html>`
}

module.exports.ic = ic
