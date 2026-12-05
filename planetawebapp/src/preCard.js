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
// césped de estadio desenfocado con la línea blanca de la cancha (se dibuja una sola vez; sin imágenes externas)
function grass(w, h) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), r = rng(7)
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a8a38'); g.addColorStop(1, '#1f5226'); c.fillStyle = g; c.fillRect(0, 0, w, h)
  c.save(); c.translate(w / 2, h / 2); c.rotate(-.28); for (let x = -w; x < w; x += 120) { c.fillStyle = (x / 120) % 2 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.05)'; c.fillRect(x, -h, 120, h * 2) } c.restore()
  c.lineCap = 'round'; for (let n = 0; n < 7000; n++) { const x = r() * w, y = r() * h, a = -Math.PI / 2 + (r() - .5) * .9, l = 8 + r() * 16; c.strokeStyle = `hsla(${95 + r() * 30},${45 + r() * 25}%,${22 + r() * 26}%,${.12 + r() * .2})`; c.lineWidth = 1 + r() * 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke() }
  const o = document.createElement('canvas'); o.width = w; o.height = h; const d = o.getContext('2d'), soft = 'filter' in d
  if (soft) d.filter = 'blur(3px)'; d.drawImage(cv, 0, 0)
  d.filter = soft ? 'blur(20px)' : 'none'; d.strokeStyle = 'rgba(255,255,255,.78)'; d.lineWidth = 72; d.lineCap = 'round'; d.beginPath(); d.moveTo(w + 80, h * .36); d.bezierCurveTo(w * .78, h * .52, w * .52, h * .66, w * .3, h + 90); d.stroke()
  d.filter = 'none'; const v = d.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(5,8,13,.66)'); v.addColorStop(.42, 'rgba(5,8,13,.36)'); v.addColorStop(1, 'rgba(5,8,13,.84)'); d.fillStyle = v; d.fillRect(0, 0, w, h)
  const vg = d.createRadialGradient(w / 2, h / 2, h * .35, w / 2, h / 2, w * .75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)'); d.fillStyle = vg; d.fillRect(0, 0, w, h)
  return o
}
export async function preMatchLive(cv, { m, city, site = {}, pre = {} }, { still = false, box = null } = {}) {
  try { await Promise.all(['300 20px', '400 20px', '500 20px', '600 20px', '700 20px'].map(f => document.fonts.load(`${f} "Manrope Variable"`))) } catch { /* fuente de respaldo */ }
  const [logo, ihome, iaway] = await Promise.all([loadImg(site.logoDark || site.logoLight), loadImg(m.hl), loadImg(m.al)])
  const w = 1200, h = 710; cv.width = w; cv.height = h; const c = cv.getContext('2d'), bg = grass(w + 80, h + 48)
  const LIVE = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT'], DONE = ['FT', 'AET', 'PEN', 'AWD', 'WO'], nf = !!pre.nf
  let tag, fecha, hora, venue, live, done, ms = box?.dataset.m
  const derive = () => { live = LIVE.includes(m.st); done = DONE.includes(m.st); tag = live ? 'EN VIVO' : done ? 'FINAL' : esHoy(m.ko) ? 'HOY' : fechaLarga(m.ko).split(',')[0].toUpperCase(); fecha = fechaLarga(m.ko).replace(/^./, x => x.toUpperCase()); hora = horaCorta(m.ko); venue = [m.venue, city].filter(Boolean).join(' · ') }
  derive()
  const upd = () => { const s2 = box?.dataset.m; if (!s2 || s2 === ms) return; ms = s2; try { const o = JSON.parse(s2); if (o.m) { m = o.m; city = o.city ?? city; derive() } } catch { /* se queda con lo anterior */ } }   // el marcador se actualiza solo, sin reiniciar la animación
  const hh = (pre.h || []).slice(0, 3), cols = { g: '#3fae7a', e: '#c9a53a', p: '#d65a5f' }, lab = { g: 'G', e: 'E', p: 'P' }, W = 'rgba(255,255,255,'
  const cd = () => { const s = Math.max(0, Math.floor((m.ko - Date.now()) / 1000)); if (s <= 0) return 'EMPIEZA AHORA'; const d = Math.floor(s / 86400), hr = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60), se = s % 60, z = n => String(n).padStart(2, '0'); return 'EMPIEZA EN ' + (d ? d + ' D ' : '') + z(hr) + ':' + z(mi) + ':' + z(se) }
  const fade = (t, d, dur = .8) => eOut((t - d) / dur)
  const crestAt = (img, name, cx, t, d, side) => {
    const a = fade(t, d), dx = (1 - a) * 40 * side, cy = 262 + Math.sin(t * 1.3 + side) * 3
    c.save(); c.globalAlpha = a; c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 18; c.shadowOffsetY = 8
    if (img) { const r = Math.min(150 / img.width, 150 / img.height), iw = img.width * r, ih = img.height * r; c.drawImage(img, cx - dx - iw / 2, cy - ih / 2, iw, ih); c.restore() }
    else { c.beginPath(); c.arc(cx - dx, cy, 66, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,.10)'; c.fill(); c.restore(); c.save(); c.globalAlpha = a; txt(c, String(name).split(/\s+/).map(x => x[0]).slice(0, 3).join('').toUpperCase(), cx - dx, cy + 12, { size: 34, weight: 300, align: 'center', color: '#e8efe9', sp: 3 }); c.restore() }
    c.save(); c.globalAlpha = a; txt(c, name, cx - dx, 402, { size: 28, weight: 600, align: 'center', max: 400 }); c.restore()
  }
  const line = (x1, y1, x2, y2, a) => { c.fillStyle = W + a + ')'; c.fillRect(x1, y1, Math.max(1, x2 - x1), Math.max(1, y2 - y1)) }
  const frame = t => {
    upd(); c.clearRect(0, 0, w, h)
    const z = 1 + .03 * Math.min(1, t / 30), bx = (w - (w + 80) * z) / 2, by = (h - (h + 48) * z) / 2; c.drawImage(bg, bx, by, (w + 80) * z, (h + 48) * z)   // el césped se acerca muy despacio
    c.save(); c.globalAlpha = fade(t, 0, .6)
    if (logo) { const lh = 30, lw = Math.min(logo.width * lh / logo.height, 220); c.drawImage(logo, 48, 34, lw, lw * logo.height / logo.width) } else txt(c, site.name || 'Worbita.com', 48, 58, { size: 24, weight: 600 })
    txt(c, tag, w - 48, 58, { size: 14, weight: 600, align: 'right', sp: 5, color: live ? '#ff8a90' : '#d7dfd9' })
    txt(c, String(m.league || '').toUpperCase(), 600, 112, { size: 15, weight: 600, color: '#d7dfd9', align: 'center', sp: 8, max: 700 })
    txt(c, fecha, 600, 142, { size: 17, weight: 400, color: '#aab6ae', align: 'center' }); c.restore()
    if (nf) { c.save(); c.translate(0, 56) }
    crestAt(ihome, m.h, 235, t, .15, -1); crestAt(iaway, m.a, 965, t, .15, 1)
    c.save(); c.globalAlpha = fade(t, .3)
    if (live || done) {
      txt(c, `${m.gh ?? 0}   ${m.ga ?? 0}`, 600, 282, { size: 76, weight: 300, align: 'center' }); line(588, 252, 612, 254, .5)
      txt(c, done ? 'FINAL' : (m.st === 'HT' ? 'ENTRETIEMPO' : m.info ? 'EN VIVO · ' + String(m.info).toUpperCase() : 'EN VIVO' + (m.el ? ` · ${m.el}'` : '')), 600, 326, { size: 14, weight: 600, color: done ? '#cfd8d1' : '#ff8a90', align: 'center', sp: 5 })
    } else {
      txt(c, 'VS', 600, 262, { size: 40, weight: 300, color: '#e8efe9', align: 'center', sp: 10 }); txt(c, hora, 600, 310, { size: 28, weight: 500, color: '#fff', align: 'center' })
      txt(c, cd(), 600, 346, { size: 13, weight: 600, color: '#8fd9bf', align: 'center', sp: 4 })
    }
    c.restore()
    if (venue) { c.save(); c.globalAlpha = fade(t, .7); c.font = `400 16px ${FONT}`; const vw = Math.min(textWidth(c, venue, 0), 560); c.beginPath(); c.arc(600 - vw / 2 - 14, 449, 3, 0, Math.PI * 2); c.fillStyle = '#8fd9bf'; c.fill(); txt(c, venue, 600, 455, { size: 16, weight: 400, color: '#b9c5bd', align: 'center', max: 560 }); c.restore() }
    if (nf) c.restore()
    // información inferior: sin recuadros, separada por líneas finas y en simetría
    const a0 = fade(t, .6, .7), yo = (1 - a0) * 16; c.save(); c.globalAlpha = a0
    if (nf) { line(48, 590 + yo, 1152, 591 + yo, .16); txt(c, `${String(pre.sp || '').toUpperCase()}   ·   ${String(m.league || '').toUpperCase()}`, 600, 640 + yo, { size: 14, weight: 600, color: '#aab6ae', align: 'center', sp: 6, max: 1000 }); c.restore(); return }
    line(48, 508 + yo, 1152, 509 + yo, .16); line(396, 534 + yo, 397, 668 + yo, .12); line(803, 534 + yo, 804, 668 + yo, .12)
    ;[[0, 222], [2, 978]].forEach(([i, cx]) => {
      const f = (pre.f?.[i === 0 ? 0 : 1] || []).slice(0, 5), d = .75 + i * .08
      txt(c, i === 0 ? m.h : m.a, cx, 556 + yo, { size: 17, weight: 600, align: 'center', max: 300 }); txt(c, 'ÚLTIMOS 5 PARTIDOS', cx, 580 + yo, { size: 10, weight: 600, color: '#9aa8a0', align: 'center', sp: 3 })
      if (!f.length) txt(c, 'Sin partidos guardados', cx, 630 + yo, { size: 14, weight: 400, color: '#9aa8a0', align: 'center' })
      f.forEach((k, n) => { const sc = eOut((t - d - n * .09) / .45), x = cx + (n - (f.length - 1) / 2) * 38; c.save(); c.translate(x, 626 + yo); c.scale(sc, sc); c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.fillStyle = cols[k] || '#556'; c.fill(); txt(c, lab[k] || '', 0, 4.5, { size: 12, weight: 700, align: 'center' }); c.restore() })
    })
    txt(c, 'CARA A CARA', 600, 556 + yo, { size: 10, weight: 600, color: '#9aa8a0', align: 'center', sp: 4 })
    if (!hh.length) txt(c, 'Sin enfrentamientos guardados', 600, 618 + yo, { size: 14, weight: 400, color: '#9aa8a0', align: 'center' })
    hh.forEach((x, n) => { const yy = 590 + n * 26 + yo; txt(c, x[0], 600 - 30, yy, { size: 13, weight: 500, align: 'right', max: 150, color: '#e3eae5' }); txt(c, `${x[1] ?? '–'} - ${x[2] ?? '–'}`, 600, yy, { size: 14, weight: 700, align: 'center' }); txt(c, x[3], 600 + 30, yy, { size: 13, weight: 500, align: 'left', max: 150, color: '#e3eae5' }) })
    c.restore()
  }
  if (still) { frame(10); return () => {} }
  let raf = 0, last = 0, on = true, t0 = performance.now(); const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { on = es[0].isIntersecting }) : null; io?.observe(cv)
  const loop = ts => { raf = requestAnimationFrame(loop); if (!on || document.hidden || ts - last < 50) return; last = ts; frame((ts - t0) / 1000) }   // ~20 cuadros por segundo, solo si se ve
  raf = requestAnimationFrame(loop); frame(0)
  return () => { cancelAnimationFrame(raf); io?.disconnect() }
}
