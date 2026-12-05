// Cancha en vivo 3D (canvas): dibuja la MISMA animación de livePitch (posiciones, balón, árbitro, goles, tarjetas)
// con perspectiva real: césped con franjas, vallas, público, jugadores de pie con carrera animada, sombras y balón con vuelo.
// No cambia la lógica de la jugada: solo lee P (jugadores), el balón y el árbitro, y los pinta suavizados a 60 fps.
export function pitch3d(o) {
  const { box, P, dots, ref, RF, W, H, getBall, visible, live, pre } = o
  const host = box.querySelector('.lp-f'); if (!host) return
  const cv = document.createElement('canvas'); cv.className = 'lp-3d'
  host.insertBefore(cv, host.firstChild); box.classList.add('l3d')
  const c = cv.getContext('2d'); let Wc = 0, Hc = 0, dpr = 1
  const CY = -36; let CZ = 22, cs = 1, sn = 0, zk = 1, ang = 0
  try { zk = +localStorage.getItem('lp3dZ') || 1; ang = +localStorage.getItem('lp3dA') || 0 } catch { /* sin almacenamiento */ }
  const ANG = [22, 34, 12]
  const setCam = full => { CZ = full ? 42 : ANG[ang] || 22; const TH = Math.atan2(CZ, 34 - CY) * (full ? 1 : .95); cs = Math.cos(TH); sn = Math.sin(TH) }; setCam(false)
  let camY = H / 2, F = 1000, OFF = 0, K = 1.6, camX = W / 2, FULLF = 1000, FULLOFF = 0
  let follow = true; try { follow = !live || localStorage.getItem('lp3dFull') !== '1' } catch { /* sin almacenamiento */ }
  const pr = (x, y, z) => { const dy = y - CY, dz = z - CZ, d = dy * cs - dz * sn, v = dy * sn + dz * cs, s = F / d; return [Wc / 2 + (x - camX) * s, Hc / 2 - v * s + OFF, s] }
  const size = () => {
    const r = host.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1)
    if (Math.abs(r.width - Wc) < 1 && Math.abs(r.height - Hc) < 1 && cv.width) return
    Wc = Math.max(200, r.width); Hc = Math.max(110, r.height); cv.width = Wc * dpr; cv.height = Hc * dpr
    setCam(true); const dmid = (34 - CY) * cs + CZ * sn; F = 0.94 * Wc * dmid / W; OFF = 0
    const a = pr(W / 2, 0, 0), b = pr(W / 2, H, 0), span = a[1] - b[1]   // y=0 es el lado cercano (abajo)
    if (span > Hc * 0.78) F *= Hc * 0.78 / span
    const a2 = pr(W / 2, 0, 0); OFF = Hc - 6 - a2[1]
    FULLF = F; FULLOFF = OFF; setCam(false)
    K = Math.max(1.3, Math.min(3.2, 24 / (1.8 * pr(W / 2, H / 2, 0)[2])));
  }
  const tg = document.createElement('button'); tg.type = 'button'; tg.className = 'lp-tg'; if (live) host.appendChild(tg)
  const lab = () => { tg.textContent = follow ? '⤢ Ver cancha completa' : '🎥 Seguir el balón' }; lab()
  tg.addEventListener('click', () => { follow = !follow; try { localStorage.setItem('lp3dFull', follow ? '0' : '1') } catch { /* sin almacenamiento */ } lab() })
  const cc = document.createElement('div'); cc.className = 'lp-cc'
  const mk = (txt, ttl, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.title = ttl; b.setAttribute('aria-label', ttl); b.addEventListener('click', e => { e.stopPropagation(); fn(); try { localStorage.setItem('lp3dZ', zk); localStorage.setItem('lp3dA', ang) } catch { /* sin almacenamiento */ } }); cc.appendChild(b) }
  mk('−', 'Alejar la cámara', () => { zk = Math.max(.6, +(zk - .15).toFixed(2)) }); mk('+', 'Acercar la cámara', () => { zk = Math.min(1.6, +(zk + .15).toFixed(2)) }); mk('⟳', 'Cambiar el ángulo de la cámara', () => { ang = (ang + 1) % 3 })
  host.appendChild(cc)
  new ResizeObserver(size).observe(host); size()
  // público (puntos fijos) y colores
  const crowd = []; for (let r = 0; r < 7; r++) for (let x = -14; x < W + 14; x += 1.4) crowd.push([x + Math.random() * .8, r, ['#e2e8f0', '#facc15', '#60a5fa', '#f87171', '#334155', '#cbd5e1', '#94a3b8', '#fbbf24'][Math.floor(Math.random() * 8)], Math.random()])
  const poly = (pts, fill) => { c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fillStyle = fill; c.fill() }
  const line3 = (pts, w) => { c.beginPath(); pts.forEach((q, i) => { const s = pr(q[0], q[1], q[2] || 0); i ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]) }); c.lineWidth = w; c.stroke() }
  const drawScene = t => {
    const sky = c.createLinearGradient(0, 0, 0, Hc); sky.addColorStop(0, '#050b1c'); sky.addColorStop(1, '#0a1a3a'); c.fillStyle = sky; c.fillRect(0, 0, Wc, Hc)
    crowd.forEach(q => { const s = pr(q[0], 74 + q[1] * 1.8, 2 + q[1] * 1.5); if (s[0] < -6 || s[0] > Wc + 6 || s[1] < -4) return; const r = Math.max(1, s[2] * .3); c.fillStyle = q[2]; c.globalAlpha = .5 + .25 * Math.sin(t * 3 + q[3] * 40); c.fillRect(s[0] - r, s[1] - r, r * 1.7, r * 2); c.globalAlpha = 1 })
    const N = 14, sw = (W + 20) / N
    for (let i = 0; i < N; i++) { const x0 = -10 + i * sw, x1 = x0 + sw + .05; poly([pr(x0, -8, 0), pr(x1, -8, 0), pr(x1, H + 9, 0), pr(x0, H + 9, 0)], i % 2 ? '#1f7a36' : '#2a9142') }
    const g = c.createLinearGradient(0, pr(0, H + 9, 0)[1], 0, pr(0, -8, 0)[1]); g.addColorStop(0, '#00000050'); g.addColorStop(.5, '#00000000'); g.addColorStop(1, '#00000040'); c.fillStyle = g; c.fillRect(0, 0, Wc, Hc)
    const bd = [pr(-8, 70.5, 0), pr(W + 8, 70.5, 0), pr(W + 8, 70.5, 1.1), pr(-8, 70.5, 1.1)]; poly(bd, '#0a2a66'); c.fillStyle = '#38bdf8'; c.textAlign = 'center'
    for (let x = -4; x < W + 6; x += 16) { const s = pr(x, 70.5, .55); c.font = '800 ' + Math.max(6, s[2] * .5) + 'px Arial'; c.fillText('PLANETA', s[0], s[1] + s[2] * .18) }
    c.strokeStyle = '#ffffffd0'; c.lineCap = 'round'; const lw = Math.max(1.2, Wc / 420)
    line3([[0, 0], [W, 0], [W, H], [0, H], [0, 0]], lw); line3([[W / 2, 0], [W / 2, H]], lw)
    const ci = []; for (let k = 0; k <= 40; k++) ci.push([W / 2 + 9.15 * Math.cos(k / 40 * 6.2832), H / 2 + 9.15 * Math.sin(k / 40 * 6.2832)]); line3(ci, lw)
    ;[0, 1].forEach(sd => { const X = sd ? W : 0, d = sd ? -1 : 1
      line3([[X, H / 2 - 20.15], [X + d * 16.5, H / 2 - 20.15], [X + d * 16.5, H / 2 + 20.15], [X, H / 2 + 20.15]], lw); line3([[X, H / 2 - 9.15], [X + d * 5.5, H / 2 - 9.15], [X + d * 5.5, H / 2 + 9.15], [X, H / 2 + 9.15]], lw)
      const arc = []; for (let k = -12; k <= 12; k++) { const an = k / 12 * .93; arc.push([X + d * (11 + 9.15 * Math.cos(an)), H / 2 + 9.15 * Math.sin(an)]) } line3(arc, lw)
      const gd = sd ? 1 : -1; c.strokeStyle = '#fff'; line3([[X, H / 2 - 3.66, 0], [X, H / 2 - 3.66, 2.44], [X, H / 2 + 3.66, 2.44], [X, H / 2 + 3.66, 0]], lw * 1.8)
      c.strokeStyle = '#ffffff55'; for (let k = -3; k <= 3; k++) line3([[X, H / 2 + k, 2.44], [X + gd * 2.2, H / 2 + k, 1.9], [X + gd * 2.2, H / 2 + k, 0]], .8); c.strokeStyle = '#ffffffd0' })
  }
  // estado suavizado
  const R = P.map(p => ({ x: p.x, y: p.y, ph: Math.random() * 6, fx: p.t ? -1 : 1, fy: 0, v: 0 }))
  const RR = { x: RF.x, y: RF.y, ph: 0, fx: 1, fy: 0, v: 0 }
  const ball = { x: W / 2, y: H / 2, z: .22, from: null, to: null, t: 0, dur: .55, h: 0, tx: W / 2, ty: H / 2 }
  const att = (cur, tx, ty, dt, max) => { const ex = tx - cur.x, ey = ty - cur.y, d = Math.hypot(ex, ey); if (d < .05) { cur.v *= .8; return } const sp = Math.min(max, d * 2.4), vx = ex / d * sp, vy = ey / d * sp; cur.x += vx * dt; cur.y += vy * dt; cur.v = sp; cur.ph += sp * dt * 1.4; cur.fx += (vx / sp - cur.fx) * Math.min(1, dt * 8); cur.fy += (vy / sp - cur.fy) * Math.min(1, dt * 8) }
  const fig = (r, col, shorts, t, o2 = {}) => {
    let [gx, gy, s0] = pr(r.x, r.y, 0); const s = s0 * K, sw = Math.sin(r.ph), cw = Math.cos(r.ph), run = Math.min(1, r.v / 4), jump = o2.jump || 0
    gy -= 0
    c.fillStyle = '#0006'; c.beginPath(); c.ellipse(gx + s * .12, gy + s * .03, s * .5, s * .16, 0, 0, 7); c.fill()
    const Z = z => { const q = pr(r.x, r.y, z + jump); return [q[0], gy - (gy - q[1]) * K] }
    const hip = Z(.95), sh0 = Z(1.5), hd = Z(1.74 - (o2.sad ? .12 : 0))
    const foot = k => { const w = sw * k * .42 * run, lift = Math.max(0, cw * k) * .22 * run, q = pr(r.x + r.fx * w, r.y + r.fy * w, lift + jump); return [q[0], gy - (gy - q[1]) * K] }
    c.lineCap = 'round'
    ;[-1, 1].forEach(k => { const f = foot(k); c.strokeStyle = shorts; c.lineWidth = s * .2; c.beginPath(); c.moveTo(hip[0], hip[1]); c.lineTo((hip[0] + f[0]) / 2, (hip[1] + f[1]) / 2); c.stroke(); c.strokeStyle = '#f3e6c8'; c.lineWidth = s * .15; c.beginPath(); c.moveTo((hip[0] + f[0]) / 2, (hip[1] + f[1]) / 2); c.lineTo(f[0], f[1]); c.stroke(); c.strokeStyle = '#111'; c.lineWidth = s * .17; c.beginPath(); c.moveTo(f[0], f[1]); c.lineTo(f[0] + s * .12 * r.fx, f[1] + s * .04); c.stroke() })
    ;[-1, 1].forEach(k => { let h; if (o2.up) h = [sh0[0] + k * s * .3, sh0[1] - s * .5]; else { const w = -sw * k * .38 * run, q = pr(r.x + r.fx * w - r.fy * .15 * k, r.y + r.fy * w + r.fx * .15 * k, 1.0 + Math.max(0, cw * k) * .15 * run + jump); h = [q[0], gy - (gy - q[1]) * K] }
      c.strokeStyle = col; c.lineWidth = s * .14; c.beginPath(); c.moveTo(sh0[0] + k * s * .17, sh0[1]); c.lineTo(h[0], h[1]); c.stroke() })
    c.fillStyle = col; c.beginPath(); c.moveTo(hip[0] - s * .2, hip[1]); c.lineTo(hip[0] + s * .2, hip[1]); c.lineTo(sh0[0] + s * .27, sh0[1]); c.lineTo(sh0[0] - s * .27, sh0[1]); c.closePath(); c.fill()
    c.fillStyle = '#ffffff30'; c.fillRect(sh0[0] - s * .27, sh0[1], s * .54, s * .07)
    c.fillStyle = '#e8b896'; c.beginPath(); c.arc(hd[0], hd[1], s * .14, 0, 7); c.fill(); c.fillStyle = '#2b1a10'; c.beginPath(); c.arc(hd[0], hd[1] - s * .02, s * .145, Math.PI, 0); c.closePath(); c.fill()
    return [hd[0], hd[1] - s * .22, s]
  }
  const lbs = []; const label = (x, y, txt) => { c.font = '500 ' + Math.max(8, Math.min(11, Wc / 85)) + 'px system-ui,Arial'; c.textAlign = 'center'; c.lineWidth = 2.4; const tw = c.measureText(txt).width / 2 + 3; if (x < tw || x > Wc - tw || y < 14 || y > Hc - 6) return; const r = [x - tw, x + tw, y - 13, y + 4]; if (lbs.some(q => r[0] < q[1] && r[1] > q[0] && r[2] < q[3] && r[3] > q[2])) return; lbs.push(r); c.strokeStyle = '#0009'; c.strokeText(txt, x, y); c.fillStyle = '#ffffffd9'; c.fillText(txt, x, y) }
  const att0 = el => el?.getAttribute('fill') || '#2f6fe0'
  // antes del partido: calentamiento, salida al campo en fila, sorteo con moneda y formación (se repite)
  const TT = 46, rank = P.map((p, i) => P.slice(0, i).filter(q => q.t === p.t).length), hid = P.map(() => false); let refHid = false
  const show = (t, tt, dt) => {
    P.forEach((p, i) => {
      const j = rank[i], sg = p.t ? 1 : -1, sl = [W / 2 + sg * (.9 + j * 1.1), H / 2 + 5], en = [W / 2 + sg * .9, H + 1.2], s0 = 17 + j * .55
      let tg, sp = 3, h = false
      if (tt < 13) tg = [p.bx + 3.5 * Math.cos(t / 2000 + i * 1.3), p.by + 3 * Math.sin(t / 1700 + i * .9)]
      else if (tt < s0) { tg = en; sp = 8; h = tt >= 15 && Math.hypot(R[i].x - en[0], R[i].y - en[1]) < 2.5 }
      else if (tt < 29) { tg = sl; sp = 4.2 }
      else if (tt < 37) { if (j === 1 && tt >= 30) { tg = [W / 2 + sg * 1.6, H / 2]; sp = 3.5 } else tg = sl }
      else { tg = [p.bx, p.by]; sp = tt < 43 ? 5 : 3 }
      att(R[i], tg[0], tg[1], dt, sp); hid[i] = h
    })
    let rt, rs = 3
    if (tt < 15) rt = [W / 2 + 10 * Math.sin(t / 2500), H / 2 + 6 * Math.cos(t / 3100)]
    else if (tt < 16.5) { rt = [W / 2, H + 1.2]; rs = 8 }
    else if (tt < 29) rt = [W / 2, H / 2 + 5]
    else if (tt < 37) rt = [W / 2, H / 2]
    else rt = [RF.x, RF.y]
    refHid = tt >= 15 && tt < 16.7 && Math.hypot(RR.x - W / 2, RR.y - (H + 1.2)) < 2.5
    att(RR, rt[0], rt[1], dt, rs > 3 ? rs : 4.2)
    if (tt < 17) { const a = 2 + Math.floor(tt / 1.4) % 4, k = Math.min(1, dt * 5); ball.x += (R[a].x + .6 - ball.x) * k; ball.y += (R[a].y - ball.y) * k } else { const k = Math.min(1, dt * 3); ball.x += (W / 2 - ball.x) * k; ball.y += (H / 2 - ball.y) * k }
    ball.z = .22; ball.from = null; ball.tx = ball.x; ball.ty = ball.y
  }
  let last = 0
  const frame = t => {
    requestAnimationFrame(frame)
    const dt = Math.min(.05, (t - last) / 1000); last = t
    if (!visible() || document.hidden) return
    size(); if (!cv.width) return
    const tt = (t / 1000) % TT; setCam(!follow)
    if (follow) { const tx = live ? Math.max(26, Math.min(W - 26, ball.x)) : pre ? (tt < 13 ? W / 2 + 22 * Math.sin(t / 3500) : W / 2) : W / 2 + 26 * Math.sin(t / 7000); camX += (tx - camX) * Math.min(1, dt * 2.4); F = 1900 * Wc / 1280 * Math.max(1, Math.min(1.7, 820 / Wc)) * zk; OFF = 0; camY += ((live ? H / 2 + (ball.y - H / 2) * .9 : H / 2) - camY) * Math.min(1, dt * 2); const q = pr(camX, camY, 0); OFF = Hc * .54 - q[1]; K = 1 }
    else { camX += (W / 2 - camX) * Math.min(1, dt * 4); F = FULLF; OFF = FULLOFF; K = Math.max(1.3, Math.min(3.2, 24 / (1.8 * pr(camX, H / 2, 0)[2]))) }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, Wc, Hc)
    // objetivos
    const [bx, by] = pre ? [ball.x, ball.y] : getBall()
    if (!pre && Math.abs(bx - ball.tx) > .01 || Math.abs(by - ball.ty) > .01) { ball.from = [ball.x, ball.y]; ball.tx = bx; ball.ty = by; ball.t = 0; const d = Math.hypot(bx - ball.from[0], by - ball.from[1]); ball.dur = Math.max(.35, Math.min(1.1, d / 26)); ball.h = Math.min(d * .09, 4.5) }
    if (pre) show(t, tt, dt)
    else if (ball.from) { ball.t += dt; const k = Math.min(1, ball.t / ball.dur), e = k * k * (3 - 2 * k); ball.x = ball.from[0] + (ball.tx - ball.from[0]) * e; ball.y = ball.from[1] + (ball.ty - ball.from[1]) * e; ball.z = .22 + 4 * ball.h * k * (1 - k); if (k >= 1) ball.from = null } else { ball.x = ball.tx; ball.y = ball.ty; ball.z = .22 }
    if (!pre) P.forEach((p, i) => { if (live) att(R[i], p.x, p.y, dt, p.gk ? 5 : 8.2); else att(R[i], p.x + Math.sin(t / 1300 + i * 1.7) * 1.8, p.y + Math.cos(t / 1700 + i * 2.3) * 1.5, dt, 1.6) })
    if (!pre) att(RR, RF.x, RF.y, dt, 6)
    drawScene(t / 1000)
    // jugador con el balón / cercanos
    const list = []
    P.forEach((p, i) => { if (!p.gone && !hid[i]) list.push([pr(R[i].x, R[i].y, 0)[1], 'p', i]) })
    if (!refHid) list.push([pr(RR.x, RR.y, 0)[1], 'r']); list.push([pr(ball.x, ball.y, 0)[1] - .01, 'b']); list.sort((a, b) => a[0] - b[0])
    lbs.length = 0; list.forEach(([, k, i]) => {
      if (k === 'b') { const g = pr(ball.x, ball.y, 0), b = pr(ball.x, ball.y, ball.z); c.fillStyle = '#0007'; c.beginPath(); c.ellipse(g[0], g[1], g[2] * K * .3, g[2] * K * .1, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.strokeStyle = '#111'; c.lineWidth = 1.2; c.beginPath(); c.arc(b[0], g[1] - (g[1] - b[1]) * K, Math.max(2.6, b[2] * K * .22), 0, 7); c.fill(); c.stroke(); return }
      if (k === 'r') { const up = ref.classList.contains('up'), cd = ref.classList.contains('card'); const hd = fig(RR, '#161616', '#161616', t, { up: up || cd }); if (cd) { const s = pr(RR.x, RR.y, 0)[2]; c.fillStyle = att0(ref.querySelector('.rcc')); c.fillRect(hd[0] + s * K * .18, hd[1] - s * K * .5, s * K * .16, s * K * .24) }
        if (pre && tt > 31.5 && tt < 33.8) { const k = (tt - 31.5) / 2.3, q = pr(RR.x, RR.y, 2 + 3.2 * 4 * k * (1 - k)), sx = q[0], sy = q[1] - (q[1] - pr(RR.x, RR.y, 0)[1]) * (K - 1), rw = Math.max(2, q[2] * K * .1); c.fillStyle = '#fbbf24'; c.beginPath(); c.ellipse(sx + hd[0] * 0, sy, rw, rw * Math.abs(Math.cos(t / 60)), 0, 0, 7); c.fill() }
        return }
      const p = P[i], g = dots[i], cl = g.classList, shirt = att0(g.querySelector('.jb')), shorts = att0(g.querySelector('.jo')), cel = cl.contains('cel'), sad = cl.contains('sad')
      const jump = cel ? Math.abs(Math.sin(t / 180 + i)) * .5 : 0
      const hd = fig(R[i], shirt, shorts, t, { up: cel, sad, jump })
            if (p.nm) label(hd[0], hd[1] - 4, p.n + ' ' + p.nm)
      let bx2 = hd[0] - ((p.cards ? 1 : 0) + (p.goals || 0)) * 4
      if (p.cards) { c.fillStyle = p.cards >= 2 || p.red ? '#e74c3c' : '#f4d03f'; c.fillRect(bx2, hd[1] - 22, 6, 9); bx2 += 8 }
      for (let q = 0; q < (p.goals || 0); q++) { c.fillStyle = '#fff'; c.strokeStyle = '#222'; c.lineWidth = 1; c.beginPath(); c.arc(bx2 + 3 + q * 7, hd[1] - 17, 3.2, 0, 7); c.fill(); c.stroke() }
    })
    const v = c.createRadialGradient(Wc / 2, Hc * .55, Hc * .35, Wc / 2, Hc * .55, Hc * 1.05); v.addColorStop(0, '#0000'); v.addColorStop(1, '#0000009a'); c.fillStyle = v; c.fillRect(0, 0, Wc, Hc)
  }
  requestAnimationFrame(frame)
}
