// Escenarios animados por deporte (baloncesto, hockey, fútbol americano, tenis, béisbol, MMA).
// Es una animación ilustrativa dibujada en canvas: el marcador, los equipos y el estado son los reales del partido; los movimientos son simulados.
const W = 1000, H = 420
const R = (a, b) => a + Math.random() * (b - a), cl = (v, a, b) => Math.max(a, Math.min(b, v))
const HOME = '#2f6fe0', AWAY = '#e0443a'

class Ent {
  constructor(x, y, team, n, sp = 1) { this.x = x; this.y = y; this.tx = x; this.ty = y; this.team = team; this.n = n; this.sp = sp }
  go(x, y) { this.tx = x; this.ty = y }
  step(dt) { const dx = this.tx - this.x, dy = this.ty - this.y, d = Math.hypot(dx, dy); if (d < 1) return; const m = Math.min(d, this.sp * dt * 60); this.x += dx / d * m; this.y += dy / d * m }
}
const dot = (g, e, r = 11) => {
  g.fillStyle = '#0006'; g.beginPath(); g.ellipse(e.x + 2, e.y + 4, r, r * .55, 0, 0, 7); g.fill()
  g.fillStyle = e.team ? AWAY : HOME; g.beginPath(); g.arc(e.x, e.y, r, 0, 7); g.fill()
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke()
  g.fillStyle = '#fff'; g.font = '700 ' + Math.round(r * .95) + 'px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e.n, e.x, e.y + 1)
}
const ball = (g, x, y, r, col = '#f5f5f5', h = 0) => {
  g.fillStyle = '#0005'; g.beginPath(); g.ellipse(x + 2, y + 5, r, r * .5, 0, 0, 7); g.fill()
  g.fillStyle = col; g.beginPath(); g.arc(x, y - h, r, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 1.2; g.stroke()
}
const line = (g, x1, y1, x2, y2, w = 3, c = '#fff') => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke() }
const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h) }
const vignette = g => { const v = g.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, W * .62); v.addColorStop(0, 'rgba(255,255,255,.10)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = v; g.fillRect(0, 0, W, H) }

// ---------- baloncesto ----------
const basket = () => {
  const P = Array.from({ length: 10 }, (_, i) => new Ent(250 + (i % 5) * 110, 80 + Math.floor(i / 5) * 60 + (i % 5) * 40, i >= 5 ? 1 : 0, (i % 5) + 4, 2.2))
  let hold = 0, t = 0, shot = null, att = 0
  const resetPlay = () => { att = 1 - att; hold = P.findIndex((p, i) => p.team === att && i % 5 === 0); shot = null }
  resetPlay()
  return (g, dt) => {
    g.fillStyle = '#b9803f'; g.fillRect(0, 0, W, H); for (let x = 0; x < W; x += 50) { g.fillStyle = x % 100 ? '#c08847' : '#b27b3a'; g.fillRect(x, 0, 50, H) }
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(20, 20, W - 40, H - 40); line(g, W / 2, 20, W / 2, H - 20); g.beginPath(); g.arc(W / 2, H / 2, 55, 0, 7); g.stroke()
    ;[0, 1].forEach(s => { const x = s ? W - 20 : 20, d = s ? -1 : 1; g.strokeRect(s ? W - 20 - 190 : 20, H / 2 - 80, 190, 160); g.beginPath(); g.arc(x + d * 190, H / 2, 55, -Math.PI / 2 * d, Math.PI / 2 * d, d < 0); g.stroke(); g.beginPath(); g.arc(x + d * 52, H / 2, 210, -1.15 * d + (d < 0 ? Math.PI : 0), 1.15 * d + (d < 0 ? Math.PI : 0), false); g.stroke()
      g.fillStyle = '#ff6b2b'; g.beginPath(); g.arc(x + d * 38, H / 2, 9, 0, 7); g.fill(); line(g, x + d * 18, H / 2 - 22, x + d * 18, H / 2 + 22, 4) })
    t += dt
    const gx = att ? 58 : W - 58
    P.forEach((p, i) => { if (p.team === att) { if (i === hold) p.go(clamp3(p.x + (gx - p.x) * .02), p.y + (H / 2 - p.y) * .02); else if (Math.random() < .02) p.go(cl(gx + (att ? 1 : -1) * R(80, 330), 50, W - 50), R(60, H - 60)) } else if (Math.random() < .03) { const q = P[hold]; p.go(cl(q.x + R(-70, 70), 40, W - 40), cl(q.y + R(-70, 70), 40, H - 40)) } p.step(dt) })
    if (!shot && t > 1.2) { t = 0; if (Math.hypot(P[hold].x - gx, P[hold].y - H / 2) < 260 && Math.random() < .5) shot = { x: P[hold].x, y: P[hold].y, k: 0 }; else { const mates = P.map((p, i) => [p, i]).filter(([p, i]) => p.team === att && i !== hold); hold = mates[Math.floor(Math.random() * mates.length)][1] } }
    P.forEach(p => dot(g, p)); const b = P[hold]
    if (shot) { shot.k += dt * 1.1; const k = Math.min(shot.k, 1), x = shot.x + (gx - shot.x) * k, y = shot.y + (H / 2 - shot.y) * k; ball(g, x, y, 7, '#ff8a2b', Math.sin(k * Math.PI) * 70); if (shot.k > 1.4) resetPlay() } else ball(g, b.x + 12, b.y + 8, 7, '#ff8a2b')
    vignette(g)
  }
}
const clamp3 = v => cl(v, 30, W - 30)

// ---------- hockey ----------
const hockey = () => {
  const P = Array.from({ length: 12 }, (_, i) => new Ent(220 + (i % 6) * 110, 90 + Math.floor(i / 6) * 150, i >= 6 ? 1 : 0, (i % 6) + 8, 2.6))
  let hold = 0, t = 0, shot = null, att = 0
  const next = () => { att = 1 - att; hold = P.findIndex((p, i) => p.team === att && i % 6 === 2); shot = null }
  next()
  return (g, dt) => {
    const ice = g.createLinearGradient(0, 0, 0, H); ice.addColorStop(0, '#e9f6ff'); ice.addColorStop(1, '#cfe6f7'); g.fillStyle = '#0a1624'; g.fillRect(0, 0, W, H); g.fillStyle = ice; rrect(g, 20, 20, W - 40, H - 40, 90); g.fill()
    g.save(); rrect(g, 20, 20, W - 40, H - 40, 90); g.clip(); line(g, W / 2, 20, W / 2, H - 20, 6, '#d33'); line(g, W / 2 - 150, 20, W / 2 - 150, H - 20, 6, '#2b6fd6'); line(g, W / 2 + 150, 20, W / 2 + 150, H - 20, 6, '#2b6fd6')
    g.strokeStyle = '#d33'; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, H / 2, 55, 0, 7); g.stroke(); line(g, 70, 20, 70, H - 20, 3, '#d33'); line(g, W - 70, 20, W - 70, H - 20, 3, '#d33')
    ;[[250, 120], [250, H - 120], [W - 250, 120], [W - 250, H - 120]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 38, 0, 7); g.stroke() }); g.restore()
    ;[70, W - 70].forEach(x => { g.fillStyle = '#d33'; g.fillRect(x - 6, H / 2 - 24, 12, 48) })
    t += dt; const gx = att ? 70 : W - 70
    P.forEach((p, i) => { if (p.team === att) { if (i === hold) p.go(p.x + (gx - p.x) * .03, p.y + (H / 2 - p.y) * .02); else if (Math.random() < .03) p.go(cl(gx + (att ? 1 : -1) * R(60, 360), 50, W - 50), R(60, H - 60)) } else if (Math.random() < .04) { const q = P[hold]; p.go(cl(q.x + R(-80, 80), 45, W - 45), cl(q.y + R(-80, 80), 45, H - 45)) } p.step(dt) })
    if (!shot && t > .9) { t = 0; if (Math.abs(P[hold].x - gx) < 330 && Math.random() < .55) shot = { x: P[hold].x, y: P[hold].y, k: 0 }; else { const m = P.map((p, i) => [p, i]).filter(([p, i]) => p.team === att && i !== hold); hold = m[Math.floor(Math.random() * m.length)][1] } }
    P.forEach(p => dot(g, p, 12)); const b = P[hold]
    if (shot) { shot.k += dt * 2.2; const k = Math.min(shot.k, 1); ball(g, shot.x + (gx - shot.x) * k, shot.y + (H / 2 + R(-1, 1) - shot.y) * k, 5, '#111'); if (shot.k > 1.5) next() } else ball(g, b.x + 12, b.y + 6, 5, '#111')
    vignette(g)
  }
}

// ---------- fútbol americano ----------
const nfl = () => {
  const O = Array.from({ length: 11 }, (_, i) => new Ent(0, 0, 0, i + 1, 2)), D = Array.from({ length: 11 }, (_, i) => new Ent(0, 0, 1, i + 1, 2))
  let phase = 0, t = 0, los = 300, dir = 1, bx = 300, by = H / 2
  const lineup = () => { dir = Math.random() < .5 ? 1 : -1; los = dir > 0 ? R(200, 450) : R(550, 800); O.forEach((p, i) => { const row = i < 5 ? 0 : i < 8 ? 1 : 2; p.x = los - dir * (row ? 22 + row * 18 : 10); p.y = row === 0 ? H / 2 - 80 + i * 40 : H / 2 + (i - 6.5) * 55; p.tx = p.x; p.ty = p.y })
    D.forEach((p, i) => { const row = i < 4 ? 0 : i < 8 ? 1 : 2; p.x = los + dir * (14 + row * 34); p.y = row === 0 ? H / 2 - 70 + i * 46 : H / 2 + ((i - 6) * 48); p.tx = p.x; p.ty = p.y }); bx = los - dir * 14; by = H / 2; phase = 0; t = 0 }
  lineup()
  return (g, dt) => {
    g.fillStyle = '#2d7c3a'; g.fillRect(0, 0, W, H); for (let x = 0; x < W; x += 80) { g.fillStyle = (x / 80) % 2 ? '#2f8240' : '#2a7536'; g.fillRect(x, 0, 80, H) }
    g.fillStyle = '#1b3f8a'; g.fillRect(0, 0, 70, H); g.fillStyle = '#8a1b1b'; g.fillRect(W - 70, 0, 70, H)
    for (let x = 70; x <= W - 70; x += 86) line(g, x, 0, x, H, 2, '#ffffffaa'); line(g, los, 0, los, H, 4, '#3b82f6'); line(g, los + dir * 110, 0, los + dir * 110, H, 4, '#ffd34d')
    t += dt
    if (phase === 0 && t > 1) { phase = 1; t = 0 }
    if (phase === 1) { O.forEach((p, i) => { if (i < 5) p.go(p.x + dir * 6, p.y); else if (i === 5) p.go(los - dir * 60, H / 2); else p.go(los + dir * R(150, 300), R(40, H - 40)) }); D.forEach((p, i) => p.go(i < 4 ? p.x - dir * 8 : cl(los - dir * 40, 80, W - 80), i < 4 ? p.y : H / 2 + R(-90, 90))); bx += (los - dir * 60 - bx) * .08; by += (H / 2 - by) * .08; if (t > 1.4) { phase = 2; t = 0 } }
    if (phase === 2) { const run = O[5]; run.go(run.x + dir * 90, run.y + R(-40, 40)); D.forEach(p => p.go(run.x, run.y)); bx = run.x; by = run.y; if (t > 1.8) lineup() }
    ;[...O, ...D].forEach(p => { p.step(dt) }); [...O, ...D].forEach(p => dot(g, p, 10)); ball(g, bx, by, 7, '#8a4b1f'); vignette(g)
  }
}

// ---------- tenis ----------
const tenis = () => {
  const A = new Ent(120, H / 2, 0, 1, 3), B = new Ent(W - 120, H / 2, 1, 2, 3); let bx = 200, by = H / 2, dir = 1, k = 0, fx = 0, fy = 0, sx = 200, sy = H / 2, ex = 800, ey = H / 2
  const serve = () => { dir = 1 - dir; sx = dir ? 130 : W - 130; sy = H / 2 + R(-90, 90); ex = dir ? W - 160 : 160; ey = H / 2 + R(-120, 120); k = 0 }
  serve()
  return (g, dt) => {
    g.fillStyle = '#2d6a4f'; g.fillRect(0, 0, W, H); g.fillStyle = '#2f77c4'; g.fillRect(70, 40, W - 140, H - 80)
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(70, 40, W - 140, H - 80); g.strokeRect(70, 90, W - 140, H - 180); line(g, 250, 90, 250, H - 90); line(g, W - 250, 90, W - 250, H - 90); line(g, 250, H / 2, W - 250, H / 2)
    line(g, W / 2, 28, W / 2, H - 28, 6, '#f4f4f4'); line(g, W / 2, 28, W / 2, H - 28, 1, '#0006')
    k += dt * .85; if (k >= 1) { sx = ex; sy = ey; dir = 1 - dir; ex = dir ? W - R(150, 260) : R(150, 260); ey = H / 2 + R(-130, 130); k = 0 }
    const t = k, x = sx + (ex - sx) * t, y = sy + (ey - sy) * t, h = Math.sin(t * Math.PI) * 55
    A.go(cl(dir ? sx : ex, 90, 330), cl(dir ? sy : ey, 60, H - 60)); B.go(cl(dir ? ex : sx, W - 330, W - 90), cl(dir ? ey : sy, 60, H - 60)); A.step(dt); B.step(dt)
    dot(g, A, 13); dot(g, B, 13); ball(g, x, y, 6, '#d7f34a', h); vignette(g)
  }
}

// ---------- béisbol ----------
const beisbol = () => {
  const cx = W / 2, hy = H - 70, bs = [[cx, hy], [cx + 150, hy - 150], [cx, hy - 300], [cx - 150, hy - 150]]
  const F = [[cx, hy - 150, 'P'], [cx + 220, hy - 190], [cx, hy - 290], [cx - 220, hy - 190], [cx + 70, hy - 230], [cx - 70, hy - 230], [cx + 340, hy - 330], [cx, hy - 380], [cx - 340, hy - 330]].map(([x, y], i) => new Ent(x, y, 0, i + 1, 2))
  let phase = 0, t = 0, bx = cx, by = hy - 150, tx = 0, ty = 0, run = new Ent(cx + 12, hy, 1, 9, 1.8), base = 0
  const reset = () => { phase = 0; t = 0; base = 0; run.x = cx + 12; run.y = hy; run.tx = run.x; run.ty = run.y; bx = cx; by = hy - 150; F.forEach((p, i) => { p.tx = p.x }) }
  return (g, dt) => {
    g.fillStyle = '#2f7d3b'; g.fillRect(0, 0, W, H); g.fillStyle = '#c99a5b'; g.beginPath(); g.moveTo(cx, hy); g.lineTo(cx + 175, hy - 150); g.lineTo(cx, hy - 300); g.lineTo(cx - 175, hy - 150); g.closePath(); g.fill()
    g.fillStyle = '#34843f'; g.beginPath(); g.moveTo(cx, hy - 20); g.lineTo(cx + 120, hy - 150); g.lineTo(cx, hy - 280); g.lineTo(cx - 120, hy - 150); g.closePath(); g.fill()
    line(g, cx, hy, cx + 520, hy - 520, 3); line(g, cx, hy, cx - 520, hy - 520, 3); bs.forEach(([x, y]) => { g.fillStyle = '#fff'; g.fillRect(x - 9, y - 9, 18, 18) })
    t += dt
    if (phase === 0 && t > 1.2) { phase = 1; t = 0; tx = cx + R(-260, 260); ty = hy - R(200, 420) }
    if (phase === 1) { const k = Math.min(t / 1.1, 1); bx = cx + (tx - cx) * k; by = hy - 150 + (ty - hy + 150) * k; const f = F.slice(1).sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))[0]; f.go(tx, ty); base = Math.min(3, Math.floor(t * 2.2)); const [x, y] = bs[base + 1] || bs[0]; run.go(x, y); if (t > 1.6) { phase = 2; t = 0 } }
    if (phase === 2) { run.go(...bs[0]); bx += (cx - bx) * .06; by += (hy - 150 - by) * .06; if (t > 1.2) reset() }
    F.forEach(p => { p.step(dt); dot(g, p, 10) }); run.step(dt); dot(g, run, 10); ball(g, bx, by, 6, '#fff', phase === 1 ? Math.sin(Math.min(t / 1.1, 1) * Math.PI) * 60 : 0); vignette(g)
  }
}

// ---------- MMA ----------
const mma = () => {
  const A = new Ent(380, H / 2, 0, 1, 1.4), B = new Ent(620, H / 2, 1, 2, 1.4); let t = 0, hit = 0
  return (g, dt) => {
    g.fillStyle = '#10151e'; g.fillRect(0, 0, W, H); const cx = W / 2, cy = H / 2, r = 190
    g.fillStyle = '#3b3f48'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(cx + Math.cos(a) * r * 1.5, cy + Math.sin(a) * r) } g.closePath(); g.fill(); g.strokeStyle = '#ef4444'; g.lineWidth = 6; g.stroke()
    t += dt; if (t > .5) { t = 0; A.go(cx + R(-140, 40), cy + R(-100, 100)); B.go(A.x + R(60, 130), A.y + R(-50, 50)); hit = Math.random() < .4 ? .3 : 0 }
    A.step(dt); B.step(dt); dot(g, A, 14); dot(g, B, 14); if (hit > 0) { hit -= dt; g.fillStyle = '#ffd34d'; g.beginPath(); g.arc((A.x + B.x) / 2, (A.y + B.y) / 2, 10 + hit * 40, 0, 7); g.fill() } vignette(g)
  }
}

export const SPORT_TITLES = { baloncesto: 'Baloncesto', hockey: 'Hockey', nfl: 'Fútbol americano', tenis: 'Tenis', beisbol: 'Béisbol', mma: 'MMA' }
const MAKE = { baloncesto: basket, hockey, nfl, tenis, beisbol, mma }

export const hasStage = sp => !!MAKE[sp]

// arranca la animación en un canvas; devuelve una función que la detiene
export const startStage = (cv, sport) => {
  const draw = MAKE[sport](), g = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2)
  cv.width = W * dpr; cv.height = H * dpr; g.scale(dpr, dpr)
  let last = performance.now(), raf = 0, on = true
  const loop = now => { if (!on) return; const dt = Math.min(.05, (now - last) / 1000); last = now; if (!document.hidden && cv.isConnected) draw(g, dt); raf = requestAnimationFrame(loop) }
  raf = requestAnimationFrame(loop)
  return () => { on = false; cancelAnimationFrame(raf) }
}
