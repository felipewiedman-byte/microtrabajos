// Tarjeta animada del recuadro de un partido que aún no empieza (solo la usa el portal de partidos; no toca la tarjeta de compartir).
const TEAL = '#5ccfb4'
const FONT = "'Manrope Variable', Manrope, system-ui, -apple-system, Segoe UI, sans-serif"
const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src })
function txt(c, s, x, y, { size, weight = 600, color = '#fff', align = 'left', sp = 0, max = 0 }) {
  s = String(s ?? ''); let sz = size
  c.font = `${weight} ${sz}px ${FONT}`
  if (max) { while (sz > 12 && textWidth(c, s, sp) > max) { sz -= 2; c.font = `${weight} ${sz}px ${FONT}` } }
  c.fillStyle = color; c.textBaseline = 'alphabetic'
  if (!sp) { c.textAlign = align; c.fillText(s, x, y); return }
  const chars = [...s], ws = chars.map(ch => c.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0) + sp * (chars.length - 1)
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  c.textAlign = 'left'; chars.forEach((ch, i) => { c.fillText(ch, cx, y); cx += ws[i] + sp })
}
const textWidth = (c, s, sp) => sp ? [...s].reduce((a, ch) => a + c.measureText(ch).width + sp, -sp) : c.measureText(s).width
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath() }
const fechaLarga = ms => new Date(ms).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
const horaCorta = ms => new Date(ms).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
const esHoy = ms => new Date(ms).toDateString() === new Date().toDateString()
// Tarjeta del recuadro de un partido (cualquier deporte y estado): césped desenfocado, tipografía fina, sin recuadros ni destellos.
// Se dibuja en el navegador (no pide nada al servidor); se pausa cuando no está a la vista y usa pocos cuadros por segundo.
const clamp01 = x => Math.max(0, Math.min(1, x)), eOut = x => 1 - Math.pow(1 - clamp01(x), 3)
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
// fondo propio de cada deporte, desenfocado y dibujado por código (sin imágenes externas); se arma una sola vez
const OVER = { futbol: 1, baloncesto: 1.1, hockey: 1.55, nfl: 1, tenis: 1.05, mma: .85, beisbol: 1 }
function scene(sk, w, h) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), r = rng(7)
  const lg = (a, b) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h) }
  const bands = (wd, a1, a2, rot) => { c.save(); c.translate(w / 2, h / 2); c.rotate(rot); for (let x = -w; x < w; x += wd) { c.fillStyle = (x / wd) % 2 ? a1 : a2; c.fillRect(x, -h, wd, h * 2) } c.restore() }
  const blades = n => { c.lineCap = 'round'; for (let k = 0; k < n; k++) { const x = r() * w, y = r() * h, a = -Math.PI / 2 + (r() - .5) * .9, l = 8 + r() * 16; c.strokeStyle = `hsla(${95 + r() * 30},${45 + r() * 25}%,${22 + r() * 26}%,${.12 + r() * .2})`; c.lineWidth = 1 + r() * 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke() } }
  let lines
  if (sk === 'baloncesto') {
    lg('#c28a48', '#8c5a2a'); for (let x = 0; x < w; x += 56) { c.fillStyle = `hsla(${28 + r() * 8},${55 + r() * 15}%,${34 + r() * 16}%,.55)`; c.fillRect(x, 0, 56, h); c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x, 0, 2, h) }
    c.lineCap = 'round'; for (let k = 0; k < 2600; k++) { const x = r() * w, y = r() * h; c.strokeStyle = `rgba(${r() < .5 ? '60,30,10' : '255,220,170'},${.05 + r() * .08})`; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 20 + r() * 40, y + (r() - .5) * 2); c.stroke() }
    lines = d => { d.strokeStyle = 'rgba(255,255,255,.78)'; d.lineWidth = 16; d.beginPath(); d.arc(w * .12, h * 1.05, h * .95, -Math.PI * .42, -Math.PI * .05); d.stroke(); d.lineWidth = 12; d.beginPath(); d.moveTo(w * .55, h + 40); d.lineTo(w * .9, -40); d.stroke() }
  } else if (sk === 'hockey') {
    lg('#e8f1f8', '#b6cadb'); c.lineCap = 'round'; for (let k = 0; k < 520; k++) { const x = r() * w, y = r() * h, l = 40 + r() * 160, a = (r() - .5) * .9; c.strokeStyle = r() < .6 ? `rgba(255,255,255,${.25 + r() * .4})` : `rgba(110,140,175,${.08 + r() * .12})`; c.lineWidth = 1 + r() * 1.5; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y + (r() - .5) * 30, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke() }
    lines = d => { d.strokeStyle = 'rgba(205,45,55,.7)'; d.lineWidth = 60; d.beginPath(); d.moveTo(w * .7, -40); d.lineTo(w * .56, h + 40); d.stroke(); d.strokeStyle = 'rgba(55,105,195,.6)'; d.lineWidth = 12; d.beginPath(); d.arc(w * .2, h * .66, 150, 0, Math.PI * 2); d.stroke() }
  } else if (sk === 'nfl') {
    lg('#2f7d36', '#1b4a22'); bands(150, 'rgba(255,255,255,.05)', 'rgba(0,0,0,.06)', 0); blades(5000)
    lines = d => { d.save(); d.translate(w / 2, h / 2); d.rotate(-.2); d.strokeStyle = 'rgba(255,255,255,.75)'; d.lineWidth = 14; for (let x = -w; x < w; x += 250) { d.beginPath(); d.moveTo(x, -h); d.lineTo(x, h); d.stroke() } d.lineWidth = 8; for (let x = -w + 125; x < w; x += 250) { d.beginPath(); d.moveTo(x, -h); d.lineTo(x, h); d.setLineDash([10, 46]); d.stroke(); d.setLineDash([]) } d.restore() }
  } else if (sk === 'tenis') {
    lg('#2f6fba', '#1c4a88'); c.fillStyle = 'rgba(40,120,70,.55)'; c.fillRect(0, h * .78, w, h); c.lineCap = 'round'; for (let k = 0; k < 4500; k++) { const x = r() * w, y = r() * h; c.fillStyle = `rgba(255,255,255,${.03 + r() * .07})`; c.fillRect(x, y, 2, 2) }
    lines = d => { d.strokeStyle = 'rgba(255,255,255,.85)'; d.lineWidth = 14; d.beginPath(); d.moveTo(-40, h * .24); d.lineTo(w + 40, h * .52); d.stroke(); d.lineWidth = 12; d.beginPath(); d.moveTo(w * .62, h * .46); d.lineTo(w * .52, h + 40); d.stroke() }
  } else if (sk === 'mma') {
    lg('#242933', '#0e1015'); const sp = c.createRadialGradient(w / 2, 0, 20, w / 2, 0, h * 1.05); sp.addColorStop(0, 'rgba(255,238,205,.55)'); sp.addColorStop(1, 'rgba(255,238,205,0)'); c.fillStyle = sp; c.fillRect(0, 0, w, h)
    c.fillStyle = 'rgba(150,25,32,.55)'; c.fillRect(0, h * .8, w, h); c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 3; for (let k = -h; k < w + h; k += 52) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.moveTo(k + h, 0); c.lineTo(k, h); c.stroke() }
    lines = d => { d.strokeStyle = 'rgba(255,255,255,.45)'; d.lineWidth = 16; d.beginPath(); d.moveTo(-40, h * .8); d.lineTo(w + 40, h * .8); d.stroke() }
  } else if (sk === 'beisbol') {
    lg('#3b8a3a', '#1f5226'); bands(110, 'rgba(255,255,255,.05)', 'rgba(0,0,0,.06)', -.3); blades(4500)
    c.fillStyle = 'rgba(166,112,64,.92)'; c.beginPath(); c.arc(w * .72, h * 1.25, 400, 0, Math.PI * 2); c.fill()
    lines = d => { d.strokeStyle = 'rgba(255,255,255,.8)'; d.lineWidth = 14; d.beginPath(); d.moveTo(w * .72, h * 1.05); d.lineTo(w * .05, h * .1); d.stroke(); d.beginPath(); d.moveTo(w * .72, h * 1.05); d.lineTo(w + 40, h * .3); d.stroke() }
  } else {
    lg('#3a8a38', '#1f5226'); bands(120, 'rgba(255,255,255,.045)', 'rgba(0,0,0,.05)', -.28); blades(7000)
    lines = d => { d.strokeStyle = 'rgba(255,255,255,.78)'; d.lineWidth = 72; d.lineCap = 'round'; d.beginPath(); d.moveTo(w + 80, h * .36); d.bezierCurveTo(w * .78, h * .52, w * .52, h * .66, w * .3, h + 90); d.stroke() }
  }
  const o = document.createElement('canvas'); o.width = w; o.height = h; const d = o.getContext('2d'), soft = 'filter' in d
  if (soft) d.filter = 'blur(3px)'; d.drawImage(cv, 0, 0)
  d.filter = soft ? 'blur(18px)' : 'none'; d.lineCap = 'round'; lines(d)
  d.filter = 'none'; const k = OVER[sk] || 1, A = x => Math.min(.95, x * k), v = d.createLinearGradient(0, 0, 0, h); v.addColorStop(0, `rgba(5,8,13,${A(.66)})`); v.addColorStop(.42, `rgba(5,8,13,${A(.36)})`); v.addColorStop(1, `rgba(5,8,13,${A(.84)})`); d.fillStyle = v; d.fillRect(0, 0, w, h)
  const vg = d.createRadialGradient(w / 2, h / 2, h * .35, w / 2, h / 2, w * .75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)'); d.fillStyle = vg; d.fillRect(0, 0, w, h)
  return o
}
export async function preMatchLive(cv, { m, city, site = {}, pre = {} }, { still = false, box = null, share = false } = {}) {
  try { await Promise.all(['300 20px', '400 20px', '500 20px', '600 20px', '700 20px'].map(f => document.fonts.load(`${f} "Manrope Variable"`))) } catch { /* fuente de respaldo */ }
  const [logo, ihome, iaway] = await Promise.all([loadImg(site.logoDark || site.logoLight), loadImg(m.hl), loadImg(m.al)])
  const w = 1200, h = 710; cv.width = w; cv.height = h; const c = cv.getContext('2d'), bg = scene(pre.sk || 'futbol', w + 80, h + 48)
  const LIVE = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT'], DONE = ['FT', 'AET', 'PEN', 'AWD', 'WO'], nf = !!pre.nf
  let tag, fecha, hora, venue, live, done, ms = box?.dataset.m
  const derive = () => { live = LIVE.includes(m.st); done = DONE.includes(m.st); tag = live ? 'EN VIVO' : done ? 'FINAL' : esHoy(m.ko) ? 'HOY' : fechaLarga(m.ko).split(',')[0].toUpperCase(); fecha = fechaLarga(m.ko).replace(/^./, x => x.toUpperCase()); hora = horaCorta(m.ko); venue = [m.venue, city].filter(Boolean).join(' · ') }
  derive()
  const upd = () => { const s2 = box?.dataset.m; if (!s2 || s2 === ms) return; ms = s2; try { const o = JSON.parse(s2); if (o.m) { m = o.m; city = o.city ?? city; derive() } } catch { /* se queda con lo anterior */ } }   // el marcador se actualiza solo, sin reiniciar la animación
  const hh = (pre.h || []).slice(0, 3), cols = { g: '#3fae7a', e: '#c9a53a', p: '#d65a5f' }, lab = { g: 'G', e: 'E', p: 'P' }, W = 'rgba(255,255,255,'
  const cd = () => { const s = Math.max(0, Math.floor((m.ko - Date.now()) / 1000)); if (s <= 0) return 'EMPIEZA AHORA'; const d = Math.floor(s / 86400), hr = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60), se = s % 60, z = n => String(n).padStart(2, '0'); return 'EMPIEZA EN ' + (d ? d + ' D ' : '') + z(hr) + ':' + z(mi) + ':' + z(se) }
  const fade = (t, d, dur = .8) => eOut((t - d) / dur)
  const crestAt = (img, name, cx, t, d, side) => {
    const a = fade(t, d, .7), dx = (1 - a) * 260 * side, cy = 262 + Math.sin(t * 1.3 + side) * 3
    c.save(); c.globalAlpha = a; c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 18; c.shadowOffsetY = 8
    if (img) { const r = Math.min(150 / img.width, 150 / img.height), iw = img.width * r, ih = img.height * r; c.drawImage(img, cx - dx - iw / 2, cy - ih / 2, iw, ih); c.restore() }
    else { c.beginPath(); c.arc(cx - dx, cy, 66, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,.10)'; c.fill(); c.restore(); c.save(); c.globalAlpha = a; txt(c, String(name).split(/\s+/).map(x => x[0]).slice(0, 3).join('').toUpperCase(), cx - dx, cy + 12, { size: 34, weight: 300, align: 'center', color: '#e8efe9', sp: 3 }); c.restore() }
    c.save(); c.globalAlpha = a; txt(c, name, cx - dx, 404, { size: 32, weight: 600, align: 'center', max: 400 }); c.restore()
  }
  const line = (x1, y1, x2, y2, a) => { c.fillStyle = W + a + ')'; c.fillRect(x1, y1, Math.max(1, x2 - x1), Math.max(1, y2 - y1)) }
  // paneles diagonales de transición (estilo cabecera de TV): p=1 cubre todo, p=0 está fuera
  const wipe = (p, side) => {
    if (p <= 0) return; const e = p * p * (3 - 2 * p), sk = 220
    c.save(); c.beginPath(); const x0 = side > 0 ? w + sk - e * (w + sk * 2) : -sk + e * (w + sk * 2)
    c.moveTo(side > 0 ? x0 : x0 - w - sk * 2, 0); c.lineTo(side > 0 ? w + sk * 2 : x0, 0); c.lineTo(side > 0 ? w + sk * 2 - sk : x0 - sk, h); c.lineTo(side > 0 ? x0 - sk : x0 - w - sk * 3, h); c.closePath()
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#04130c'); g.addColorStop(1, '#0a2a1d'); c.fillStyle = g; c.fill()
    c.restore()
    const ex = side > 0 ? x0 : x0, ex2 = ex - sk * (side > 0 ? 1 : 1)
    c.save(); c.fillStyle = 'rgba(63,174,122,.95)'; c.beginPath(); c.moveTo(ex, 0); c.lineTo(ex + 14, 0); c.lineTo(ex + 14 - sk, h); c.lineTo(ex - sk, h); c.closePath(); c.fill()
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.moveTo(ex + 14, 0); c.lineTo(ex + 20, 0); c.lineTo(ex + 20 - sk, h); c.lineTo(ex + 14 - sk, h); c.closePath(); c.fill(); c.restore()
  }
  const frame = T => {
    const cyc = !still && !live && !done, t = cyc ? T % 9 : T
    upd(); c.clearRect(0, 0, w, h)
    const z = 1 + .03 * Math.min(1, T / 30), bx = (w - (w + 80) * z) / 2, by = (h - (h + 48) * z) / 2; c.drawImage(bg, bx, by, (w + 80) * z, (h + 48) * z)   // el césped se acerca muy despacio
    c.save(); c.globalAlpha = fade(t, 0, .6)
    if (logo) { const lh = 30, lw = Math.min(logo.width * lh / logo.height, 220); c.drawImage(logo, 48, 34, lw, lw * logo.height / logo.width) } else txt(c, site.name || 'Worbita.com', 48, 58, { size: 24, weight: 600 })
    txt(c, tag, w - 48, 58, { size: 14, weight: 600, align: 'right', sp: 5, color: live ? '#ff8a90' : '#d7dfd9' })
    txt(c, String(m.league || '').toUpperCase(), 600, 112, { size: 19, weight: 600, color: '#eef3ef', align: 'center', sp: 8, max: 700 })
    txt(c, fecha, 600, 146, { size: 20, weight: 400, color: '#cdd8d1', align: 'center' }); c.restore()
    if (nf) { c.save(); c.translate(0, 56) }
    crestAt(ihome, m.h, 235, t, .15, -1); crestAt(iaway, m.a, 965, t, .15, 1)
    c.save(); c.globalAlpha = fade(t, .3)
    if (live || done) {
      txt(c, `${m.gh ?? 0}   ${m.ga ?? 0}`, 600, 282, { size: 76, weight: 300, align: 'center' }); line(588, 252, 612, 254, .5)
      txt(c, done ? 'FINAL' : (m.st === 'HT' ? 'ENTRETIEMPO' : m.info ? 'EN VIVO · ' + String(m.info).toUpperCase() : 'EN VIVO' + (m.el ? ` · ${m.el}'` : '')), 600, 326, { size: 14, weight: 600, color: done ? '#cfd8d1' : '#ff8a90', align: 'center', sp: 5 })
    } else {
      { const q = Math.max(0, Math.min(1, (t - 1.1) / .35)), k = 1 + 1.6 * (1 - eOut(q)); c.save(); c.globalAlpha = q; c.translate(600, 250); c.scale(k, k); txt(c, 'VS', 0, 12, { size: 40, weight: 300, color: '#e8efe9', align: 'center', sp: 10 }); c.restore(); if (t > 1.4 && t < 1.8) { c.save(); c.globalAlpha = (1.8 - t) / .4 * .35; c.fillStyle = '#fff'; c.beginPath(); c.arc(600, 250, 40 + (t - 1.4) * 260, 0, 7); c.fill(); c.restore() } } txt(c, hora, 600, 312, { size: 34, weight: 600, color: '#fff', align: 'center' })
      if (!share) txt(c, cd(), 600, 346, { size: 16, weight: 700, color: '#9fe8cc', align: 'center', sp: 4 })   // la cuenta atrás no va en la imagen que se comparte (quedaría desfasada)
    }
    c.restore()
    if (venue) { c.save(); c.globalAlpha = fade(t, .7); c.font = `400 19px ${FONT}`; const vw = Math.min(textWidth(c, venue, 0), 560); c.beginPath(); c.arc(600 - vw / 2 - 14, 449, 3, 0, Math.PI * 2); c.fillStyle = '#8fd9bf'; c.fill(); txt(c, venue, 600, 455, { size: 16, weight: 400, color: '#b9c5bd', align: 'center', max: 560 }); c.restore() }
    if (nf) c.restore()
    // información inferior: sin recuadros, separada por líneas finas y en simetría
    const a0 = fade(t, .6, .7), yo = (1 - a0) * 16; c.save(); c.globalAlpha = a0
    if (nf) { line(48, 590 + yo, 1152, 591 + yo, .16); txt(c, `${String(pre.sp || '').toUpperCase()}   ·   ${String(m.league || '').toUpperCase()}`, 600, 640 + yo, { size: 14, weight: 600, color: '#aab6ae', align: 'center', sp: 6, max: 1000 }); c.restore(); return }
    line(48, 508 + yo, 1152, 509 + yo, .16); line(396, 534 + yo, 397, 668 + yo, .12); line(803, 534 + yo, 804, 668 + yo, .12)
    ;[[0, 222], [2, 978]].forEach(([i, cx]) => {
      const f = (pre.f?.[i === 0 ? 0 : 1] || []).slice(0, 5), d = .75 + i * .08
      txt(c, i === 0 ? m.h : m.a, cx, 556 + yo, { size: 21, weight: 600, align: 'center', max: 330 }); txt(c, 'ÚLTIMOS 5 PARTIDOS', cx, 584 + yo, { size: 12, weight: 600, color: '#c3cfc7', align: 'center', sp: 3 })
      if (!f.length) txt(c, 'Sin partidos guardados', cx, 630 + yo, { size: 16, weight: 400, color: '#c3cfc7', align: 'center' })
      f.forEach((k, n) => { const sc = eOut((t - d - n * .09) / .45), x = cx + (n - (f.length - 1) / 2) * 38; c.save(); c.translate(x, 626 + yo); c.scale(sc, sc); c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.fillStyle = cols[k] || '#556'; c.fill(); txt(c, lab[k] || '', 0, 4.5, { size: 12, weight: 700, align: 'center' }); c.restore() })
    })
    txt(c, 'CARA A CARA', 600, 556 + yo, { size: 12, weight: 600, color: '#c3cfc7', align: 'center', sp: 4 })
    if (!hh.length) txt(c, 'Sin enfrentamientos guardados', 600, 618 + yo, { size: 16, weight: 400, color: '#c3cfc7', align: 'center' })
    hh.forEach((x, n) => { const yy = 588 + n * 28 + yo; txt(c, x[0], 600 - 34, yy, { size: 15, weight: 500, align: 'right', max: 165, color: '#f1f5f2' }); txt(c, `${x[1] ?? '–'} - ${x[2] ?? '–'}`, 600, yy, { size: 16, weight: 700, align: 'center' }); txt(c, x[3], 600 + 34, yy, { size: 15, weight: 500, align: 'left', max: 165, color: '#f1f5f2' }) })
    c.restore()
    if (cyc && t > 3.4 && t < 4.6) { const q = (t - 3.4) / 1.2, x = -300 + q * (w + 600); c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(x, 0, x + 220, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.transform(1, 0, -.3, 1, 0, 0); c.fillRect(x, 0, 220, h); c.restore() }
    if (!still) { if (t < .9) wipe(1 - t / .9, 1); if (cyc && t > 8.2) wipe((t - 8.2) / .8, -1) }
  }
  if (still) { frame(10); return () => {} }
  let raf = 0, last = 0, on = true, t0 = performance.now(); const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { on = es[0].isIntersecting }) : null; io?.observe(cv)
  const loop = ts => { raf = requestAnimationFrame(loop); if (!on || document.hidden || ts - last < 50) return; last = ts; frame((ts - t0) / 1000) }   // ~20 cuadros por segundo, solo si se ve
  raf = requestAnimationFrame(loop); frame(0)
  return () => { cancelAnimationFrame(raf); io?.disconnect() }
}

// Imagen que se comparte en redes (1200x630): diseño propio con escudos y letras grandes, para que se lea aun en la vista previa pequeña
export async function preMatchBlob({ m, city, site = {}, pre = {} }) {
  try { await Promise.all(['400 20px', '600 20px', '700 20px'].map(f => document.fonts.load(`${f} "Manrope Variable"`))) } catch { /* fuente de respaldo */ }
  const [logo, ihome, iaway] = await Promise.all([loadImg(site.logoDark || site.logoLight), loadImg(m.hl), loadImg(m.al)])
  const W = 1200, H = 630, o = document.createElement('canvas'); o.width = W; o.height = H; const c = o.getContext('2d')
  c.drawImage(scene(pre.sk || 'futbol', W, H), 0, 0)
  const g0 = c.createLinearGradient(0, 0, 0, H); g0.addColorStop(0, 'rgba(0,0,0,.35)'); g0.addColorStop(.5, 'rgba(0,0,0,.12)'); g0.addColorStop(1, 'rgba(0,0,0,.5)'); c.fillStyle = g0; c.fillRect(0, 0, W, H)
  const LIVE = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT'], DONE = ['FT', 'AET', 'PEN', 'AWD', 'WO'], live = LIVE.includes(m.st), done = DONE.includes(m.st)
  const tag = live ? 'EN VIVO' : done ? 'FINAL' : esHoy(m.ko) ? 'HOY' : fechaLarga(m.ko).split(',')[0].toUpperCase(), fecha = fechaLarga(m.ko).replace(/^./, x => x.toUpperCase()), venue = [m.venue, city].filter(Boolean).join(' · ')
  if (logo) { const lh = 44, lw = Math.min(logo.width * lh / logo.height, 280); c.drawImage(logo, 44, 30, lw, lw * logo.height / logo.width) } else txt(c, site.name || 'Worbita.com', 44, 62, { size: 30, weight: 700 })
  txt(c, tag, W - 44, 62, { size: 26, weight: 700, align: 'right', sp: 6, color: live ? '#ff8a90' : '#fff' })
  txt(c, String(m.league || '').toUpperCase(), 600, 100, { size: 30, weight: 700, align: 'center', sp: 7, max: 760 })
  txt(c, fecha, 600, 138, { size: 26, weight: 400, align: 'center', color: '#e4ece6' })
  const crest = (img, name, cx) => {
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 24; c.shadowOffsetY = 10
    if (img) { const r = Math.min(220 / img.width, 220 / img.height); c.drawImage(img, cx - img.width * r / 2, 258 - img.height * r / 2, img.width * r, img.height * r); c.restore() }
    else { c.beginPath(); c.arc(cx, 258, 100, 0, 7); c.fillStyle = 'rgba(255,255,255,.14)'; c.fill(); c.restore(); txt(c, String(name).split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase(), cx, 282, { size: 72, weight: 300, align: 'center' }) }
    txt(c, name, cx, 408, { size: 44, weight: 700, align: 'center', max: 390 })
  }
  crest(ihome, m.h, 215); crest(iaway, m.a, 985)
  if (live || done) {
    txt(c, `${m.gh ?? 0} - ${m.ga ?? 0}`, 600, 290, { size: 112, weight: 600, align: 'center' })
    txt(c, done ? 'FINAL' : (m.st === 'HT' ? 'ENTRETIEMPO' : 'EN VIVO' + (m.el ? ` · ${m.el}'` : '')), 600, 336, { size: 26, weight: 700, align: 'center', sp: 5, color: done ? '#fff' : '#ff8a90' })
  } else {
    txt(c, 'VS', 600, 232, { size: 60, weight: 300, align: 'center', sp: 12, color: '#f0f5f1' })
    txt(c, horaCorta(m.ko), 600, 306, { size: 62, weight: 700, align: 'center' })
  }
  if (venue) txt(c, venue, 600, 458, { size: 25, weight: 400, align: 'center', color: '#e4ece6', max: 900 })
  // franja inferior: forma de cada equipo y último cara a cara
  c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(44, 492, W - 88, 2)
  const cols = { g: '#3fae7a', e: '#c9a53a', p: '#d65a5f' }
  ;[[0, 215], [1, 985]].forEach(([i, cx]) => { const f = (pre.f?.[i] || []).slice(0, 5); f.forEach((k, n) => { const x = cx + (n - (f.length - 1) / 2) * 56; c.beginPath(); c.arc(x, 548, 20, 0, 7); c.fillStyle = cols[k] || '#888'; c.fill(); txt(c, { g: 'G', e: 'E', p: 'P' }[k] || '', x, 556, { size: 21, weight: 700, align: 'center' }) }); if (f.length) txt(c, 'ÚLTIMOS 5', cx, 604, { size: 17, weight: 600, align: 'center', sp: 4, color: '#d5e0d8' }) })
  const h0 = (pre.h || [])[0]
  if (h0) { txt(c, 'ÚLTIMO CARA A CARA', 600, 526, { size: 18, weight: 600, align: 'center', sp: 4, color: '#d5e0d8' }); txt(c, `${h0[0]}  ${h0[1] ?? '–'} - ${h0[2] ?? '–'}  ${h0[3]}`, 600, 566, { size: 28, weight: 600, align: 'center', max: 460 }) }
  else if (pre.nf) txt(c, `${String(pre.sp || '').toUpperCase()}  ·  ${String(m.league || '').toUpperCase()}`, 600, 556, { size: 26, weight: 700, align: 'center', sp: 5, color: '#e4ece6', max: 900 })
  return await new Promise((ok, bad) => o.toBlob(b => b ? ok(b) : bad(new Error('No se pudo crear la imagen.')), 'image/jpeg', 0.93))
}
