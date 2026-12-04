// Escenarios animados por deporte, en perspectiva y con estadio, igual que la cancha de fútbol.
// Es una animación ilustrativa dibujada en canvas: el marcador, los equipos y el estado son los reales del partido; los movimientos son simulados.
const VW = 1000, VH = 524, WW = 1000, WH = 420            // lienzo y mundo (coordenadas del juego)
const D = 82, HF = 68, wFar = D / (D + HF), TOP = 104, BOT = 488
const R = (a, b) => a + Math.random() * (b - a), cl = (v, a, b) => Math.max(a, Math.min(b, v))
const HOME = '#2f6fe0', AWAY = '#d93a3a'
// perspectiva: x,y del mundo -> pantalla (w es la escala por profundidad)
const P = (x, y) => { const w = D / (D + (HF - y * HF / WH)); return [VW / 2 + (x - WW / 2) * 0.98 * w, TOP + (BOT - TOP) * (w - wFar) / (1 - wFar), w] }

class Ent {
  constructor(x, y, team, n, sp = 1) { this.x = x; this.y = y; this.tx = x; this.ty = y; this.team = team; this.n = n; this.sp = sp }
  go(x, y) { this.tx = x; this.ty = y }
  step(dt) { const dx = this.tx - this.x, dy = this.ty - this.y, d = Math.hypot(dx, dy); if (d < 1) return; const m = Math.min(d, this.sp * dt * 60); this.x += dx / d * m; this.y += dy / d * m }
}

// ---------- dibujo en perspectiva ----------
const poly = (g, pts, fill, stroke, lw = 2) => { g.beginPath(); pts.forEach(([x, y], i) => { const [a, b] = P(x, y); i ? g.lineTo(a, b) : g.moveTo(a, b) }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill() } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke() } }
const quad = (g, x1, y1, x2, y2, fill, stroke, lw) => poly(g, [[x1, y1], [x2, y1], [x2, y2], [x1, y2]], fill, stroke, lw)
const seg = (g, x1, y1, x2, y2, c = '#fff', lw = 2.2) => { const [a, b, w] = P(x1, y1), [c2, d] = P(x2, y2); g.strokeStyle = c; g.lineWidth = lw * (0.6 + w * .5); g.beginPath(); g.moveTo(a, b); g.lineTo(c2, d); g.stroke() }
const ring = (g, cx, cy, rx, ry, c = '#fff', a0 = 0, a1 = Math.PI * 2, lw = 2.2) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = a0 + (a1 - a0) * i / 40, [x, y] = P(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); i ? g.lineTo(x, y) : g.moveTo(x, y) } g.stroke() }
const post = (g, x, y, h, c = '#fff', lw = 3) => { const [a, b, w] = P(x, y); g.strokeStyle = c; g.lineWidth = lw * w; g.beginPath(); g.moveTo(a, b); g.lineTo(a, b - h * w); g.stroke() }
const rrectPts = (x1, y1, x2, y2, r) => { const o = []; [[x1 + r, y1 + r, Math.PI, 1.5 * Math.PI], [x2 - r, y1 + r, 1.5 * Math.PI, 2 * Math.PI], [x2 - r, y2 - r, 0, .5 * Math.PI], [x1 + r, y2 - r, .5 * Math.PI, Math.PI]].forEach(([cx, cy, a0, a1]) => { for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * .7]) } }); return o }

// muñeco (camiseta, short, cabeza) escalado por profundidad
const SKIN = ['#e0ac69', '#c68642', '#f1c27d', '#8d5524']
// fotos de los jugadores (de las alineaciones): se asignan a los muñecos en orden; si no cargan se dibuja la cabeza normal
let SP = '', PH = [[], []], PHN = [0, 0]
const IMG = new Map()
const imgOf = u => { let i = IMG.get(u); if (!i) { i = new Image(); i.referrerPolicy = 'no-referrer'; i.onerror = () => { i.bad = 1 }; i.src = u; IMG.set(u, i) } return i.complete && i.naturalWidth && !i.bad ? i : null }
const head = (g, e, x, y, s, r = 5.2) => {
  const t = e.team ? 1 : 0
  if (e.ph === undefined) { const l = PH[t]; e.ph = l.length ? l[PHN[t]++ % l.length] : '' }
  const im = e.ph && imgOf(e.ph)
  if (im) { const Rr = r * 1.35 * s; g.save(); g.beginPath(); g.arc(x, y, Rr, 0, 7); g.clip(); g.fillStyle = '#dfe6ee'; g.fill(); g.drawImage(im, x - Rr, y - Rr, Rr * 2, Rr * 2); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, s); g.beginPath(); g.arc(x, y, Rr, 0, 7); g.stroke(); return true }
  g.fillStyle = SKIN[e.n % 4]; g.beginPath(); g.arc(x, y, r * s, 0, 7); g.fill(); return false
}
const rc = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
const num = (g, e, x, y, s) => { g.fillStyle = '#fff'; g.font = '700 ' + (7.5 * s).toFixed(1) + 'px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e.n, x, y) }
// muñeco propio de cada deporte (uniforme y equipo), escalado por profundidad
const fig = (g, e, k = 1.5) => {
  const [x, y, w] = P(e.x, e.y), s = w * k, col = e.team ? AWAY : HOME, sk = SKIN[e.n % 4], dk = e.team ? '#7d1d1d' : '#173f8c'
  g.fillStyle = '#0007'; g.beginPath(); g.ellipse(x, y + 1, 10 * s, 3.2 * s, 0, 0, 7); g.fill()
  const sp = SP
  if (sp === 'baloncesto') {
    rc(g, sk, x - 4.6 * s, y - 14 * s, 3.6 * s, 11 * s); rc(g, sk, x + 1 * s, y - 14 * s, 3.6 * s, 11 * s)
    rc(g, '#fff', x - 4.8 * s, y - 5 * s, 3.9 * s, 3 * s); rc(g, '#fff', x + .9 * s, y - 5 * s, 3.9 * s, 3 * s)
    rc(g, col, x - 5 * s, y - 3 * s, 4.4 * s, 3 * s); rc(g, col, x + .6 * s, y - 3 * s, 4.4 * s, 3 * s)
    rc(g, dk, x - 7 * s, y - 24 * s, 14 * s, 11 * s)
    rc(g, sk, x - 11 * s, y - 34 * s, 3.8 * s, 12 * s); rc(g, sk, x + 7.2 * s, y - 34 * s, 3.8 * s, 12 * s)
    g.fillStyle = col; g.beginPath(); g.moveTo(x - 7 * s, y - 35 * s); g.lineTo(x - 3 * s, y - 35 * s); g.lineTo(x, y - 32 * s); g.lineTo(x + 3 * s, y - 35 * s); g.lineTo(x + 7 * s, y - 35 * s); g.lineTo(x + 7.5 * s, y - 23 * s); g.lineTo(x - 7.5 * s, y - 23 * s); g.closePath(); g.fill()
    head(g, e, x, y - 41 * s, s); num(g, e, x, y - 28 * s, s)
  } else if (sp === 'hockey') {
    rc(g, '#111', x - 5.4 * s, y - 14 * s, 4.2 * s, 12 * s); rc(g, '#111', x + 1.2 * s, y - 14 * s, 4.2 * s, 12 * s)
    g.strokeStyle = '#cfd6df'; g.lineWidth = Math.max(1, 1.2 * s); g.beginPath(); g.moveTo(x - 7 * s, y); g.lineTo(x - 1 * s, y); g.moveTo(x + 1 * s, y); g.lineTo(x + 7 * s, y); g.stroke()
    rc(g, col, x - 8 * s, y - 33 * s, 16 * s, 19 * s); rc(g, '#fff', x - 8 * s, y - 24 * s, 16 * s, 2.4 * s); rc(g, dk, x - 8 * s, y - 14 * s, 16 * s, 2 * s)
    rc(g, col, x - 12 * s, y - 33 * s, 4.4 * s, 12 * s); rc(g, '#222', x - 12.4 * s, y - 22 * s, 5 * s, 3.4 * s)
    g.strokeStyle = '#d7a65a'; g.lineWidth = Math.max(1.4, 2 * s); g.beginPath(); g.moveTo(x + 9 * s, y - 24 * s); g.lineTo(x + 15 * s, y - 1 * s); g.stroke(); g.strokeStyle = '#111'; g.lineWidth = Math.max(1.6, 2.6 * s); g.beginPath(); g.moveTo(x + 15 * s, y - 1 * s); g.lineTo(x + 21 * s, y - 1 * s); g.stroke()
    rc(g, '#222', x + 7.6 * s, y - 27 * s, 4.4 * s, 4 * s)
    const ph = head(g, e, x, y - 39 * s, s, 5.4); if (!ph) { g.fillStyle = col; g.beginPath(); g.arc(x, y - 40 * s, 6.4 * s, Math.PI, 0); g.fill(); rc(g, col, x - 6.4 * s, y - 40.4 * s, 12.8 * s, 3 * s); g.strokeStyle = '#ffffffaa'; g.lineWidth = Math.max(.8, .9 * s); g.strokeRect(x - 4.4 * s, y - 38 * s, 8.8 * s, 6 * s) }
    num(g, e, x, y - 20 * s, s)
  } else if (sp === 'nfl') {
    rc(g, '#eee', x - 6 * s, y - 23 * s, 12 * s, 21 * s); rc(g, col, x - 6 * s, y - 14 * s, 12 * s, 2 * s); rc(g, '#111', x - 6.6 * s, y - 3 * s, 5.6 * s, 3 * s); rc(g, '#111', x + 1 * s, y - 3 * s, 5.6 * s, 3 * s)
    g.fillStyle = col; g.beginPath(); g.moveTo(x - 14 * s, y - 31 * s); g.quadraticCurveTo(x, y - 37 * s, x + 14 * s, y - 31 * s); g.lineTo(x + 11 * s, y - 22 * s); g.lineTo(x - 11 * s, y - 22 * s); g.closePath(); g.fill()
    rc(g, col, x - 8 * s, y - 24 * s, 16 * s, 3 * s); rc(g, '#ffffff55', x - 14 * s, y - 31 * s, 28 * s, 1.6 * s)
    num(g, e, x, y - 27 * s, s)
    const ph = head(g, e, x, y - 40 * s, s, 5.6); if (!ph) { g.fillStyle = col; g.beginPath(); g.arc(x, y - 40.5 * s, 6.6 * s, 0, 7); g.fill(); g.strokeStyle = '#ddd'; g.lineWidth = Math.max(.8, s); g.beginPath(); g.moveTo(x + 1 * s, y - 38 * s); g.lineTo(x + 7 * s, y - 38 * s); g.moveTo(x + 1 * s, y - 35.5 * s); g.lineTo(x + 6.5 * s, y - 35.5 * s); g.moveTo(x + 5 * s, y - 38 * s); g.lineTo(x + 5 * s, y - 34 * s); g.stroke() }
  } else if (sp === 'tenis') {
    rc(g, sk, x - 4.4 * s, y - 15 * s, 3.4 * s, 13 * s); rc(g, sk, x + 1 * s, y - 15 * s, 3.4 * s, 13 * s); rc(g, '#f4f4f4', x - 5.4 * s, y - 3.4 * s, 4.6 * s, 3.4 * s); rc(g, '#f4f4f4', x + .8 * s, y - 3.4 * s, 4.6 * s, 3.4 * s)
    rc(g, '#f4f4f4', x - 6 * s, y - 24 * s, 12 * s, 10 * s); rc(g, col, x - 6 * s, y - 24 * s, 12 * s, 1.6 * s)
    rc(g, '#f4f4f4', x - 6.4 * s, y - 34 * s, 12.8 * s, 11 * s); rc(g, col, x - 6.4 * s, y - 34 * s, 12.8 * s, 2 * s)
    rc(g, sk, x - 10 * s, y - 33 * s, 3.6 * s, 10 * s); rc(g, sk, x + 6.4 * s, y - 33 * s, 3.6 * s, 10 * s)
    g.strokeStyle = '#333'; g.lineWidth = Math.max(1, 1.4 * s); g.beginPath(); g.moveTo(x + 8 * s, y - 24 * s); g.lineTo(x + 14 * s, y - 36 * s); g.stroke()
    g.strokeStyle = '#e8e8e8'; g.lineWidth = Math.max(1, 1.8 * s); g.beginPath(); g.ellipse(x + 16 * s, y - 42 * s, 5 * s, 7 * s, .4, 0, 7); g.stroke(); g.strokeStyle = '#ffffff55'; g.lineWidth = .5; g.beginPath(); g.moveTo(x + 12.5 * s, y - 45 * s); g.lineTo(x + 19.5 * s, y - 39 * s); g.moveTo(x + 13 * s, y - 39 * s); g.lineTo(x + 19 * s, y - 45 * s); g.stroke()
    const ph = head(g, e, x, y - 40 * s, s); if (!ph) { rc(g, col, x - 5.4 * s, y - 43.6 * s, 10.8 * s, 3 * s); rc(g, col, x + 1 * s, y - 41 * s, 8 * s, 1.8 * s) }
  } else if (sp === 'beisbol') {
    rc(g, '#e9e9e9', x - 5.4 * s, y - 22 * s, 4.8 * s, 20 * s); rc(g, '#e9e9e9', x + .6 * s, y - 22 * s, 4.8 * s, 20 * s); rc(g, col, x - 5.6 * s, y - 5 * s, 5 * s, 2 * s); rc(g, col, x + .6 * s, y - 5 * s, 5 * s, 2 * s); rc(g, '#111', x - 6.6 * s, y - 2.6 * s, 5.8 * s, 2.6 * s); rc(g, '#111', x + .8 * s, y - 2.6 * s, 5.8 * s, 2.6 * s)
    rc(g, '#f1f1f1', x - 7 * s, y - 34 * s, 14 * s, 13 * s); rc(g, '#222', x - 7 * s, y - 23 * s, 14 * s, 1.6 * s); rc(g, col, x - 7 * s, y - 34 * s, 14 * s, 2 * s)
    rc(g, '#f1f1f1', x - 11 * s, y - 33 * s, 4 * s, 11 * s); rc(g, '#f1f1f1', x + 7 * s, y - 33 * s, 4 * s, 11 * s)
    g.fillStyle = '#7a4a22'; g.beginPath(); g.arc(x - 12 * s, y - 21 * s, 3.8 * s, 0, 7); g.fill()
    g.strokeStyle = '#c7a46b'; g.lineWidth = Math.max(1.4, 2.2 * s); g.beginPath(); g.moveTo(x + 10 * s, y - 24 * s); g.lineTo(x + 15 * s, y - 50 * s); g.stroke()
    num(g, e, x, y - 28 * s, s)
    const ph = head(g, e, x, y - 40 * s, s); if (!ph) { g.fillStyle = col; g.beginPath(); g.arc(x, y - 41.4 * s, 5.5 * s, Math.PI, 0); g.fill(); rc(g, col, x - 5.5 * s, y - 41.8 * s, 14 * s, 1.8 * s) }
  } else if (sp === 'mma') {
    rc(g, sk, x - 4.6 * s, y - 14 * s, 3.8 * s, 13 * s); rc(g, sk, x + .8 * s, y - 14 * s, 3.8 * s, 13 * s); rc(g, sk, x - 6 * s, y - 2 * s, 5 * s, 2 * s); rc(g, sk, x + 1 * s, y - 2 * s, 5 * s, 2 * s)
    rc(g, col, x - 6.6 * s, y - 25 * s, 13.2 * s, 12 * s); rc(g, '#fff', x - 6.6 * s, y - 25 * s, 13.2 * s, 1.8 * s)
    g.fillStyle = sk; g.beginPath(); g.moveTo(x - 7.4 * s, y - 34 * s); g.lineTo(x + 7.4 * s, y - 34 * s); g.lineTo(x + 6 * s, y - 24 * s); g.lineTo(x - 6 * s, y - 24 * s); g.closePath(); g.fill(); g.strokeStyle = '#0003'; g.lineWidth = Math.max(.6, .7 * s); g.beginPath(); g.moveTo(x, y - 33 * s); g.lineTo(x, y - 25 * s); g.moveTo(x - 4 * s, y - 29 * s); g.lineTo(x + 4 * s, y - 29 * s); g.stroke()
    g.strokeStyle = sk; g.lineWidth = Math.max(2, 3.4 * s); g.beginPath(); g.moveTo(x - 7 * s, y - 32 * s); g.lineTo(x - 11 * s, y - 28 * s); g.lineTo(x - 7 * s, y - 36 * s); g.moveTo(x + 7 * s, y - 32 * s); g.lineTo(x + 11 * s, y - 28 * s); g.lineTo(x + 7 * s, y - 36 * s); g.stroke()
    g.fillStyle = e.team ? '#b21f1f' : '#1f4fb2'; g.beginPath(); g.arc(x - 7 * s, y - 37 * s, 3.4 * s, 0, 7); g.arc(x + 7 * s, y - 37 * s, 3.4 * s, 0, 7); g.fill()
    const ph = head(g, e, x, y - 41 * s, s, 5.2); if (!ph) { g.fillStyle = '#222'; g.beginPath(); g.arc(x, y - 42.6 * s, 5.2 * s, Math.PI, 0); g.fill() }
  } else {
    g.fillStyle = '#111'; g.fillRect(x - 5 * s, y - 13 * s, 4 * s, 12 * s); g.fillRect(x + 1 * s, y - 13 * s, 4 * s, 12 * s)
    rc(g, '#f2f2f2', x - 6.5 * s, y - 19 * s, 13 * s, 7 * s); rc(g, col, x - 7.5 * s, y - 33 * s, 15 * s, 14 * s); head(g, e, x, y - 39 * s, s); num(g, e, x, y - 26 * s, s)
  }
}
const ball3 = (g, bx, by, h = 0, r = 7, col = '#f5f5f5', line = '#222') => {
  const [x, y, w] = P(bx, by), s = w * 1.5
  g.fillStyle = '#0007'; g.beginPath(); g.ellipse(x, y + 1, r * 1.1 * s, r * .35 * s, 0, 0, 7); g.fill()
  g.fillStyle = col; g.beginPath(); g.arc(x, y - (r + h) * s, r * s, 0, 7); g.fill(); g.strokeStyle = line; g.lineWidth = Math.max(.8, s); g.stroke()
}
// brillo de estadio sobre la cancha: lejos oscuro, cerca claro (da profundidad), una sola vez por cuadro
const sheen = g => { if (g.__sh) return; g.__sh = 1; const [a, b] = P(0, 0), [c, d] = P(WW, 0), [e, f] = P(WW, WH), [h, i] = P(0, WH)
  const gr = g.createLinearGradient(0, TOP, 0, BOT); gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(.5, 'rgba(0,0,0,.05)'); gr.addColorStop(1, 'rgba(255,255,255,.14)')
  g.fillStyle = gr; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineTo(e, f); g.lineTo(h, i); g.closePath(); g.fill() }
// grosor de la cancha (borde cercano) y sombra
const slab = g => { const [e, f, w] = P(980, 400), [h, i] = P(20, 400); g.fillStyle = '#0a1a14'; g.beginPath(); g.moveTo(h, i); g.lineTo(e, f); g.lineTo(e - 8, f + 20 * w); g.lineTo(h + 8, i + 20 * w); g.closePath(); g.fill(); g.fillStyle = '#0006'; g.beginPath(); g.moveTo(h + 8, i + 20 * w); g.lineTo(e - 8, f + 20 * w); g.lineTo(e - 18, f + 30 * w); g.lineTo(h + 18, i + 30 * w); g.closePath(); g.fill() }
const drawAll = (g, ents) => { sheen(g); ents.slice().sort((a, b) => a.y - b.y).forEach(e => fig(g, e)) }

// ---------- estadio de fondo (se dibuja una sola vez) ----------
const stadium = () => {
  const c = document.createElement('canvas'); c.width = VW; c.height = VH; const g = c.getContext('2d')
  const sky = g.createLinearGradient(0, 0, 0, VH); sky.addColorStop(0, '#0a1830'); sky.addColorStop(.55, '#2a4670'); sky.addColorStop(1, '#0b1a2c'); g.fillStyle = sky; g.fillRect(0, 0, VW, VH)
  const cr = document.createElement('canvas'); cr.width = VW; cr.height = VH; const h = cr.getContext('2d')
  for (let i = 0; i < 2600; i++) { const x = Math.random() * VW, y = 14 + Math.random() * (TOP - 12), t = Math.random(); h.fillStyle = t < .3 ? '#8fb0d8' : t < .55 ? '#c9d6e8' : t < .8 ? '#5b7fb0' : '#e8c9a0'; h.beginPath(); h.arc(x, y, 1.7, 0, 7); h.fill() }
  g.filter = 'blur(1.1px)'; g.drawImage(cr, 0, 0); g.filter = 'none'
  const sh = g.createLinearGradient(0, 0, 0, TOP + 4); sh.addColorStop(0, 'rgba(5,10,18,.9)'); sh.addColorStop(1, 'rgba(5,10,18,.2)'); g.fillStyle = sh; g.fillRect(0, 0, VW, TOP + 4)
  const bk = document.createElement('canvas'); bk.width = VW; bk.height = VH; const q = bk.getContext('2d'); for (let i = 0; i < 26; i++) { q.fillStyle = 'rgba(223,234,255,' + R(.08, .3).toFixed(2) + ')'; q.beginPath(); q.arc(Math.random() * VW, R(8, 92), R(3, 10), 0, 7); q.fill() } g.filter = 'blur(4px)'; g.drawImage(bk, 0, 0); g.filter = 'none'
  g.fillStyle = 'rgba(4,7,13,.7)'; g.fillRect(0, 0, VW, 16)
  ;[190, 500, 810].forEach(x => { const gl = g.createRadialGradient(x, 10, 0, x, 10, 120); gl.addColorStop(0, 'rgba(255,255,255,.55)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.beginPath(); g.arc(x, 10, 120, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.2; for (let a = 0; a < 180; a += 30) { const r = a * Math.PI / 180; g.beginPath(); g.moveTo(x - 70 * Math.cos(r), 10 - 70 * Math.sin(r)); g.lineTo(x + 70 * Math.cos(r), 10 + 70 * Math.sin(r)); g.stroke() } g.fillStyle = '#fff'; [-12, -4, 4, 12].forEach(o => { g.beginPath(); g.arc(x + o, 10, 3.4, 0, 7); g.fill() }) })
  g.fillStyle = '#0b1626'; g.fillRect(0, TOP - 3, VW, VH - TOP + 3)
  return c
}
// marco oscuro y vallas del lado lejano
const frame = (g, text) => {
  const [a, b] = P(-18, -14), [c, d] = P(WW + 18, -14), [e, f] = P(WW + 18, WH + 24), [h, i] = P(-18, WH + 24)
  g.fillStyle = '#1b212b'; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineTo(e, f); g.lineTo(h, i); g.closePath(); g.fill()
  const [fx0, fy, fw] = P(0, 0), [fx1] = P(WW, 0), n = 7
  for (let k = 0; k < n; k++) { const x1 = fx0 - 14 + (fx1 - fx0 + 28) * k / n, x2 = fx0 - 14 + (fx1 - fx0 + 28) * (k + 1) / n, hh = 11 * fw; g.fillStyle = k % 2 ? '#101722' : '#172233'; g.fillRect(x1, fy - 3 - hh, x2 - x1, hh); g.fillStyle = k % 2 ? '#1fe07a' : '#fff'; g.font = '800 ' + (8.5 * fw).toFixed(1) + 'px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k % 2 ? '●' : text, (x1 + x2) / 2, fy - 3 - hh * .45) }
}
const vignette = g => { const v = g.createRadialGradient(VW / 2, 330, 80, VW / 2, 330, 560); v.addColorStop(0, 'rgba(255,255,255,.10)'); v.addColorStop(1, 'rgba(0,0,0,.38)'); g.fillStyle = v; g.fillRect(0, TOP, VW, VH - TOP) }

const scene = (draw, ads = 'WORBITA') => { let bg; return (g, dt) => { bg ||= stadium(); g.__sh = 0; g.drawImage(bg, 0, 0); frame(g, ads); slab(g); draw(g, dt); vignette(g) } }

// ---------- baloncesto ----------
const basket = () => {
  const E = Array.from({ length: 10 }, (_, i) => new Ent(250 + (i % 5) * 110, 80 + Math.floor(i / 5) * 60 + (i % 5) * 40, i >= 5 ? 1 : 0, (i % 5) + 4, 2.2))
  let hold = 0, t = 0, shot = null, att = 1
  const next = () => { att = 1 - att; hold = E.findIndex((p, i) => p.team === att && i % 5 === 0); shot = null }
  next()
  return scene((g, dt) => {
    for (let x = 20; x < 980; x += 60) quad(g, x, 20, x + 60, 400, ((x - 20) / 60) % 2 ? '#c08847' : '#b27b3a')
    quad(g, 20, 20, 980, 400, null, '#fff', 2.5); seg(g, 500, 20, 500, 400); ring(g, 500, 210, 55, 50)
    ;[0, 1].forEach(s => { const d = s ? -1 : 1, x = s ? 980 : 20; quad(g, x, 130, x + d * 190, 290, null, '#fff', 2.2); ring(g, x + d * 190, 210, 55, 50, '#fff', -Math.PI / 2 * d + (d < 0 ? Math.PI : 0), Math.PI / 2 * d + (d < 0 ? Math.PI : 0)); ring(g, x + d * 52, 210, 300, 190, '#fff', -1.0 + (d < 0 ? Math.PI : 0), 1.0 + (d < 0 ? Math.PI : 0)) })
    ;[40, 960].forEach(x => { post(g, x, 210, 34, '#e5e5e5', 4); const [a, b, w] = P(x + (x < 500 ? 22 : -22), 210); g.strokeStyle = '#ff6b2b'; g.lineWidth = 3 * w; g.beginPath(); g.ellipse(a, b - 36 * w, 9 * w, 3.5 * w, 0, 0, 7); g.stroke() })
    t += dt; const gx = att ? 60 : 940
    E.forEach((p, i) => { if (p.team === att) { if (i === hold) p.go(cl(p.x + (gx - p.x) * .02, 30, 970), p.y + (210 - p.y) * .02); else if (Math.random() < .02) p.go(cl(gx + (att ? 1 : -1) * R(80, 330), 50, 950), R(60, 360)) } else if (Math.random() < .03) { const q = E[hold]; p.go(cl(q.x + R(-70, 70), 40, 960), cl(q.y + R(-70, 70), 40, 380)) } p.step(dt) })
    if (!shot && t > 1.2) { t = 0; if (Math.hypot(E[hold].x - gx, E[hold].y - 210) < 280 && Math.random() < .5) shot = { x: E[hold].x, y: E[hold].y, k: 0, m: (Math.random() < .5 ? -1 : 1) * R(52, 85) }; else { const m = E.map((p, i) => [p, i]).filter(([p, i]) => p.team === att && i !== hold); hold = m[Math.floor(Math.random() * m.length)][1] } }
    drawAll(g, E); const b = E[hold]
    if (shot) { shot.k += dt * 1.1; const k = Math.min(shot.k, 1); ball3(g, shot.x + (gx - shot.x) * k, shot.y + (210 + shot.m - shot.y) * k, 20 + Math.sin(k * Math.PI) * 70, 6, '#ff8a2b'); if (shot.k > 1.4) next() } else ball3(g, b.x + 14, b.y + 4, 14, 6, '#ff8a2b')
  })
}

// ---------- hockey ----------
const hockey = () => {
  const E = Array.from({ length: 12 }, (_, i) => new Ent(220 + (i % 6) * 110, 90 + Math.floor(i / 6) * 150, i >= 6 ? 1 : 0, (i % 6) + 8, 2.6))
  let hold = 0, t = 0, shot = null, att = 1
  const next = () => { att = 1 - att; hold = E.findIndex((p, i) => p.team === att && i % 6 === 2); shot = null }
  next(); const rink = rrectPts(20, 20, 980, 400, 90)
  return scene((g, dt) => {
    poly(g, rink, '#e3f2fd', '#9fc4e0', 3); seg(g, 500, 20, 500, 400, '#d33', 4); seg(g, 350, 20, 350, 400, '#2b6fd6', 4); seg(g, 650, 20, 650, 400, '#2b6fd6', 4); ring(g, 500, 210, 55, 45, '#d33')
    seg(g, 70, 30, 70, 390, '#d33', 2); seg(g, 930, 30, 930, 390, '#d33', 2); ;[[250, 110], [250, 310], [750, 110], [750, 310]].forEach(([x, y]) => ring(g, x, y, 38, 32, '#d33'))
    ;[70, 930].forEach(x => { quad(g, x - 10, 185, x + 10, 235, '#d33'); post(g, x - 10, 185, 18, '#fff', 3); post(g, x - 10, 235, 18, '#fff', 3) })
    t += dt; const gx = att ? 70 : 930
    E.forEach((p, i) => { if (p.team === att) { if (i === hold) p.go(p.x + (gx - p.x) * .03, p.y + (210 - p.y) * .02); else if (Math.random() < .03) p.go(cl(gx + (att ? 1 : -1) * R(60, 360), 50, 950), R(60, 360)) } else if (Math.random() < .04) { const q = E[hold]; p.go(cl(q.x + R(-80, 80), 45, 955), cl(q.y + R(-80, 80), 45, 375)) } p.step(dt) })
    if (!shot && t > .9) { t = 0; if (Math.abs(E[hold].x - gx) < 330 && Math.random() < .55) shot = { x: E[hold].x, y: E[hold].y, k: 0, m: (Math.random() < .5 ? -1 : 1) * R(48, 75) }; else { const m = E.map((p, i) => [p, i]).filter(([p, i]) => p.team === att && i !== hold); hold = m[Math.floor(Math.random() * m.length)][1] } }
    drawAll(g, E); const b = E[hold]
    if (shot) { shot.k += dt * 2.2; const k = Math.min(shot.k, 1); ball3(g, shot.x + (gx - shot.x) * k, shot.y + (210 + shot.m - shot.y) * k, 2, 4.5, '#111', '#000'); if (shot.k > 1.5) next() } else ball3(g, b.x + 14, b.y + 4, 0, 4.5, '#111', '#000')
  })
}

// ---------- fútbol americano ----------
const nfl = () => {
  const O = Array.from({ length: 11 }, (_, i) => new Ent(0, 0, 0, i + 1, 2)), Dd = Array.from({ length: 11 }, (_, i) => new Ent(0, 0, 1, i + 1, 2))
  let phase = 0, t = 0, los = 300, dir = 1, bx = 300, by = 210
  const lineup = () => { dir = Math.random() < .5 ? 1 : -1; los = dir > 0 ? R(200, 450) : R(550, 800)
    O.forEach((p, i) => { const row = i < 5 ? 0 : i < 8 ? 1 : 2; p.x = los - dir * (row ? 22 + row * 18 : 10); p.y = row === 0 ? 130 + i * 40 : 210 + (i - 6.5) * 55; p.tx = p.x; p.ty = p.y })
    Dd.forEach((p, i) => { const row = i < 4 ? 0 : i < 8 ? 1 : 2; p.x = los + dir * (14 + row * 34); p.y = row === 0 ? 140 + i * 46 : 210 + (i - 6) * 48; p.tx = p.x; p.ty = p.y }); bx = los - dir * 14; by = 210; phase = 0; t = 0 }
  lineup()
  return scene((g, dt) => {
    for (let x = 70; x < 930; x += 86) quad(g, x, 20, x + 86, 400, ((x - 70) / 86) % 2 ? '#2f8240' : '#2a7536')
    quad(g, 20, 20, 70, 400, '#1b3f8a'); quad(g, 930, 20, 980, 400, '#8a1b1b'); quad(g, 20, 20, 980, 400, null, '#fff', 2.5)
    for (let x = 70; x <= 930; x += 86) seg(g, x, 20, x, 400, '#ffffffaa', 1.8); seg(g, los, 20, los, 400, '#3b82f6', 3.5); seg(g, los + dir * 110, 20, los + dir * 110, 400, '#ffd34d', 3.5)
    ;[20, 980].forEach(x => { post(g, x, 185, 40, '#ffd34d', 3); post(g, x, 235, 40, '#ffd34d', 3) })
    t += dt
    if (phase === 0 && t > 1) { phase = 1; t = 0 }
    if (phase === 1) { O.forEach((p, i) => { if (i < 5) p.go(p.x + dir * 6, p.y); else if (i === 5) p.go(los - dir * 60, 210); else p.go(los + dir * R(150, 300), R(40, 380)) }); Dd.forEach((p, i) => p.go(i < 4 ? p.x - dir * 8 : cl(los - dir * 40, 80, 920), i < 4 ? p.y : 210 + R(-90, 90))); bx += (los - dir * 60 - bx) * .08; by += (210 - by) * .08; if (t > 1.4) { phase = 2; t = 0 } }
    if (phase === 2) { const run = O[5]; run.go(run.x + dir * 90, run.y + R(-40, 40)); Dd.forEach(p => p.go(run.x, run.y)); bx = run.x; by = run.y; if (t > 1.8) lineup() }
    ;[...O, ...Dd].forEach(p => p.step(dt)); drawAll(g, [...O, ...Dd]); ball3(g, bx, by, 18, 6, '#8a4b1f', '#fff')
  })
}

// ---------- tenis ----------
const tenis = () => {
  const A = new Ent(120, 210, 0, 1, 3), B = new Ent(880, 210, 1, 2, 3); let dir = 0, k = 0, sx = 130, sy = 210, ex = 800, ey = 210
  return scene((g, dt) => {
    quad(g, 20, 20, 980, 400, '#2d6a4f'); quad(g, 100, 50, 900, 370, '#2f77c4', '#fff', 2.5); quad(g, 100, 90, 900, 330, null, '#fff', 2); seg(g, 280, 90, 280, 330); seg(g, 720, 90, 720, 330); seg(g, 280, 210, 720, 210)
    k += dt * .85; if (k >= 1) { sx = ex; sy = ey; dir = 1 - dir; ex = dir ? 1000 - R(160, 260) : R(160, 260); ey = 210 + R(-120, 120); k = 0 }
    const x = sx + (ex - sx) * k, y = sy + (ey - sy) * k, h = Math.sin(k * Math.PI) * 55
    A.go(cl(dir ? sx : ex, 110, 360), cl(dir ? sy : ey, 70, 350)); B.go(cl(dir ? ex : sx, 640, 890), cl(dir ? ey : sy, 70, 350)); A.step(dt); B.step(dt)
    drawAll(g, [A, B].filter(p => p.x < 500)); const [nx, ny, nw] = P(500, 210); g.fillStyle = '#ffffffcc'; const [l0, l1] = [P(500, 50), P(500, 370)]
    g.beginPath(); g.moveTo(l0[0], l0[1]); g.lineTo(l1[0], l1[1]); g.lineTo(l1[0], l1[1] - 30 * l1[2]); g.lineTo(l0[0], l0[1] - 30 * l0[2]); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.stroke()
    drawAll(g, [A, B].filter(p => p.x >= 500)); ball3(g, x, y, 6 + h, 5, '#d7f34a')
  })
}

// ---------- béisbol ----------
const beisbol = () => {
  const bs = [[500, 380], [680, 280], [500, 180], [320, 280]]
  const F = [[500, 280, 1], [690, 260, 2], [500, 190, 3], [310, 260, 4], [600, 230, 5], [400, 230, 6], [800, 150, 7], [500, 70, 8], [200, 150, 9]].map(([x, y, n]) => new Ent(x, y, 0, n, 2))
  const run = new Ent(512, 380, 1, 10, 1.8); let phase = 0, t = 0, bx = 500, by = 280, tx = 0, ty = 0, base = 0
  const reset = () => { phase = 0; t = 0; base = 0; run.x = 512; run.y = 380; run.tx = run.x; run.ty = run.y; bx = 500; by = 280 }
  return scene((g, dt) => {
    quad(g, 20, 20, 980, 400, '#2f7d3b'); poly(g, [[500, 395], [700, 280], [500, 165], [300, 280]], '#c99a5b'); poly(g, [[500, 365], [650, 280], [500, 195], [350, 280]], '#34843f')
    seg(g, 500, 395, 980, 20, '#fff', 2.5); seg(g, 500, 395, 20, 20, '#fff', 2.5); bs.forEach(([x, y]) => quad(g, x - 11, y - 8, x + 11, y + 8, '#fff'))
    t += dt
    if (phase === 0 && t > 1.2) { phase = 1; t = 0; tx = 500 + R(-300, 300); ty = R(60, 220) }
    if (phase === 1) { const k = Math.min(t / 1.1, 1); bx = 500 + (tx - 500) * k; by = 280 + (ty - 280) * k; const f = F.slice(1).sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))[0]; f.go(tx, ty); base = Math.min(3, Math.floor(t * 2.2)); const [x, y] = bs[(base + 1) % 4]; run.go(x, y); if (t > 1.6) { phase = 2; t = 0 } }
    if (phase === 2) { run.go(...bs[0]); bx += (500 - bx) * .06; by += (280 - by) * .06; if (t > 1.2) reset() }
    F.forEach(p => p.step(dt)); run.step(dt); drawAll(g, [...F, run]); ball3(g, bx, by, phase === 1 ? 10 + Math.sin(Math.min(t / 1.1, 1) * Math.PI) * 60 : 12, 5, '#fff', '#c33')
  })
}

// ---------- MMA ----------
const mma = () => {
  const A = new Ent(400, 210, 0, 1, 1.4), B = new Ent(600, 210, 1, 2, 1.4); let t = 0, hit = 0
  return scene((g, dt) => {
    poly(g, [[260, 60], [740, 60], [880, 150], [880, 270], [740, 360], [260, 360], [120, 270], [120, 150]], '#4a4f59', '#ef4444', 3.5)
    ring(g, 500, 210, 80, 60, '#ffffff55')
    t += dt; if (t > .5) { t = 0; A.go(500 + R(-140, 40), 210 + R(-100, 100)); B.go(A.x + R(60, 130), A.y + R(-50, 50)); hit = Math.random() < .4 ? .3 : 0 }
    A.step(dt); B.step(dt); drawAll(g, [A, B]); if (hit > 0) { hit -= dt; const [x, y] = P((A.x + B.x) / 2, (A.y + B.y) / 2); g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(x, y - 30, 10 + hit * 40, 0, 7); g.fill() }
  })
}

export const SPORT_TITLES = { baloncesto: 'Baloncesto', hockey: 'Hockey', nfl: 'Fútbol americano', tenis: 'Tenis', beisbol: 'Béisbol', mma: 'MMA' }
const MAKE = { baloncesto: basket, hockey, nfl, tenis, beisbol, mma }
export const hasStage = sp => !!MAKE[sp]

// arranca la animación en un canvas; devuelve una función que la detiene
export const startStage = (cv, sport, photos) => {
  SP = sport; PHN = [0, 0]; PH = [(photos?.h || []).filter(Boolean), (photos?.a || []).filter(Boolean)]
  const draw = MAKE[sport](), g = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2)
  cv.width = VW * dpr; cv.height = VH * dpr; g.scale(dpr, dpr)
  let last = performance.now(), raf = 0, on = true
  const loop = now => { if (!on) return; const dt = Math.min(.05, (now - last) / 1000); last = now; if (!document.hidden && cv.isConnected) draw(g, dt); raf = requestAnimationFrame(loop) }
  raf = requestAnimationFrame(loop)
  return () => { on = false; cancelAnimationFrame(raf) }
}
