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
// Tarjeta ANIMADA del recuadro de un partido que aún no empieza: toda la información, simétrica, con cuenta atrás en vivo.
// Se dibuja en el navegador (no pide nada al servidor); se pausa cuando no está a la vista y usa pocos cuadros por segundo.
const clamp01 = x => Math.max(0, Math.min(1, x)), eOut = x => 1 - Math.pow(1 - clamp01(x), 3), eBack = x => { x = clamp01(x); const k = 1.7; return 1 + (k + 1) * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2) }
export async function preMatchLive(cv, { m, city, site = {}, pre = {} }, { still = false, box = null } = {}) {
  try { await Promise.all(['500 20px', '700 20px', '800 20px'].map(f => document.fonts.load(`${f} "Manrope Variable"`))) } catch { /* fuente de respaldo */ }
  const [logo, ihome, iaway] = await Promise.all([loadImg(site.logoDark || site.logoLight), loadImg(m.hl), loadImg(m.al)])
  const w = 1200, h = 710; cv.width = w; cv.height = h; const c = cv.getContext('2d')
  const LIVE = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT'], DONE = ['FT', 'AET', 'PEN', 'AWD', 'WO'], nf = !!pre.nf
  let tag, fecha, hora, venue, live, done, ms = box?.dataset.m
  const derive = () => { live = LIVE.includes(m.st); done = DONE.includes(m.st); tag = live ? 'EN VIVO' : done ? 'FINAL' : esHoy(m.ko) ? 'HOY' : fechaLarga(m.ko).split(',')[0].toUpperCase(); fecha = fechaLarga(m.ko).replace(/^./, x => x.toUpperCase()); hora = horaCorta(m.ko); venue = [m.venue, city].filter(Boolean).join(' · ') }
  derive()
  const upd = () => { const s2 = box?.dataset.m; if (!s2 || s2 === ms) return; ms = s2; try { const o = JSON.parse(s2); if (o.m) { m = o.m; city = o.city ?? city; derive() } } catch { /* se queda con lo anterior */ } }   // el marcador se actualiza solo, sin reiniciar la animación
  const hh = (pre.h || []).slice(0, 3), cols = { g: '#2fb86a', e: '#d6a82b', p: '#e5484d' }, lab = { g: 'G', e: 'E', p: 'P' }
  const cd = () => { const s = Math.max(0, Math.floor((m.ko - Date.now()) / 1000)); if (s <= 0) return 'Empieza ahora'; const d = Math.floor(s / 86400), hr = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60), se = s % 60, z = n => String(n).padStart(2, '0'); return 'EMPIEZA EN ' + (d ? d + ' d ' : '') + z(hr) + ':' + z(mi) + ':' + z(se) }
  const panel = (x, y, pw, ph, a) => { c.save(); c.globalAlpha = a; roundRect(c, x, y, pw, ph, 18); c.fillStyle = 'rgba(0,0,0,.30)'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.15)'; c.stroke(); c.restore() }
  const crestAt = (img, name, cx, t, d, side) => {
    const a = eOut((t - d) / .9), dx = (1 - a) * 90 * side, fy = Math.sin(t * 1.5 + side) * 5, cy = 250 + fy
    c.save(); c.globalAlpha = a
    const gl = c.createRadialGradient(cx - dx, cy, 10, cx - dx, cy, 130); gl.addColorStop(0, `rgba(92,207,180,${.20 + .07 * Math.sin(t * 2)})`); gl.addColorStop(1, 'rgba(92,207,180,0)'); c.fillStyle = gl; c.fillRect(cx - dx - 140, cy - 140, 280, 280)
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 20; c.shadowOffsetY = 10
    if (img) { const r = Math.min(160 / img.width, 160 / img.height), iw = img.width * r, ih = img.height * r; c.drawImage(img, cx - dx - iw / 2, cy - ih / 2, iw, ih); c.restore() }
    else { c.beginPath(); c.arc(cx - dx, cy, 78, 0, Math.PI * 2); c.fillStyle = '#1d3b52'; c.fill(); c.restore(); c.save(); c.globalAlpha = a; txt(c, String(name).split(/\s+/).map(x => x[0]).slice(0, 3).join('').toUpperCase(), cx - dx, cy + 18, { size: 54, weight: 800, align: 'center', color: '#dfe8e2' }); c.restore() }
    c.save(); c.globalAlpha = a; txt(c, name, cx - dx, 395, { size: 32, weight: 800, align: 'center', max: 400 }); c.restore()
  }
  const frame = t => {
    upd(); c.clearRect(0, 0, w, h)
    const g = c.createRadialGradient(600, 260, 0, 600, 260, 780); g.addColorStop(0, '#2b6a30'); g.addColorStop(0.65, '#14341a'); g.addColorStop(1, '#0a1c0f'); c.fillStyle = g; c.fillRect(0, 0, w, h)
    c.save(); c.globalAlpha = 0.03; c.fillStyle = '#fff'; for (let y = 0; y < h; y += 11) c.fillRect(0, y, w, 3); c.restore()
    const sx = ((t * 110) % (w + 700)) - 350; c.save(); c.translate(sx, h / 2); c.rotate(-.26); const sg = c.createLinearGradient(-160, 0, 160, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, 'rgba(255,255,255,.07)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = sg; c.fillRect(-160, -700, 320, 1400); c.restore()
    const sh = c.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, 'rgba(4,10,6,.68)'); sh.addColorStop(0.45, 'rgba(4,10,6,.22)'); sh.addColorStop(1, 'rgba(4,10,6,.82)'); c.fillStyle = sh; c.fillRect(0, 0, w, h)
    // cabecera: logo · liga y día (centrados) · etiqueta
    c.save(); c.globalAlpha = eOut(t / .6)
    if (logo) { const lh = 40, lw = Math.min(logo.width * lh / logo.height, 280); c.drawImage(logo, 48, 28, lw, lw * logo.height / logo.width) } else txt(c, site.name || 'Worbita.com', 48, 62, { size: 34, weight: 800 })
    c.font = `700 20px ${FONT}`; const tw = textWidth(c, tag, 3) + 46, tx = w - 48 - tw
    roundRect(c, tx, 26, tw, 44, 22); c.lineWidth = 2; c.strokeStyle = live ? 'rgba(255,77,87,.8)' : 'rgba(255,255,255,.28)'; c.stroke(); txt(c, tag, tx + 23, 56, { size: 20, weight: 700, sp: 3, color: live ? '#ff7a82' : '#fff' })
    txt(c, String(m.league || '').toUpperCase(), 600, 60, { size: 24, weight: 700, color: 'rgba(216,224,218,.92)', align: 'center', sp: 6, max: 560 })
    txt(c, fecha, 600, 96, { size: 22, weight: 600, color: '#c9d3cc', align: 'center' }); c.restore()
    // escudos a los lados, centro con VS, hora y cuenta atrás
    if (nf) { c.save(); c.translate(0, 50) }
    crestAt(ihome, m.h, 235, t, .15, -1); crestAt(iaway, m.a, 965, t, .15, 1)
    if (live || done) {
      const ac = eOut((t - .3) / .8); c.save(); c.globalAlpha = ac; c.translate(600, 262); const k = (.7 + .3 * eBack((t - .3) / .8)); c.scale(k, k); txt(c, `${m.gh ?? 0}  -  ${m.ga ?? 0}`, 0, 0, { size: 84, weight: 800, align: 'center' }); c.restore()
      c.save(); c.globalAlpha = eOut((t - .5) / .8); const ct = done ? 'FINAL' : (m.st === 'HT' ? 'ENTRETIEMPO' : m.info ? 'EN VIVO · ' + m.info : 'EN VIVO' + (m.el ? ` · ${m.el}'` : '')); c.font = `800 19px ${FONT}`; const cw = textWidth(c, ct, 2) + 44; roundRect(c, 600 - cw / 2, 300, cw, 38, 19); c.fillStyle = done ? 'rgba(255,255,255,.10)' : 'rgba(255,77,87,.16)'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = done ? 'rgba(255,255,255,.3)' : `rgba(255,77,87,${.5 + .3 * Math.sin(t * 3)})`; c.stroke(); txt(c, ct, 600, 325, { size: 19, weight: 800, color: done ? '#dfe8e2' : '#ff9ba1', align: 'center', sp: 2 }); c.restore()
    } else {
    const ac = eOut((t - .3) / .8); c.save(); c.globalAlpha = ac; c.translate(600, 232); const k = (1 + .04 * Math.sin(t * 2.2)) * (.7 + .3 * eBack((t - .3) / .8)); c.scale(k, k); txt(c, 'VS', 0, 30, { size: 92, weight: 800, color: '#cfd9d2', align: 'center' }); c.restore()
    c.save(); c.globalAlpha = eOut((t - .5) / .8); txt(c, hora, 600, 300, { size: 40, weight: 800, color: TEAL, align: 'center' })
    const ct = cd(); c.font = `800 19px ${FONT}`; const cw = textWidth(c, ct, 2) + 44; roundRect(c, 600 - cw / 2, 318, cw, 38, 19); c.fillStyle = 'rgba(92,207,180,.14)'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = `rgba(92,207,180,${.45 + .25 * Math.sin(t * 3)})`; c.stroke(); txt(c, ct, 600, 343, { size: 19, weight: 800, color: '#bff3e4', align: 'center', sp: 2 }); c.restore()
    }
    if (venue) { c.save(); c.globalAlpha = eOut((t - .7) / .8); c.font = `600 21px ${FONT}`; const vw = Math.min(textWidth(c, venue, 0), 640) + 52; roundRect(c, 600 - vw / 2, 424, vw, 40, 20); c.fillStyle = 'rgba(255,255,255,.08)'; c.fill(); c.beginPath(); c.arc(600 - vw / 2 + 24, 444, 5, 0, Math.PI * 2); c.fillStyle = TEAL; c.fill(); txt(c, venue, 600 + 8, 451, { size: 21, weight: 600, color: '#d3ddd6', align: 'center', max: 600 }); c.restore() }
    if (nf) c.restore()
    // tres paneles iguales en simetría: forma del local · cara a cara · forma del visitante
    if (nf) {
      const a2 = eOut((t - .6) / .7), y2 = 560 + (1 - a2) * 28; panel(48, y2, 1104, 110, a2); c.save(); c.globalAlpha = a2
      txt(c, String(pre.sp || '').toUpperCase(), 600, y2 + 46, { size: 26, weight: 800, color: TEAL, align: 'center', sp: 6 }); txt(c, String(m.league || ''), 600, y2 + 82, { size: 22, weight: 600, color: '#d3ddd6', align: 'center', max: 900 }); c.restore()
      return
    }
    const PY = 486, PH = 196, PW = [340, 380, 340], PX = [48, 410, 812]
    ;[0, 1, 2].forEach(i => {
      const d = .55 + i * .15, a = eOut((t - d) / .7), yo = (1 - a) * 28, y = PY + yo
      panel(PX[i], y, PW[i], PH, a); const cx = PX[i] + PW[i] / 2; c.save(); c.globalAlpha = a
      if (i === 1) {
        txt(c, 'CARA A CARA', cx, y + 38, { size: 14, weight: 800, color: TEAL, align: 'center', sp: 4 })
        if (!hh.length) txt(c, 'Sin enfrentamientos guardados', cx, y + 108, { size: 16, weight: 600, color: '#aeb9b2', align: 'center', max: 340 })
        hh.forEach((x, n) => { const ra = eOut((t - d - .25 - n * .12) / .5), yy = y + 82 + n * 40; c.globalAlpha = a * ra; const dx = (1 - ra) * 20; txt(c, x[0], cx - 34 + dx, yy, { size: 16, weight: 700, align: 'right', max: 130 }); txt(c, `${x[1] ?? '–'} - ${x[2] ?? '–'}`, cx + dx, yy, { size: 18, weight: 800, color: TEAL, align: 'center' }); txt(c, x[3], cx + 34 + dx, yy, { size: 16, weight: 700, align: 'left', max: 130 }); txt(c, x[4] || '', cx + dx, yy + 14, { size: 11, weight: 600, color: '#8fa097', align: 'center' }) })
      } else {
        const f = (pre.f?.[i === 0 ? 0 : 1] || []).slice(0, 5)
        txt(c, i === 0 ? m.h : m.a, cx, y + 38, { size: 20, weight: 800, align: 'center', max: 290 }); txt(c, 'ÚLTIMOS 5 PARTIDOS', cx, y + 64, { size: 12, weight: 800, color: TEAL, align: 'center', sp: 3 })
        if (!f.length) txt(c, 'Sin partidos guardados', cx, y + 124, { size: 16, weight: 600, color: '#aeb9b2', align: 'center' })
        f.forEach((kk, n) => { const pa = eBack((t - d - .3 - n * .1) / .45), sc = Math.max(0, pa), x = cx + (n - (f.length - 1) / 2) * 50; c.save(); c.translate(x, y + 124); c.scale(sc, sc); c.beginPath(); c.arc(0, 0, 18, 0, Math.PI * 2); c.fillStyle = cols[kk] || '#556'; c.fill(); txt(c, lab[kk] || '', 0, 6, { size: 15, weight: 800, align: 'center' }); c.restore() })
      }
      c.restore()
    })
  }
  if (still) { frame(10); return () => {} }
  let raf = 0, last = 0, on = true, t0 = performance.now(); const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { on = es[0].isIntersecting }) : null; io?.observe(cv)
  const loop = ts => { raf = requestAnimationFrame(loop); if (!on || document.hidden || ts - last < 41) return; last = ts; frame((ts - t0) / 1000) }   // ~24 cuadros por segundo, solo si se ve
  raf = requestAnimationFrame(loop); frame(0)
  return () => { cancelAnimationFrame(raf); io?.disconnect() }
}

