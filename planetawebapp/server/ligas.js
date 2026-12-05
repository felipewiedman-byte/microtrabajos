// Ligas de pronósticos entre amigos. Se juega con los pronósticos que ya existen (pred.js): gana quien más puntos sume entre el inicio y el fin de la liga.
// Gratis (sin dinero) o con entrada: la entrada se paga con las pasarelas de la web, el bote es la suma de entradas y la casa se queda una comisión.
// El dinero del premio NO se envía solo: el administrador ve a quién pagarle en el panel y marca cada premio como entregado.
// Todo está apagado por defecto (leaguesOn / leaguesPaid) porque las ligas con dinero dependen de la ley de cada país.
const crypto = require('node:crypto')

module.exports = function ligas({ db, S, now, notify, PR, hasPay }) {
  db.exec(`CREATE TABLE IF NOT EXISTS leagues (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, owner INTEGER NOT NULL, fee INTEGER NOT NULL DEFAULT 0, period TEXT NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', commission INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS league_members (league INTEGER NOT NULL, uid INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (league, uid));
    CREATE TABLE IF NOT EXISTS league_prizes (id INTEGER PRIMARY KEY AUTOINCREMENT, league INTEGER NOT NULL, uid INTEGER NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, paid_at INTEGER, note TEXT);
    CREATE INDEX IF NOT EXISTS lm_uid ON league_members(uid); CREATE INDEX IF NOT EXISTS lg_owner ON leagues(owner, status); CREATE INDEX IF NOT EXISTS lg_status ON leagues(status, ends)`)
  try { db.exec('ALTER TABLE leagues ADD COLUMN maxm INTEGER NOT NULL DEFAULT 0') } catch { /* ya existe */ }   // 0 = sin límite; 2 = duelo 1 contra 1

  const cfg = () => { const s = S(); return { on: s.leaguesOn === true, paid: s.leaguesOn === true && s.leaguesPaid === true, commission: Math.min(50, Math.max(0, +s.leagueCommission || 0)), min: Math.max(1000, +s.leagueMinFee || 5000), max: Math.max(1000, +s.leagueMaxFee || 100000), countries: String(s.leagueCountries || 'ALL').split(/[\s,;]+/).filter(Boolean).map(x => x.toLowerCase()), currency: String(s.currency || 'COP') } }
  const countryOk = (c, user) => c.countries.includes('all') || c.countries.includes(String(user?.country || '').toLowerCase())
  const canPaid = (c, user) => c.paid && hasPay() && countryOk(c, user)
  const code = () => { for (;;) { const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', rb = crypto.randomBytes(6); let x = ''; for (const v of rb) x += AB[v % AB.length]; if (!db.prepare('SELECT 1 FROM leagues WHERE code = ?').get(x)) return x } }
  const full = l => l.maxm > 0 && db.prepare('SELECT COUNT(*) n FROM league_members WHERE league = ?').get(l.id).n >= l.maxm
  const joinOpen = l => l.status === 'open' && now() < Math.min(l.ends, l.starts + 24 * 3600e3)

  function standings(l) {
    return db.prepare(`SELECT m.uid, m.paid, u.name, u.handle, u.avatar, u.hue, COALESCE(SUM(p.pts), 0) AS pts, COUNT(p.mid) AS n
      FROM league_members m JOIN users u ON u.id = m.uid LEFT JOIN pred p ON p.uid = m.uid AND p.done = 1 AND p.ko >= ? AND p.ko < ? AND p.hit != ''
      WHERE m.league = ? GROUP BY m.uid ORDER BY pts DESC, n DESC, m.at ASC`).all(l.starts, l.ends, l.id)
  }
  const potOf = l => { const n = db.prepare('SELECT COUNT(*) n FROM league_members WHERE league = ? AND paid = 1').get(l.id).n, gross = n * l.fee, cut = Math.floor(gross * l.commission / 100); return { payers: n, gross, prize: gross - cut, cut } }
  const view = (l, uid) => {
    const me = db.prepare('SELECT paid FROM league_members WHERE league = ? AND uid = ?').get(l.id, uid), pot = potOf(l)
    const prizes = l.status === 'done' || l.status === 'void' ? db.prepare('SELECT p.uid, p.kind, p.amount, p.paid, u.name FROM league_prizes p JOIN users u ON u.id = p.uid WHERE p.league = ?').all(l.id) : []
    return { id: l.id, code: l.code, name: l.name, fee: l.fee, duel: l.maxm === 2, period: l.period, starts: l.starts, ends: l.ends, status: l.status, commission: l.commission, owner: l.owner === uid, member: !!me, paid: !!me?.paid, joinOpen: joinOpen(l), pot, prizes }
  }

  function create(user, b) {
    const c = cfg(); if (!c.on) return { code: 403, error: 'Las ligas no están activas todavía.' }
    const name = String(b.name || '').trim().slice(0, 40); if (name.length < 3) return { code: 400, error: 'Ponle un nombre a la liga (mínimo 3 letras).' }
    const duel = b.duel === true, fee = Math.round(+b.fee || 0), period = b.period === 'month' ? 'month' : 'week'
    if (fee < 0) return { code: 400, error: 'Entrada no válida.' }
    if (fee > 0) {
      if (!canPaid(c, user)) return { code: 403, error: 'Las ligas con entrada no están disponibles en tu país o en este momento.' }
      if (fee < c.min || fee > c.max) return { code: 400, error: `La entrada debe estar entre ${c.min} y ${c.max} ${c.currency}.` }
    }
    if (db.prepare("SELECT COUNT(*) n FROM leagues WHERE owner = ? AND status = 'open'").get(user.id).n >= 5) return { code: 400, error: 'Ya tienes 5 ligas abiertas. Espera a que termine alguna.' }
    const t = now(); let ends = period === 'month' ? t + 30 * 864e5 : PR.weekStart() + 7 * 864e5; if (ends - t < 2 * 864e5) ends += 7 * 864e5
    const r = db.prepare('INSERT INTO leagues (code, name, owner, fee, period, starts, ends, commission, created, maxm) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(code(), name, user.id, fee, period, t, ends, fee > 0 ? c.commission : 0, t, duel ? 2 : 0)
    const id = Number(r.lastInsertRowid)
    if (fee === 0) db.prepare('INSERT INTO league_members (league, uid, paid, at) VALUES (?, ?, 0, ?)').run(id, user.id, t)   // con entrada, el creador también paga la suya
    return { ok: true, id, code: db.prepare('SELECT code FROM leagues WHERE id = ?').get(id).code, needPay: fee > 0 }
  }
  function join(user, rawCode) {
    const c = cfg(); if (!c.on) return { code: 403, error: 'Las ligas no están activas todavía.' }
    const l = db.prepare('SELECT * FROM leagues WHERE code = ?').get(String(rawCode || '').trim().toUpperCase()); if (!l) return { code: 404, error: 'No existe una liga con ese código.' }
    if (db.prepare('SELECT 1 FROM league_members WHERE league = ? AND uid = ?').get(l.id, user.id)) return { ok: true, id: l.id }
    if (!joinOpen(l)) return { code: 409, error: 'Esta liga ya no admite jugadores nuevos.' }
    if (l.maxm && full(l)) return { code: 409, error: 'Este duelo ya tiene sus dos jugadores.' }
    if (l.fee > 0) { if (!canPaid(c, user)) return { code: 403, error: 'Las ligas con entrada no están disponibles en tu país o en este momento.' }; return { ok: true, id: l.id, needPay: true } }
    db.prepare('INSERT INTO league_members (league, uid, paid, at) VALUES (?, ?, 0, ?)').run(l.id, user.id, now())
    return { ok: true, id: l.id }
  }
  // lo llama applyPayment cuando se aprueba el pago de la entrada
  function paidEntry(uid, leagueId) { db.prepare('INSERT INTO league_members (league, uid, paid, at) VALUES (?, ?, 1, ?) ON CONFLICT(league, uid) DO UPDATE SET paid = 1').run(leagueId, uid, now()) }
  // para /api/pay: valida que se pueda pagar esa entrada y devuelve la liga
  function payable(user, id) {
    const c = cfg(), l = db.prepare('SELECT * FROM leagues WHERE id = ?').get(+id)
    if (!l || l.fee <= 0) return { error: 'Esa liga no tiene entrada.' }
    if (!canPaid(c, user)) return { error: 'Las ligas con entrada no están disponibles en tu país o en este momento.' }
    if (db.prepare('SELECT 1 FROM league_members WHERE league = ? AND uid = ? AND paid = 1').get(l.id, user.id)) return { error: 'Ya pagaste la entrada de esta liga.' }
    if (!joinOpen(l)) return { error: 'Esta liga ya no admite jugadores nuevos.' }
    if (l.maxm && full(l)) return { error: 'Este duelo ya tiene sus dos jugadores.' }
    return { league: l }
  }
  const mine = uid => db.prepare('SELECT l.* FROM leagues l JOIN league_members m ON m.league = l.id WHERE m.uid = ? ORDER BY (l.status = \'open\') DESC, l.ends DESC LIMIT 40').all(uid).concat(db.prepare("SELECT l.* FROM leagues l WHERE l.owner = ? AND l.fee > 0 AND l.status = 'open' AND NOT EXISTS (SELECT 1 FROM league_members m WHERE m.league = l.id AND m.uid = l.owner)").all(uid))
  const one = (id, uid) => { const l = db.prepare('SELECT * FROM leagues WHERE id = ?').get(+id); if (!l) return null
    const isMember = !!db.prepare('SELECT 1 FROM league_members WHERE league = ? AND uid = ?').get(l.id, uid); if (!isMember && l.owner !== uid) return null
    return { ...view(l, uid), standings: isMember ? standings(l).map(r => ({ uid: r.uid, name: r.name, handle: r.handle, avatar: r.avatar, hue: r.hue, pts: r.pts, n: r.n, paid: !!r.paid })) : [] } }

  // ---- cierre: cuando termina la liga (+6 h para que se repartan los puntos) se decide el ganador y se anotan los premios ----
  function close(l) {
    const rows = standings(l), top = rows[0]?.pts || 0, winners = top > 0 ? rows.filter(r => r.pts === top) : []
    db.exec('BEGIN IMMEDIATE')
    try {
      if (!db.prepare("UPDATE leagues SET status = ? WHERE id = ? AND status = 'open'").run(l.fee > 0 && potOf(l).payers < 2 ? 'void' : 'done', l.id).changes) { db.exec('ROLLBACK'); return }
      if (l.fee > 0) {
        const pot = potOf(l)
        if (pot.payers < 2) { for (const r of db.prepare('SELECT uid FROM league_members WHERE league = ? AND paid = 1').all(l.id)) db.prepare("INSERT INTO league_prizes (league, uid, kind, amount, note) VALUES (?, ?, 'reembolso', ?, 'Liga con un solo pagador')").run(l.id, r.uid, l.fee) }
        else if (winners.length) { const each = Math.floor(pot.prize / winners.length); for (const w of winners) if (w.paid) db.prepare("INSERT INTO league_prizes (league, uid, kind, amount) VALUES (?, ?, 'premio', ?)").run(l.id, w.uid, each) }
        else for (const r of db.prepare('SELECT uid FROM league_members WHERE league = ? AND paid = 1').all(l.id)) db.prepare("INSERT INTO league_prizes (league, uid, kind, amount, note) VALUES (?, ?, 'reembolso', ?, 'Nadie sumó puntos')").run(l.id, r.uid, l.fee)
      }
      db.exec('COMMIT')
    } catch (e) { try { db.exec('ROLLBACK') } catch { /* nada */ } console.error('[ligas] cierre', l.id, e.message); return }
    try {
      for (const w of winners) notify(w.uid, 'bizexp', null, null, `¡Ganaste la liga "${l.name}" con ${w.pts} puntos!` + (l.fee > 0 ? ' El administrador te pagará el premio.' : ''))
      for (const r of rows) if (!winners.some(w => w.uid === r.uid)) notify(r.uid, 'bizexp', null, null, `Terminó la liga "${l.name}". Revisa la tabla final.`)
    } catch { /* el aviso es un extra */ }
  }
  function sweep() { for (const l of db.prepare("SELECT * FROM leagues WHERE status = 'open' AND ends < ?").all(now() - 6 * 3600e3)) close(l) }
  setInterval(() => { try { sweep() } catch (e) { console.error('[ligas]', e.message) } }, 5 * 60e3).unref()
  setTimeout(() => { try { sweep() } catch { /* nada */ } }, 50e3).unref()

  // ---- panel del administrador: premios por entregar ----
  const adminList = () => ({
    prizes: db.prepare('SELECT p.id, p.league, p.uid, p.kind, p.amount, p.paid, p.paid_at, p.note, l.name AS league_name, u.name, u.handle, u.email FROM league_prizes p JOIN leagues l ON l.id = p.league JOIN users u ON u.id = p.uid ORDER BY p.paid ASC, p.id DESC LIMIT 200').all(),
    leagues: db.prepare("SELECT l.id, l.name, l.fee, l.status, l.ends, l.commission, (SELECT COUNT(*) FROM league_members WHERE league = l.id) AS members, (SELECT COUNT(*) FROM league_members WHERE league = l.id AND paid = 1) AS payers FROM leagues l ORDER BY l.id DESC LIMIT 100").all().map(l => ({ ...l, cut: Math.floor(l.payers * l.fee * l.commission / 100) })),
  })
  const markPaid = (id, paid) => db.prepare('UPDATE league_prizes SET paid = ?, paid_at = ? WHERE id = ?').run(paid ? 1 : 0, paid ? now() : null, +id).changes > 0
  return { cfg, create, join, paidEntry, payable, mine: uid => mine(uid).map(l => view(l, uid)), one, adminList, markPaid, sweep }
}
