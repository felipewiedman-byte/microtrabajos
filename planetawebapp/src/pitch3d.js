// Cancha en vivo 3D (canvas): dibuja la MISMA animación de livePitch (posiciones, balón, árbitro, goles, tarjetas)
// con perspectiva real: césped con franjas, vallas, público, jugadores de pie con carrera animada, sombras y balón con vuelo.
// No cambia la lógica de la jugada: solo lee P (jugadores), el balón y el árbitro, y los pinta suavizados a 60 fps.
export function pitch3d(o) {
  const { box, P, dots, ref, RF, W, H, getBall, visible, live, pre, busy, half } = o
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
  const lab = () => { tg.textContent = '⛶'; tg.title = tg.ariaLabel = follow ? 'Ver cancha completa' : 'Seguir el balón' }; lab()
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
    let [gx, gy, s0] = pr(r.x, r.y, 0); if (o2.lean) { c.save(); c.translate(gx, gy); c.rotate(o2.lean); c.translate(-gx, -gy) } const s = s0 * K, sw = Math.sin(r.ph), cw = Math.cos(r.ph), run = Math.min(1, r.v / 4), jump = o2.jump || 0
    gy -= 0
    c.fillStyle = '#0006'; c.beginPath(); c.ellipse(gx + s * .12, gy + s * .03, s * .5, s * .16, 0, 0, 7); c.fill()
    const ap = r.ap || AP0, Z = z => { const q = pr(r.x, r.y, z * ap.h + jump); return [q[0], gy - (gy - q[1]) * K] }
    const hip = Z(.95), sh0 = Z(1.5), hd = Z(1.74 - (o2.sad ? .12 : 0))
    const foot = k => { const w = sw * k * .42 * run, lift = Math.max(0, cw * k) * .22 * run, q = pr(r.x + r.fx * w, r.y + r.fy * w, lift + jump); return [q[0], gy - (gy - q[1]) * K] }
    c.lineCap = 'round'
    ;[-1, 1].forEach(k => { const f = foot(k); c.strokeStyle = shorts; c.lineWidth = s * .2; c.beginPath(); c.moveTo(hip[0], hip[1]); c.lineTo((hip[0] + f[0]) / 2, (hip[1] + f[1]) / 2); c.stroke(); c.strokeStyle = '#f3e6c8'; c.lineWidth = s * .15; c.beginPath(); c.moveTo((hip[0] + f[0]) / 2, (hip[1] + f[1]) / 2); c.lineTo(f[0], f[1]); c.stroke(); c.strokeStyle = '#111'; c.lineWidth = s * .17; c.beginPath(); c.moveTo(f[0], f[1]); c.lineTo(f[0] + s * .12 * r.fx, f[1] + s * .04); c.stroke() })
    ;[-1, 1].forEach(k => { let h; if (o2.up) h = [sh0[0] + k * s * .3, sh0[1] - s * .5]; else { const w = -sw * k * .38 * run, q = pr(r.x + r.fx * w - r.fy * .15 * k, r.y + r.fy * w + r.fx * .15 * k, 1.0 + Math.max(0, cw * k) * .15 * run + jump); h = [q[0], gy - (gy - q[1]) * K] }
      c.strokeStyle = col; c.lineWidth = s * .14; c.beginPath(); c.moveTo(sh0[0] + k * s * .17, sh0[1]); c.lineTo(h[0], h[1]); c.stroke() })
    c.fillStyle = col; c.beginPath(); c.moveTo(hip[0] - s * .2 * ap.w, hip[1]); c.lineTo(hip[0] + s * .2 * ap.w, hip[1]); c.lineTo(sh0[0] + s * .27 * ap.w, sh0[1]); c.lineTo(sh0[0] - s * .27 * ap.w, sh0[1]); c.closePath(); c.fill()
    c.fillStyle = '#ffffff30'; c.fillRect(sh0[0] - s * .27, sh0[1], s * .54, s * .07)
    { const hr = s * .14 * ap.hr, hc = ap.hc, sk = ap.sk
      if (ap.st === 'long') { c.fillStyle = hc; c.beginPath(); c.ellipse(hd[0], hd[1] + hr * .75, hr * 1.08, hr * 1.35, 0, 0, 7); c.fill() }
      if (ap.st === 'afro') { c.fillStyle = hc; c.beginPath(); c.arc(hd[0], hd[1] - hr * .25, hr * 1.4, 0, 7); c.fill() }
      c.fillStyle = sk; c.beginPath(); c.arc(hd[0], hd[1], hr, 0, 7); c.fill()
      if (ap.st !== 'bald' && ap.st !== 'afro') { c.fillStyle = hc; c.beginPath(); c.arc(hd[0], hd[1] - hr * .14, hr * 1.04, Math.PI, 0); c.closePath(); c.fill(); if (ap.st === 'curly') { for (let q = -2; q <= 2; q++) { c.beginPath(); c.arc(hd[0] + q * hr * .42, hd[1] - hr * (1 - Math.abs(q) * .09), hr * .32, 0, 7); c.fill() } } }
      if (ap.st === 'afro') { c.fillStyle = hc; c.beginPath(); c.arc(hd[0], hd[1] - hr * .3, hr * 1.05, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill() }
      if (ap.st === 'band') { c.fillStyle = col; c.fillRect(hd[0] - hr, hd[1] - hr * .5, hr * 2, hr * .3) }
      if (ap.bd) { c.fillStyle = hc; c.beginPath(); c.arc(hd[0], hd[1] + hr * .1, hr * .98, .15, Math.PI - .15); c.closePath(); c.fill() }
      if (ap.st === 'bald') { c.fillStyle = '#ffffff22'; c.beginPath(); c.ellipse(hd[0] - hr * .3, hd[1] - hr * .55, hr * .3, hr * .16, -.4, 0, 7); c.fill() } }
    if (o2.lean) c.restore()
    return [hd[0], hd[1] - s * .22, s]
  }
  const lbs = []; const label = (x, y, txt) => { c.font = '500 ' + Math.max(8, Math.min(11, Wc / 85)) + 'px system-ui,Arial'; c.textAlign = 'center'; c.lineWidth = 2.4; const tw = c.measureText(txt).width / 2 + 3; if (x < tw || x > Wc - tw || y < 14 || y > Hc - 6) return; const r = [x - tw, x + tw, y - 13, y + 4]; if (lbs.some(q => r[0] < q[1] && r[1] > q[0] && r[2] < q[3] && r[3] > q[2])) return; lbs.push(r); c.strokeStyle = '#0009'; c.strokeText(txt, x, y); c.fillStyle = '#ffffffd9'; c.fillText(txt, x, y) }
  const att0 = el => el?.getAttribute('fill') || '#2f6fe0'
  // antes del partido: calentamiento, vestuario (charla y grito), túnel, salida en fila, sorteo con moneda y formación (se repite)
  const TT = 62, rank = P.map((p, i) => P.slice(0, i).filter(q => q.t === p.t).length), hid = P.map(() => false); let refHid = false
  const names = o.names || ['Local', 'Visitante']
  const show = (t, tt, dt) => {
    P.forEach((p, i) => {
      const j = rank[i], sg = p.t ? 1 : -1, sl = [W / 2 + sg * (.9 + j * 1.1), H / 2 + 5], en = [W / 2 + sg * .9, H + 1.2], s0 = 32 + j * .5
      let tg, sp = 3, h = false
      if (tt < 13) tg = [p.bx + 3.5 * Math.cos(t / 2000 + i * 1.3), p.by + 3 * Math.sin(t / 1700 + i * .9)]
      else if (tt < s0) { R[i].x = en[0]; R[i].y = en[1]; R[i].v = 0; tg = en; h = true }
      else if (tt < 44) { tg = sl; sp = 4.2 }
      else if (tt < 52) { if (j === 1 && tt >= 45) { tg = [W / 2 + sg * 1.6, H / 2]; sp = 3.5 } else tg = sl }
      else { tg = [p.bx, p.by]; sp = tt < 58 ? 5 : 3 }
      att(R[i], tg[0], tg[1], dt, sp); hid[i] = h
    })
    let rt
    if (tt < 13) rt = [W / 2 + 10 * Math.sin(t / 2500), H / 2 + 6 * Math.cos(t / 3100)]
    else if (tt < 31.5) { RR.x = W / 2; RR.y = H + 1.2; RR.v = 0; rt = [RR.x, RR.y] }
    else if (tt < 44) rt = [W / 2, H / 2 + 5]
    else if (tt < 52) rt = [W / 2, H / 2]
    else rt = [RF.x, RF.y]
    refHid = tt >= 13 && tt < 31.7
    att(RR, rt[0], rt[1], dt, 4.2)
    if (tt < 13) { const a = 2 + Math.floor(tt / 1.4) % 4, k = Math.min(1, dt * 5); ball.x += (R[a].x + .6 - ball.x) * k; ball.y += (R[a].y - ball.y) * k } else { const k = Math.min(1, dt * 3); ball.x += (W / 2 - ball.x) * k; ball.y += (H / 2 - ball.y) * k }
    ball.z = .22; ball.from = null; ball.tx = ball.x; ball.ty = ball.y
  }
  // entretiempo: los equipos se van al vestuario, charla, túnel y regresan a la cancha (se repite hasta que empiece el 2.º tiempo)
  const TH = 50
  const showHT = (t, th, dt) => {
    P.forEach((p, i) => {
      const j = rank[i], sg = p.t ? 1 : -1, en = [W / 2 + sg * .9, H + 1.2], s0 = 27 + j * .45
      let tg, sp = 3, h = false
      if (th < 8) { tg = en; sp = 4.6; h = Math.hypot(R[i].x - en[0], R[i].y - en[1]) < 2.5 }
      else if (th < s0) { R[i].x = en[0]; R[i].y = en[1]; R[i].v = 0; tg = en; h = true }
      else if (th < 38) { tg = [p.bx, p.by]; sp = 4.6 }
      else tg = [p.bx + 3 * Math.cos(t / 2100 + i * 1.3), p.by + 2.6 * Math.sin(t / 1800 + i * .9)]
      att(R[i], tg[0], tg[1], dt, sp); hid[i] = h
    })
    let rt
    if (th < 8) rt = [W / 2, H + 1.2]
    else if (th < 27) { RR.x = W / 2; RR.y = H + 1.2; RR.v = 0; rt = [RR.x, RR.y] }
    else rt = [W / 2 + 6 * Math.sin(t / 3000), H / 2 + 5]
    refHid = (th >= 8 && th < 27.5) || (th < 8 && Math.hypot(RR.x - W / 2, RR.y - (H + 1.2)) < 2.5)
    att(RR, rt[0], rt[1], dt, 4.2)
    ball.x = W / 2; ball.y = H / 2; ball.z = .22; ball.from = null; ball.tx = ball.x; ball.ty = ball.y
  }
  // figura plana (vestuario y túnel): de pie o sentada, con brazos arriba si celebra
  const stick = (x, fy, s, shirt, shorts, o2 = {}) => {
    const b = o2.bob || 0, y0 = fy + b
    c.lineCap = 'round'
    if (!o2.sit) { const sw = o2.walk ? Math.sin(o2.walk) * s * .08 : 0
      c.fillStyle = '#f3e6c8'; c.fillRect(x - s * .13 + sw, y0 - s * .36, s * .1, s * .32); c.fillRect(x + s * .03 - sw, y0 - s * .36, s * .1, s * .32)
      c.fillStyle = '#111'; c.fillRect(x - s * .15 + sw, y0 - s * .05, s * .13, s * .05); c.fillRect(x + s * .02 - sw, y0 - s * .05, s * .13, s * .05)
      c.fillStyle = shorts; c.fillRect(x - s * .15, y0 - s * .5, s * .3, s * .15) }
    else { c.fillStyle = shorts; c.fillRect(x - s * .15, y0 - s * .17, s * .3, s * .14); c.fillStyle = '#f3e6c8'; c.fillRect(x - s * .12, y0 - s * .04, s * .09, s * .3); c.fillRect(x + s * .03, y0 - s * .04, s * .09, s * .3); c.fillStyle = '#111'; c.fillRect(x - s * .14, y0 + s * .24, s * .12, s * .05); c.fillRect(x + s * .02, y0 + s * .24, s * .12, s * .05) }
    const ty = o2.sit ? y0 - s * .5 : y0 - s * .82, th = o2.sit ? s * .36 : s * .34
    c.strokeStyle = shirt; c.lineWidth = s * .09
    ;[-1, 1].forEach(k => { const up = o2.up, ang = up ? -1.9 + Math.sin((o2.ph || 0) + k) * .35 : 1.5 + Math.sin((o2.ph || 0) * .7 + k) * .08; c.beginPath(); c.moveTo(x + k * s * .14, ty + s * .05); c.lineTo(x + k * s * .14 + Math.cos(ang) * s * .22 * k * (up ? .45 : .2), ty + s * .05 + Math.sin(ang) * s * .26 * (up ? 1 : -1) * (up ? -1 : -1)); c.stroke() })
    c.fillStyle = shirt; c.fillRect(x - s * .15, ty, s * .3, th)
    c.fillStyle = '#e8b896'; c.beginPath(); c.arc(x + (o2.look || 0) * s * .03, ty - s * .09, s * .085, 0, 7); c.fill(); c.fillStyle = '#2b1a10'; c.beginPath(); c.arc(x + (o2.look || 0) * s * .03, ty - s * .105, s * .088, Math.PI, 0); c.closePath(); c.fill()
  }
  const teamCol = tm => { const i = P.findIndex(q => q.t === tm && !q.gk); return [att0(dots[i].querySelector('.jb')), att0(dots[i].querySelector('.jo'))] }
  const tag = txt => { c.font = '600 ' + Math.max(10, Math.min(13, Wc / 60)) + 'px system-ui,Arial'; c.textAlign = 'left'; const w = c.measureText(txt).width + 18; const x0 = Wc - w - 8; c.fillStyle = '#071230d9'; c.fillRect(x0, 8, w, 22); c.fillStyle = '#fff'; c.fillText(txt, x0 + 9, 23) }
  const drawRoom = (t, ph) => {
    const side = ph < 7 ? 0 : 1, lt = side ? ph - 7 : ph, huddle = lt > 4.6, [shirt, shorts] = teamCol(side)
    const g = c.createLinearGradient(0, 0, 0, Hc); g.addColorStop(0, '#1a2744'); g.addColorStop(.6, '#0e1630'); g.addColorStop(.6, '#2a3547'); g.addColorStop(1, '#121a29'); c.fillStyle = g; c.fillRect(0, 0, Wc, Hc)
    for (let k = 0; k < 3; k++) { const x = Wc * (.17 + .33 * k); c.fillStyle = '#e0f2fe'; c.fillRect(x - Wc * .07, Hc * .035, Wc * .14, Hc * .016); const gl = c.createRadialGradient(x, Hc * .04, 2, x, Hc * .04, Hc * .45); gl.addColorStop(0, '#9fd3ff40'); gl.addColorStop(1, '#0000'); c.fillStyle = gl; c.fillRect(0, 0, Wc, Hc * .6) }
    const pl = P.map((q, i) => i).filter(i => P[i].t === side), n = 12, lw = Wc / n
    for (let k = 0; k < n; k++) { c.fillStyle = k % 2 ? '#27344f' : '#2d3b58'; c.fillRect(k * lw + 2, Hc * .1, lw - 4, Hc * .44); c.fillStyle = '#0b1226'; c.fillRect(k * lw + lw * .2, Hc * .14, lw * .6, Hc * .1); c.fillStyle = '#fde68a'; c.font = '700 ' + Math.max(8, lw * .22) + 'px system-ui,Arial'; c.textAlign = 'center'; const q = pl[k % pl.length]; c.fillText(String(P[q].n), k * lw + lw / 2, Hc * .36) }
    c.fillStyle = '#4a3a2a'; c.fillRect(Wc * .03, Hc * .8, Wc * .94, Hc * .045)
    const s = Math.min(Hc * .44, Wc * .15)
    if (!huddle) {
      pl.forEach((i, k) => { const x = Wc * (.09 + .82 * k / (pl.length - 1)); stick(x, Hc * .8, s, shirt, shorts, { sit: true, bob: Math.sin(t * 1.4 + k) * s * .01, look: Math.sin(t * .6 + k * .7) * 1.4 }) })
      // entrenador con la pizarra
      const cx = Wc * .5, fy = Hc * 1.02, cs2 = Hc * .5, sw = Math.sin(t * 1.1) * cs2 * .02
      c.fillStyle = '#1b2233'; c.fillRect(cx - cs2 * .14, fy - cs2 * .46, cs2 * .12, cs2 * .46); c.fillRect(cx + cs2 * .02, fy - cs2 * .46, cs2 * .12, cs2 * .46)
      c.fillStyle = '#0f172a'; c.fillRect(cx - cs2 * .17 + sw, fy - cs2 * .84, cs2 * .34, cs2 * .4)
      c.fillStyle = '#e8b896'; c.beginPath(); c.arc(cx + sw, fy - cs2 * .93, cs2 * .075, 0, 7); c.fill(); c.fillStyle = '#c9ccd2'; c.beginPath(); c.arc(cx + sw, fy - cs2 * .95, cs2 * .078, Math.PI, 0); c.closePath(); c.fill()
      const bw = Wc * .22, bh = Hc * .3, bx0 = cx - bw / 2 + Wc * .17, by0 = Hc * .52; c.fillStyle = '#e8eef7'; c.fillRect(bx0, by0, bw, bh); c.fillStyle = '#2c8b46'; c.fillRect(bx0 + 4, by0 + 4, bw - 8, bh - 8); c.strokeStyle = '#ffffffb0'; c.lineWidth = 1.2; c.strokeRect(bx0 + 8, by0 + 8, bw - 16, bh - 16); c.beginPath(); c.moveTo(bx0 + bw / 2, by0 + 8); c.lineTo(bx0 + bw / 2, by0 + bh - 8); c.stroke()
      for (let k = 0; k < 10; k++) { const a = k < 5, x = bx0 + bw * (.16 + (k % 5) * .17 + .03 * Math.sin(t * 1.2 + k)), y = by0 + bh * (a ? .28 + .08 * Math.sin(t + k) : .62 + .08 * Math.cos(t * .9 + k)); c.fillStyle = a ? shirt : '#f8fafc'; c.beginPath(); c.arc(x, y, Math.max(2.2, bw * .02), 0, 7); c.fill() }
      c.strokeStyle = '#0f172a'; c.lineWidth = cs2 * .06; c.beginPath(); c.moveTo(cx + cs2 * .14 + sw, fy - cs2 * .78); c.lineTo(bx0 + bw * .1, by0 + bh * .55); c.stroke()
      c.beginPath(); c.moveTo(cx - cs2 * .14 + sw, fy - cs2 * .78); c.lineTo(cx - cs2 * .26 + Math.sin(t * 2) * cs2 * .05, fy - cs2 * .6 - Math.abs(Math.sin(t * 2)) * cs2 * .08); c.stroke()
    } else pl.forEach((i, k) => { const x = Wc * .5 + (k - (pl.length - 1) / 2) * Math.min(Wc * .07, s * .5), fy = Hc * .97 - Math.abs(Math.sin(t * 6 + k)) * s * .1; stick(x, fy, s * 1.1, shirt, shorts, { up: true, ph: t * 7 + k, bob: 0 }) })
    tag('Vestuario · ' + (names[side] || ''))
  }
  const drawTunnel = (t, k) => {
    const vx = Wc / 2, vy = Hc * .44
    const g = c.createLinearGradient(0, 0, 0, Hc); g.addColorStop(0, '#070b16'); g.addColorStop(1, '#0d1424'); c.fillStyle = g; c.fillRect(0, 0, Wc, Hc)
    for (let q = 0; q < 9; q++) { const z = (q / 9 + k * .15) % 1, sc = 1 - z * .9, hw = Wc * .55 * sc, hh = Hc * .52 * sc; c.strokeStyle = `rgba(120,170,255,${.5 * (1 - z)})`; c.lineWidth = 2; c.strokeRect(vx - hw, vy - hh * .9, hw * 2, hh * 1.7) }
    const lw = Wc * (.05 + .22 * Math.min(1, k * 1.2)), lg = c.createRadialGradient(vx, vy, 1, vx, vy, lw * 2.6); lg.addColorStop(0, '#ffffff'); lg.addColorStop(.35, '#bfe4ff90'); lg.addColorStop(1, '#0000'); c.fillStyle = lg; c.fillRect(0, 0, Wc, Hc); c.fillStyle = '#e9f6ff'; c.fillRect(vx - lw * .5, vy - lw * .38, lw, lw * .76)
    const cols = [teamCol(0), teamCol(1)]
    for (let q = 6; q >= 0; q--) [0, 1].forEach(sd => { const z = .3 + q * .1, sc = 1 - z, x = vx + (sd ? 1 : -1) * Wc * .2 * sc, fy = vy + Hc * .55 * sc, s = Hc * .5 * sc; stick(x, fy, s, cols[sd][0], cols[sd][1], { walk: t * 4 + q + sd, bob: Math.abs(Math.sin(t * 4 + q + sd)) * -s * .015 }) })
    tag('Túnel de vestuarios')
  }
  const vig = () => { const v = c.createRadialGradient(Wc / 2, Hc * .55, Hc * .35, Wc / 2, Hc * .55, Hc * 1.05); v.addColorStop(0, '#0000'); v.addColorStop(1, '#0000009a'); c.fillStyle = v; c.fillRect(0, 0, Wc, Hc) }
  // ---- juego en vivo: balón pegado al pie de quien lo lleva, pases con vuelo, remates, atajadas, saques de banda y córners ----
  const rnd = (a, b) => a + Math.random() * (b - a), cl = (v, a, b) => Math.max(a, Math.min(b, v)), dirOf = t => t ? -1 : 1
  const sim = { on: false, mode: 'own', car: 0, fly: null, dead: null, decide: 1.2, poss: 0, up: -1, pt: 0, bt: 9, ba: 0, rc: P.map(() => 0), prev: -1, force: null, fscorer: -1, ft: 0, celeb: null, rs: 0 }
  R.forEach(r => { r.vx = 0; r.vy = 0 })
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
  const mates = i => P.map((q, k) => k).filter(k => k !== i && P[k].t === P[i].t && !P[k].gone)
  const nearestTo = (t, x, y, noGk) => { let b = -1, bd = 1e9; P.forEach((q, k) => { if ((t != null && q.t !== t) || q.gone || (noGk && q.gk)) return; const d = Math.hypot(R[k].x - x, R[k].y - y); if (d < bd) { bd = d; b = k } }); return b }
  const oppNear = i => { const k = nearestTo(1 - P[i].t, R[i].x, R[i].y, false); return k < 0 ? [-1, 99] : [k, dist(R[k], R[i])] }
  const setCar = i => { if (P[i].t !== sim.poss) sim.pt = 0; sim.car = i; sim.poss = P[i].t; sim.mode = 'own'; sim.fly = null; sim.dead = null; sim.up = -1; sim.decide = rnd(1.8, 3.2) }
  const kick = (to, x1, y1, dur, h, kind, from) => { sim.mode = 'fly'; sim.fly = { x0: ball.x, y0: ball.y, x1, y1, t: 0, dur, h, kind, to, from, k: 0, opp: to >= 0 ? nearestTo(1 - P[to].t, x1, y1, true) : -1 }; sim.car = -1 }
  const deadBall = (kind, x, y, tt, rv, ex) => { ball.x = x; ball.y = y; ball.z = .22
    let tk = kind === 'arco' ? P.findIndex(q => q.t === tt && q.gk && !q.gone) : -1
    if (tk < 0) { let bd = 1e9; P.forEach((q, k) => { if (q.t !== tt || q.gone || q.gk || k === ex) return; const d = Math.hypot(R[k].x - x, R[k].y - y); if (d < bd) { bd = d; tk = k } }) }
    if (tk < 0) tk = nearestTo(tt, x, y, false)
    const d0 = { kind, x, y, tk, wait: 0, tt, rt: 0, roll: !!rv, vx: rv ? rv[0] : 0, vy: rv ? rv[1] : 0, wall: [] }
    if (kind === 'libre') { const gxA = tt ? 0 : W, dir = Math.sign(gxA - x) || 1; d0.dir = dir; d0.wall = P.map((q, k) => k).filter(k => P[k].t !== tt && !P[k].gk && !P[k].gone).sort((a, b) => Math.hypot(R[a].x - x, R[a].y - y) - Math.hypot(R[b].x - x, R[b].y - y)).slice(0, 4) }
    sim.mode = 'dead'; sim.dead = d0; sim.car = -1; sim.fly = null }
  const doPass = (forced, bad) => {
    const me = sim.car, dr = dirOf(P[me].t); let best = -1, bs = -1e9
    if (bad) { const [o] = oppNear(me); if (o >= 0 && dist(R[o], R[me]) < 30) { const d = dist(R[o], R[me]); kick(o, R[o].x, R[o].y, d / 16 + .3, Math.min(d * .07, 2.5), 'p', me); return } }
    mates(me).forEach(m => { const d = dist(R[m], R[me]); if (d < 5 || d > 36) return; const od = oppNear(m)[1]
      const sc = (R[m].x - R[me].x) * dr * (forced ? 3 : .45 + sty.dir * .55) + Math.min(od, 10) * 1.2 - Math.abs(d - 16) * .25 + rnd(-11, 11) - (P[m].gk ? 30 : 0) - (sim.rc[m] || 0) * 5 + (ROLE[m] === 'm' ? 3 : ROLE[m] === 'd' ? 1.5 : 0) - (m === sim.prev ? 6 : 0) + (forced && m === sim.fscorer ? 14 : 0)
      if (sc > bs) { bs = sc; best = m } })
    if (best < 0) { const ms = mates(me); if (!ms.length) return; best = ms[Math.floor(rnd(0, ms.length))] }
    sim.rc = sim.rc.map(v => v * .93); sim.rc[best] = (sim.rc[best] || 0) + 1; sim.prev = me
    const tx = cl(R[best].x + R[best].vx * .4, .5, W - .5); let ty = cl(R[best].y + R[best].vy * .4, .5, H - .5), d = Math.hypot(tx - ball.x, ty - ball.y)
    if (!forced && Math.random() < .06) { ty = ty < H / 2 ? .3 : H - .3; d = Math.hypot(tx - ball.x, ty - ball.y); kick(-1, tx, ty, d / 16 + .3, Math.min(d * .07, 3), 'o', me) } else kick(best, tx, ty, d / 16 + .3, Math.min(d * .07, 3.4) + (d > 24 ? 1 : 0), 'p', me)
  }
  const doCross = () => {
    const me = sim.car, gx = P[me].t ? 0 : W; let best = -1, bs = -1e9
    mates(me).forEach(m => { if (P[m].gk) return; const sc = -Math.abs(R[m].x - (gx + (P[me].t ? 9 : -9))) * .6 - Math.abs(R[m].y - H / 2) * .5 + rnd(-9, 9) - (sim.rc[m] || 0) * 3 + (ROLE[m] === 'm' ? 2 : ROLE[m] === 'd' ? -1 : 0); if (sc > bs) { bs = sc; best = m } })
    if (best < 0) return doPass()
    const tx = cl(gx + (P[me].t ? 9 : -9) + rnd(-3, 3), 1, W - 1), ty = H / 2 + rnd(-5, 5), d = Math.hypot(tx - ball.x, ty - ball.y)
    kick(best, tx, ty, d / 15 + .5, 3.6, 'c', me)
  }
  const doClear = () => { const me = sim.car, dr = dirOf(P[me].t), tx = cl(ball.x + dr * rnd(30, 44), 4, W - 4), ty = cl(H / 2 + rnd(-22, 22), 3, H - 3), a = nearestTo(P[me].t, tx, ty, true), b = nearestTo(1 - P[me].t, tx, ty, true)
    kick(a, tx, ty, 1.6, 5, 'x', me); sim.fly.cand = [a, b] }
  const doShot = forced => { const me = sim.car, t = P[me].t, r = Math.random(), res = forced ? 'goal' : r < .5 ? 'save' : r < .85 ? 'wide' : 'block'
    const gx = t ? 0 : W, ex = res === 'wide' ? gx : res === 'goal' ? gx : gx + (t ? 1.3 : -1.3), gy = res === 'wide' ? H / 2 + (Math.random() < .5 ? -1 : 1) * rnd(4.8, 9) : H / 2 + rnd(-2.6, 2.6), d = Math.hypot(ex - ball.x, gy - ball.y)
    kick(-1, ex, gy, d / 20 + .3, res === 'wide' ? rnd(.5, 3) : rnd(.3, 1.4), 's', me); sim.fly.res = res }
  const sty = { wing: rnd(.35, .8), dir: rnd(.3, .8), hold: rnd(.1, .4), press: rnd(.2, .6), long: rnd(.04, .16) }
  const doBack = () => { const me = sim.car, dr = dirOf(P[me].t); let b = -1, bs = -1e9; mates(me).forEach(m => { const d = dist(R[m], R[me]); if (d < 6 || d > 30 || P[m].gk) return; const sc = -(R[m].x - R[me].x) * dr + oppNear(m)[1] + rnd(-6, 6); if (sc > bs) { bs = sc; b = m } }); if (b < 0) return doPass(); const tx = R[b].x, ty = R[b].y, d = Math.hypot(tx - ball.x, ty - ball.y); sim.prev = me; kick(b, tx, ty, d / 15 + .3, 1, 'p', me) }
  const doSwitch = () => { const me = sim.car, up = R[me].y > H / 2; let b = -1, bs = -1e9; mates(me).forEach(m => { if (P[m].gk) return; const dy = Math.abs(R[m].y - R[me].y); if (dy < 24) return; const sc = dy + oppNear(m)[1] * 1.5 + rnd(-6, 6); if (sc > bs) { bs = sc; b = m } }); if (b < 0) return doPass(); const tx = R[b].x + R[b].vx * .5, ty = R[b].y, d = Math.hypot(tx - ball.x, ty - ball.y); sim.prev = me; kick(b, cl(tx, 1, W - 1), ty, d / 18 + .5, 4, 'p', me) }
  const doTackle = () => { const [o, d] = oppNear(sim.car); if (o < 0 || d > 6) return false; if (Math.random() < .3) { const t = P[o].t; deadBall('libre', ball.x, ball.y, 1 - t); return true } setCar(o); sim.decide = rnd(.8, 1.6); sim.bt = 0; sim.ba = .4; return true }
  const decideAct = () => {
    const me = sim.car, p = P[me], c = R[me], gx = p.t ? 0 : W, dg = Math.abs(gx - c.x), og = W - dg, wide = Math.abs(c.y - H / 2) > 17, od = oppNear(me)[1], r = Math.random()
    if (p.gk) return doPass()
    if (sim.force === p.t) { if (dg < 34 && (me === sim.fscorer || dg < 20 || sim.ft > 9)) return doShot(true); return doPass(true) }
    if ((dg < 30 && !wide && r < .5) || (dg < 20 && r < .65) || (dg < 42 && r < .08)) return doShot()
    if (ROLE[me] === 'm' && dg < 36 && !wide && r < .12) return doShot()
    if (ROLE[me] === 'd' && dg < 24 && r < .2) return doShot()
    if (wide && dg < 40 && dg > 9 && r < .35 + sty.wing * .5) return doCross()
    if (od < 4.5 && r < .22 + sty.press * .25 && doTackle()) return
    if (dg > 40 && r < .12 + sty.hold * .2) return doBack()
    if (r < sty.long && og > 30) return doSwitch()
    if (og < 26 && od < 5 && r < .5) return doClear()
    if (r < .07) return doPass(false, true)
    if (r < .27 && od > 4) { sim.decide = rnd(1.2, 2.2); return }
    doPass()
  }
  const land = f => {
    if (f.kind === 'p') { const [o, d] = oppNear(f.to); setCar(d < 1.8 && Math.random() < .3 ? o : f.to); sim.bt = 0; sim.ba = Math.min(1, f.h / 2.2) }
    else if (f.kind === 'o') deadBall('banda', f.x1, f.y1, 1 - P[f.from].t, [(f.x1 - f.x0) / f.dur * .3, (f.y1 - f.y0) / f.dur * .3])
    else if (f.kind === 'c') { setCar(f.to); sim.decide = .5; sim.bt = 0; sim.ba = 1 }
    else if (f.kind === 'x') { const [a, b] = f.cand || [f.to, -1]; setCar(b >= 0 && Math.random() < .4 ? b : a); sim.bt = 0; sim.ba = 1 }
    else if (f.res === 'goal') { const t = P[f.from].t, k = P.findIndex(q => q.t !== t && q.gk && !q.gone); sim.mode = 'celeb'; sim.celeb = { t: 0, side: t, sc: f.from, gx: f.x1, gy: f.y1 }; sim.force = null; if (k >= 0) R[k].lie = 4
      ball.x = f.x1 + (t ? -.9 : .9); ball.y = f.y1; ball.z = .5 }
    else { const t = P[f.from].t, k = P.findIndex(q => q.t !== t && q.gk && !q.gone)
      if (f.res === 'save' && k >= 0) { setCar(k); sim.decide = 1.2 } else if (f.res === 'block' || Math.random() < .25) deadBall('corner', t ? 0 : W, f.y1 < H / 2 ? .6 : H - .6, t)
      else if (k >= 0) deadBall('arco', t ? 5.5 : W - 5.5, H / 2, 1 - t); else setCar(nearestTo(1 - t, ball.x, ball.y, true)) }
  }
  const simStart = () => { const [gx0, gy0] = getBall(); ball.x = gx0; ball.y = gy0; ball.z = .22; ball.from = null; sim.on = true; const k = nearestTo(null, gx0, gy0, false); setCar(k < 0 ? 0 : k) }
  const AP0 = { h: 1, w: 1, hr: 1, sk: '#e8b896', hc: '#2b1a10', st: 'short', bd: false }
  { const pick = (a, w) => { let x = Math.random() * w.reduce((u, v) => u + v, 0), i = 0; while (x > w[i] && i < a.length - 1) { x -= w[i]; i++ } return a[i] }
    R.forEach((r, i) => { const gk = P[i].gk; r.ap = { h: gk ? rnd(1, 1.1) : Math.random() < .12 ? rnd(1.08, 1.14) : Math.random() < .12 ? rnd(.9, .94) : rnd(.95, 1.06), w: rnd(.9, 1.12), hr: rnd(.94, 1.08),
      sk: pick(['#f4d3b5', '#e8b896', '#d79e72', '#b9784f', '#8a5535', '#5e3a24'], [14, 24, 20, 16, 14, 12]), hc: pick(['#15100a', '#2b1a10', '#4a2e17', '#7a5a2a', '#c9a24a', '#9a9a9a', '#a8431f'], [26, 30, 18, 10, 8, 3, 5]),
      st: pick(['short', 'long', 'curly', 'bald', 'band', 'afro'], [46, 14, 12, 8, 10, 10]), bd: Math.random() < .24 } }) } 
  const T = P.map(() => ({ g: rnd(.78, 1.25), sp: rnd(5.5, 7.1), ph: rnd(0, 6.28), f1: rnd(.22, .55), f2: rnd(.18, .45), a1: rnd(1, 3.2), a2: rnd(1, 3.6), lg: rnd(.9, 2.4), bx: W / 2, by: H / 2, run: null, rt: rnd(1, 6), off: rnd(-3, 3) }))
  const ROLE = P.map(p => p.gk ? 'g' : (() => { const d = Math.abs(p.bx - (p.t ? W : 0)); return d < 28 ? 'd' : d < 54 ? 'm' : 'f' })())
  const simStep = dt => {
    if (sim.force != null) { sim.ft += dt; if (sim.mode === 'own' && sim.car >= 0 && P[sim.car].t !== sim.force) { const a = nearestTo(sim.force, ball.x, ball.y, true); if (a >= 0) { setCar(a); sim.decide = .7 } } }
    if (sim.mode === 'celeb') { const cb = sim.celeb; cb.t += dt; if (cb.t > 6) { sim.mode = 'reset'; sim.rs = 0 } }
    else if (sim.mode === 'reset') { sim.rs += dt; ball.x = W / 2; ball.y = H / 2; ball.z = .22
      if (sim.rs > 4) { const t = 1 - sim.celeb.side, k = nearestTo(t, W / 2, H / 2, true); if (k >= 0) { R[k].x = W / 2 - dirOf(t) * .6; R[k].y = H / 2; setCar(k); sim.decide = 1.4; sim.poss = t } } }
    if (sim.mode === 'own' && (sim.car < 0 || P[sim.car].gone)) setCar(Math.max(0, nearestTo(null, ball.x, ball.y, false)))
    if (sim.mode === 'celeb' || sim.mode === 'reset') { /* escena de gol */ }
    else if (sim.mode === 'fly') { const f = sim.fly; f.t += dt; const k = Math.min(1, f.t / f.dur); f.k = k; ball.x = f.x0 + (f.x1 - f.x0) * k; ball.y = f.y0 + (f.y1 - f.y0) * k + (f.curve || 0) * Math.sin(k * Math.PI); ball.z = .22 + 4 * f.h * k * (1 - k); if (k >= 1) { sim.fly = null; sim.mode = 'x'; land(f); if (sim.mode === 'x') setCar(Math.max(0, nearestTo(null, ball.x, ball.y, false))) } }
    else if (sim.mode === 'own') { const c = R[sim.car]; ball.x += ((c.x + c.fx * .8) - ball.x) * Math.min(1, dt * 14); ball.y += ((c.y + c.fy * .8) - ball.y) * Math.min(1, dt * 14); sim.bt += dt; ball.z = .22 + Math.abs(Math.sin(c.ph * 1.2)) * .18 + (sim.bt < 1 ? Math.abs(Math.sin(sim.bt * 10)) * .7 * sim.ba * Math.exp(-sim.bt * 3.2) : 0)
      sim.decide -= dt; sim.pt += dt
      if (sim.decide <= 0) { sim.decide = rnd(1.4, 2.8); decideAct() }
      else { const [o, d] = oppNear(sim.car); if (sim.force !== P[sim.car].t && d < 1.6 && Math.random() < dt * .8 && !P[sim.car].gk) {
        const me = sim.car; R[o].lie = .6
        if (Math.random() < .3) { R[me].lie = 1.8; deadBall('libre', cl(R[me].x, 2, W - 2), cl(R[me].y, 1, H - 1), P[me].t, null, me) } else setCar(o) } } }
    else if (sim.mode === 'dead') { const d0 = sim.dead, tk = R[d0.tk]
      if (d0.roll) { d0.rt += dt; ball.x += d0.vx * dt; ball.y += d0.vy * dt; const f = Math.exp(-2.4 * dt); d0.vx *= f; d0.vy *= f; ball.z = .22 + Math.abs(Math.sin(d0.rt * 9)) * .55 * Math.exp(-d0.rt * 1.7); d0.x = ball.x; d0.y = ball.y; if (Math.hypot(d0.vx, d0.vy) < .5) { d0.roll = false; ball.z = .22; if (d0.kind === 'banda') { d0.y = d0.y < H / 2 ? .3 : H - .3; d0.x = cl(d0.x, 1, W - 1); ball.x = d0.x; ball.y = d0.y } } }
      else { ball.x = d0.x; ball.y = d0.y }
      if (dist(tk, ball) < 1.1) { d0.wait += dt; if (d0.kind === 'banda' && d0.wait > .5) sim.up = d0.tk
        if (d0.wait > (d0.kind === 'corner' ? 1.5 : d0.kind === 'libre' ? 2.2 : 1.1)) { const me = d0.tk, k = d0.kind; setCar(me)
          if (k === 'corner') { const gxA = d0.tt ? 0 : W, ms = mates(me).sort((a, b) => Math.hypot(R[a].x - (gxA + (d0.tt ? 9 : -9)), R[a].y - H / 2) - Math.hypot(R[b].x - (gxA + (d0.tt ? 9 : -9)), R[b].y - H / 2)); if (ms.length) { const pk = ms.slice(0, 6).filter(k => k !== me), q = pk[Math.floor(Math.random() * pk.length)] ?? ms[0]; sim.rc[q] = (sim.rc[q] || 0) + 1; kick(q, R[q].x, R[q].y, 1.3, 4.2, 'c', me) } else sim.decide = .3 }
          else if (k === 'libre') { const gA = P[me].t ? 0 : W; if (Math.abs(gA - ball.x) < 34) { doShot(); sim.fly.curve = (Math.random() < .5 ? -1 : 1) * rnd(1.5, 3.5); sim.fly.h += 1.4 } else sim.decide = .1 }
          else sim.decide = k === 'banda' ? .15 : .4 } } }
    // jugadores
    const rk = P.map((q, i) => i)
    P.forEach((p, i) => { const r = R[i]; if (p.gone) { r.vx = r.vy = 0; return }
      const T0 = T[i], ro = ROLE[i], clk = performance.now() / 1000, dr = dirOf(p.t), has = p.t === sim.poss, wd = Math.abs(p.by - H / 2) > 18; let tx, ty, sp = T0.sp; if (r.lie > 0) r.lie -= dt
      T0.bx += (ball.x - T0.bx) * Math.min(1, dt / T0.lg); T0.by += (ball.y - T0.by) * Math.min(1, dt / T0.lg)   // cada uno reacciona a su ritmo
      const gain = (ro === 'd' ? .36 : ro === 'm' ? .52 : .6) * T0.g, push = has ? (ro === 'f' ? 15 : ro === 'm' ? 9 : wd ? 14 : 3) : (ro === 'f' ? -2 : ro === 'm' ? -6 : -8)
      tx = p.bx + (T0.bx - W / 2) * (p.gk ? .04 : gain) + (p.gk ? 0 : push * dr * (.7 + .6 * (Math.sin(T0.ph + clk * .13) + 1) / 2) + T0.off + Math.sin(clk * T0.f1 + T0.ph) * T0.a1); ty = p.by + (T0.by - H / 2) * (p.gk ? .12 : .2 + .1 * T0.g) + (p.gk ? 0 : Math.cos(clk * T0.f2 + T0.ph * 1.7) * T0.a2)
      if (!p.gk && sim.mode === 'own') {
        if (has && i !== sim.car && !T0.run && ro !== 'd' && (T0.rt -= dt) < 0) { T0.rt = rnd(3, 9); if (Math.random() < .6) T0.run = { t: rnd(2, 3.8), x: cl(r.x + dr * rnd(14, 26), 6, W - 6), y: wd ? (p.by < H / 2 ? 3 : H - 3) : cl(r.y + rnd(-16, 16), 4, H - 4) } }   // desmarques y apoyos de los que no tienen el balón
        if (T0.run) { T0.run.t -= dt; if (T0.run.t <= 0 || !has) T0.run = null; else { tx = T0.run.x; ty = T0.run.y; sp = 7.5 } }
        else if (!has && ro !== 'f') { const o = nearestTo(1 - p.t, tx, ty, true); if (o >= 0 && Math.hypot(R[o].x - tx, R[o].y - ty) < 15) { tx = tx * .55 + (R[o].x - dr * 1.8) * .45; ty = ty * .55 + R[o].y * .45 } }   // marca al rival más cercano
      }
      if (p.gk) { tx = p.t ? W - 3 : 3; ty = H / 2 + (ball.y - H / 2) * .12 } else { tx = cl(tx, 3, W - 3); ty = cl(ty, 3, H - 3) }
      if (sim.mode === 'celeb') { const cb = sim.celeb, sc = R[cb.sc]
        if (i === cb.sc) { tx = cl(cb.gx + (cb.side ? 4 : -4), 2, W - 2); ty = sc.y < H / 2 ? 2 : H - 2; sp = 8 }
        else if (p.t === cb.side && !p.gk) { const a = rank[i] * 2.4; tx = sc.x + Math.cos(a) * 2.2; ty = sc.y + Math.sin(a) * 2.2; sp = 7.5 }
        else if (r.lie > 0) { tx = r.x; ty = r.y; sp = 0 } else { tx = p.bx; ty = p.by; sp = p.t === cb.side ? 3 : 2 } }
      else if (sim.mode === 'reset') { tx = p.bx; ty = p.by; sp = 6.5 }
      else if (r.lie > 0) { tx = r.x; ty = r.y; sp = 0 }
      else if (sim.mode === 'dead' && sim.dead.kind === 'libre' && sim.dead.wall.includes(i)) { const q = sim.dead.wall.indexOf(i); tx = sim.dead.x + sim.dead.dir * 9; ty = sim.dead.y + (H / 2 - sim.dead.y) * .25 + (q - 1.5) * 1.1; sp = 7 }
      else if (sim.mode === 'own' && i === sim.car) { if (p.gk) { tx = r.x; ty = r.y; sp = 0 } else { tx = r.x + dr * 20; ty = r.y + (H / 2 - r.y) * (Math.abs(r.y - H / 2) > 17 ? .1 : .6); sp = sim.force === p.t ? 7.4 : 5.4 } }
      else if (sim.mode === 'fly' && sim.fly.kind === 's' && p.gk && p.t !== P[sim.fly.from].t && sim.fly.res !== 'wide') { tx = sim.fly.x1; ty = sim.fly.y1; sp = 9 }
      else if (sim.mode === 'fly' && (sim.fly.kind === 'p' || sim.fly.kind === 'c') && sim.fly.to === i) { tx = sim.fly.x1; ty = sim.fly.y1; sp = 8 }
      else if (sim.mode === 'dead' && i === sim.dead.tk) { tx = sim.dead.x; ty = sim.dead.y; sp = 7.5 }
      else if (sim.mode === 'dead' && sim.dead.kind === 'corner' && !p.gk) { const gxA = sim.dead.tt ? 0 : W, inw = sim.dead.tt ? 1 : -1, n = rank[i] % 5; tx = gxA + inw * (p.t === sim.dead.tt ? 5 + n * 2.6 : 4 + n * 2.2); ty = H / 2 - 7 + ((rank[i] * 3) % 13); sp = 7 }
      else if (!has && sim.mode === 'own' && !p.gk) { const dd = Math.hypot(ball.x - r.x, ball.y - r.y); if (dd < 14 && rk.filter(k => P[k].t === p.t && !P[k].gk && !P[k].gone && Math.hypot(ball.x - R[k].x, ball.y - R[k].y) < dd - .01).length < 2) { tx = ball.x; ty = ball.y; sp = 7.6 } }
      const ex = tx - r.x, ey = ty - r.y, d = Math.hypot(ex, ey) || 1, v = Math.min(sp, d * 1.6)
      const ak = Math.min(1, dt * (2.3 + T[i].g * 1.3)); r.vx += (ex / d * v - r.vx) * ak; r.vy += (ey / d * v - r.vy) * ak })
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { if (P[i].gone || P[j].gone) continue; const a = R[i], b = R[j], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy); if (d < 1.4 && d > .01) { const k = (1.4 - d) * .5; a.x += dx / d * k; a.y += dy / d * k; b.x -= dx / d * k; b.y -= dy / d * k } }
    P.forEach((p, i) => { const r = R[i]; if (p.gone) return; r.x = cl(r.x + r.vx * dt, 0, W); r.y = cl(r.y + r.vy * dt, 0, H); const sp = Math.hypot(r.vx, r.vy); r.v = sp; r.ph += sp * dt * 1.45
      if (sp > .6) { r.fx += (r.vx / sp - r.fx) * Math.min(1, dt * 7); r.fy += (r.vy / sp - r.fy) * Math.min(1, dt * 7) }
      if (sim.mode === 'own' && i === sim.car && sp < .6) { r.fx = dirOf(p.t); r.fy = 0 } })
    att(RR, cl(ball.x - 7 * dirOf(sim.poss), 4, W - 4), cl(ball.y + (ball.y < H / 2 ? 9 : -9), 3, H - 3), dt, 6)
  }
  box.__sim = { sim, ball, deadBall, R }
  box.__lp3d = { goal: (side, idx) => { if (!sim.on) return; sim.force = side; sim.fscorer = idx >= 0 && P[idx] && P[idx].t === side ? idx : -1; sim.ft = 0 } }
  let last = 0, htT0 = 0, htOn = false
  const frame = t => {
    requestAnimationFrame(frame)
    const dt = Math.min(.05, (t - last) / 1000); last = t
    if (!visible() || document.hidden) return
    size(); if (!cv.width) return
    const tt = (t / 1000) % TT; setCam(!follow)
    const goalOn = sim.force != null || sim.mode === 'celeb' || sim.mode === 'reset', ht = live && !pre && !goalOn && !!half(); if (ht && !htOn) { htT0 = t; ball.x = W / 2; ball.y = H / 2; ball.z = .22 } const wasHt = htOn; htOn = ht; if (!ht && !pre) { if (wasHt) P.forEach((q, i) => { R[i].x = q.bx; R[i].y = q.by; R[i].v = 0 }); hid.fill(false); refHid = false } const th = ((t - htT0) / 1000) % TH
    const useSim = live && !pre && !ht && (!busy() || goalOn); if (useSim && !sim.on) simStart(); else if (!useSim) sim.on = false
    if (follow) { const tx = live ? Math.max(12, Math.min(W - 12, ball.x)) : pre ? (tt < 13 ? W / 2 + 22 * Math.sin(t / 3500) : W / 2) : W / 2 + 26 * Math.sin(t / 7000); camX += (tx - camX) * Math.min(1, dt * 2.4); F = 1900 * Wc / 1280 * Math.max(1, Math.min(1.7, 820 / Wc)) * zk; OFF = 0; camY += ((live ? H / 2 + (ball.y - H / 2) * .9 : H / 2) - camY) * Math.min(1, dt * 2); const q = pr(camX, camY, 0); OFF = Hc * .54 - q[1]; K = 1 }
    else { camX += (W / 2 - camX) * Math.min(1, dt * 4); F = FULLF; OFF = FULLOFF; K = Math.max(1.3, Math.min(3.2, 24 / (1.8 * pr(camX, H / 2, 0)[2]))) }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, Wc, Hc)
    // objetivos
    const [bx, by] = pre ? [ball.x, ball.y] : getBall()
    if (!pre && !sim.on && !ht && Math.abs(bx - ball.tx) > .01 || Math.abs(by - ball.ty) > .01) { ball.from = [ball.x, ball.y]; ball.tx = bx; ball.ty = by; ball.t = 0; const d = Math.hypot(bx - ball.from[0], by - ball.from[1]); ball.dur = Math.max(.35, Math.min(1.1, d / 26)); ball.h = Math.min(d * .09, 4.5) }
    if (pre) show(t, tt, dt)
    else if (ht) showHT(t, th, dt)
    else if (sim.on) simStep(dt)
    else if (ball.from) { ball.t += dt; const k = Math.min(1, ball.t / ball.dur), e = k * k * (3 - 2 * k); ball.x = ball.from[0] + (ball.tx - ball.from[0]) * e; ball.y = ball.from[1] + (ball.ty - ball.from[1]) * e; ball.z = .22 + 4 * ball.h * k * (1 - k); if (k >= 1) ball.from = null } else { ball.x = ball.tx; ball.y = ball.ty; ball.z = .22 }
    if (!pre && !sim.on && !ht) P.forEach((p, i) => { if (live) att(R[i], p.x, p.y, dt, p.gk ? 5 : 8.2); else att(R[i], p.x + Math.sin(t / 1300 + i * 1.7) * 1.8, p.y + Math.cos(t / 1700 + i * 2.3) * 1.5, dt, 1.6) })
    if (!pre && !sim.on && !ht) att(RR, RF.x, RF.y, dt, 6)
    if (pre && tt >= 13 && tt < 32) { const f = tt < 13.5 ? (tt - 13) / .5 : tt > 31.5 ? (32 - tt) / .5 : 1; if (tt < 27) drawRoom(t / 1000, tt - 13); else drawTunnel(t / 1000, (tt - 27) / 5); if (f < 1) { c.fillStyle = `rgba(0,0,0,${1 - f})`; c.fillRect(0, 0, Wc, Hc) } vig(); return }
    if (ht && th >= 8 && th < 27) { const f = th < 8.5 ? (th - 8) / .5 : th > 26.5 ? (27 - th) / .5 : 1; if (th < 22) drawRoom(t / 1000, th - 8); else drawTunnel(t / 1000, (th - 22) / 5); if (f < 1) { c.fillStyle = `rgba(0,0,0,${1 - f})`; c.fillRect(0, 0, Wc, Hc) } vig(); return }
    drawScene(t / 1000)
    // jugador con el balón / cercanos
    const list = []
    P.forEach((p, i) => { if (!p.gone && !hid[i]) list.push([pr(R[i].x, R[i].y, 0)[1], 'p', i]) })
    if (!refHid) list.push([pr(RR.x, RR.y, 0)[1], 'r']); list.push([pr(ball.x, ball.y, 0)[1] - .01, 'b']); list.sort((a, b) => a[0] - b[0])
    lbs.length = 0; list.forEach(([, k, i]) => {
      if (k === 'b') { const g = pr(ball.x, ball.y, 0), b = pr(ball.x, ball.y, ball.z); c.fillStyle = '#0007'; c.beginPath(); c.ellipse(g[0], g[1], g[2] * K * .3, g[2] * K * .1, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.strokeStyle = '#111'; c.lineWidth = 1.2; c.beginPath(); c.arc(b[0], g[1] - (g[1] - b[1]) * K, Math.max(2.6, b[2] * K * .22), 0, 7); c.fill(); c.stroke(); return }
      if (k === 'r') { const up = ref.classList.contains('up'), cd = ref.classList.contains('card'); const hd = fig(RR, '#161616', '#161616', t, { up: up || cd || (sim.on && sim.mode === 'dead' && sim.dead.kind === 'libre' && sim.dead.wait < 1.2) }); if (cd) { const s = pr(RR.x, RR.y, 0)[2]; c.fillStyle = att0(ref.querySelector('.rcc')); c.fillRect(hd[0] + s * K * .18, hd[1] - s * K * .5, s * K * .16, s * K * .24) }
        if (pre && tt > 31.5 && tt < 33.8) { const k = (tt - 31.5) / 2.3, q = pr(RR.x, RR.y, 2 + 3.2 * 4 * k * (1 - k)), sx = q[0], sy = q[1] - (q[1] - pr(RR.x, RR.y, 0)[1]) * (K - 1), rw = Math.max(2, q[2] * K * .1); c.fillStyle = '#fbbf24'; c.beginPath(); c.ellipse(sx + hd[0] * 0, sy, rw, rw * Math.abs(Math.cos(t / 60)), 0, 0, 7); c.fill() }
        return }
      const p = P[i], g = dots[i], cl = g.classList, shirt = att0(g.querySelector('.jb')), shorts = att0(g.querySelector('.jo')), cel = cl.contains('cel'), sad = cl.contains('sad')
      let jump = cel ? Math.abs(Math.sin(t / 180 + i)) * .5 : 0, up = cel || (sim.on && sim.up === i), lean = 0
      if (sim.on) { const f = sim.fly
        if (sim.mode === 'fly' && f) { if (f.h > 1.5 && f.k > .72 && (i === f.to || i === f.opp)) jump = (i === f.to ? .55 : .4) * Math.sin(Math.min(1, (f.k - .72) / .28) * Math.PI)
          if (f.kind === 's' && f.res !== 'wide' && p.gk && p.t !== P[f.from].t && f.k > .3) { jump = .5 * Math.sin(Math.min(1, (f.k - .3) / .7) * Math.PI); up = true; lean = .9 * (R[i].fx < 0 ? -1 : 1) } }
        if (sim.mode === 'celeb' && sim.celeb && p.t === sim.celeb.side && !p.gk && (i === sim.celeb.sc || dist(R[i], R[sim.celeb.sc]) < 7)) { up = true; jump = Math.abs(Math.sin(t / 150 + i)) * .45 }
        if (R[i].lie > 0) { lean = 1.4 * (R[i].fx < 0 ? -1 : 1); jump = 0; up = false } }
      const hd = fig(R[i], shirt, shorts, t, { up, sad: sad || (sim.on && sim.mode === 'celeb' && sim.celeb && p.t !== sim.celeb.side), jump, lean })
            if (p.nm) label(hd[0], hd[1] - 4, p.n + ' ' + p.nm)
      let bx2 = hd[0] - ((p.cards ? 1 : 0) + (p.goals || 0)) * 4
      if (p.cards) { c.fillStyle = p.cards >= 2 || p.red ? '#e74c3c' : '#f4d03f'; c.fillRect(bx2, hd[1] - 22, 6, 9); bx2 += 8 }
      for (let q = 0; q < (p.goals || 0); q++) { c.fillStyle = '#fff'; c.strokeStyle = '#222'; c.lineWidth = 1; c.beginPath(); c.arc(bx2 + 3 + q * 7, hd[1] - 17, 3.2, 0, 7); c.fill(); c.stroke() }
    })
    vig()
  }
  requestAnimationFrame(frame)
}
