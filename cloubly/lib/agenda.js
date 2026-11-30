// Agenda de citas para negocios de servicios: horarios disponibles según el horario del negocio, la duración
// de cada servicio y cuántas citas atiende a la vez. Todo en la hora local del negocio (fecha 'AAAA-MM-DD' + minutos).
const { db, one, all, run, now, tx, tryExec } = require('./db');
const S = require('./shop');
const U = require('./util');
const Countries = require('./countries');
const I = require('./i18n');

db.exec(`CREATE TABLE IF NOT EXISTS appointments (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  product_id INTEGER, service TEXT NOT NULL, price_cents INTEGER NOT NULL DEFAULT 0, day TEXT NOT NULL, start_min INTEGER NOT NULL, end_min INTEGER NOT NULL,
  customer_name TEXT NOT NULL, customer_phone TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', code TEXT NOT NULL, created_at INTEGER NOT NULL)`);
tryExec('CREATE INDEX IF NOT EXISTS idx_appt_day ON appointments(shop_id, day, status)');
// Seña (anticipo): monto, estado (none, pending, paid, failed, refunded), medio (mp, pp), referencia del pago, vencimiento de la retención y un código para volver a la cita.
for (const q of ["ALTER TABLE appointments ADD COLUMN dep_cents INTEGER NOT NULL DEFAULT 0", "ALTER TABLE appointments ADD COLUMN dep_status TEXT NOT NULL DEFAULT 'none'", "ALTER TABLE appointments ADD COLUMN dep_provider TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE appointments ADD COLUMN dep_ref TEXT NOT NULL DEFAULT ''", 'ALTER TABLE appointments ADD COLUMN dep_expires INTEGER', 'ALTER TABLE appointments ADD COLUMN dep_paid_at INTEGER', "ALTER TABLE appointments ADD COLUMN token TEXT NOT NULL DEFAULT ''",
  // Correo del cliente (opcional, para confirmación y recordatorio), recordatorio enviado, quién canceló y cuándo se reprogramó.
  "ALTER TABLE appointments ADD COLUMN customer_email TEXT NOT NULL DEFAULT ''", 'ALTER TABLE appointments ADD COLUMN remind_sent INTEGER', "ALTER TABLE appointments ADD COLUMN cancelled_by TEXT NOT NULL DEFAULT ''", 'ALTER TABLE appointments ADD COLUMN rescheduled_at INTEGER', 'ALTER TABLE appointments ADD COLUMN confirm_sent INTEGER']) { try { db.exec(q); } catch { /* la columna ya existe */ } }
// Profesionales (equipo): cada uno con su horario y los servicios que hace. staff_services vacío = hace todos los servicios.
db.exec(`CREATE TABLE IF NOT EXISTS staff (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE, name TEXT NOT NULL,
  hours TEXT NOT NULL DEFAULT '{}', active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)`);
tryExec('CREATE INDEX IF NOT EXISTS idx_staff_shop ON staff(shop_id, active, sort)');
db.exec('CREATE TABLE IF NOT EXISTS staff_services (staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE, product_id INTEGER NOT NULL, PRIMARY KEY (staff_id, product_id))');
for (const q of ['ALTER TABLE appointments ADD COLUMN staff_id INTEGER', "ALTER TABLE appointments ADD COLUMN staff_name TEXT NOT NULL DEFAULT ''"]) { try { db.exec(q); } catch { /* la columna ya existe */ } }
// Índices parciales para las tareas periódicas (seña pendiente, seña por vencer y recordatorios): miran solo las filas que importan.
tryExec("CREATE INDEX IF NOT EXISTS idx_appt_deppend ON appointments(created_at) WHERE dep_status='pending'");
tryExec("CREATE INDEX IF NOT EXISTS idx_appt_await ON appointments(dep_expires) WHERE status='awaiting_payment'");
tryExec('CREATE UNIQUE INDEX IF NOT EXISTS idx_appt_code ON appointments(shop_id, code)'); // si ya hubiera códigos repetidos antiguos, no se crea y el sistema sigue funcionando
tryExec("CREATE INDEX IF NOT EXISTS idx_appt_remind ON appointments(day) WHERE remind_sent IS NULL AND customer_email<>''");
// Bloqueos: días completos (start_min NULL) o franjas de horas dentro de un rango de días (vacaciones, festivos, un día cerrado...).
db.exec(`CREATE TABLE IF NOT EXISTS agenda_blocks (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  day_from TEXT NOT NULL, day_to TEXT NOT NULL, start_min INTEGER, end_min INTEGER, reason TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)`);
tryExec('CREATE INDEX IF NOT EXISTS idx_blk_shop ON agenda_blocks(shop_id, day_to)');
try { db.exec('ALTER TABLE agenda_blocks ADD COLUMN staff_id INTEGER'); } catch { /* ya existe */ } // NULL = todo el negocio; con valor = solo ese profesional

const KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const NAMES = { sun: 'Dom', mon: 'Lun', tue: 'Mar', wed: 'Mié', thu: 'Jue', fri: 'Vie', sat: 'Sáb' };
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const toM = (s) => parseInt(s.slice(0, 2), 10) * 60 + parseInt(s.slice(3), 10);
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const label = (m, lang) => I.fmtTime(hhmm(m), lang);

// Fecha y minuto actuales en la zona horaria del negocio.
function localNow(shop) {
  const f = require('./tzfmt').get(shop.tz, false); let p; try { p = f ? f.formatToParts(new Date()) : null; } catch { p = null; }
  const g = (t) => p.find((x) => x.type === t).value;
  return p ? { day: `${g('year')}-${g('month')}-${g('day')}`, mins: parseInt(g('hour'), 10) * 60 + parseInt(g('minute'), 10) } : { day: new Date().toISOString().slice(0, 10), mins: 0 };
}
const addDays = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dowKey = (day) => KEYS[new Date(day + 'T12:00:00Z').getUTCDay()];
const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(String(d || ''));

// Ventana de atención de un día [abre, cierra) en minutos; si cierra después de medianoche, hasta las 24:00.
function window_(shop, day) {
  const h = S.parseHours(shop.hours)[dowKey(day)];
  if (!h) return null;
  const o = toM(h[0]), c = toM(h[1]);
  return [o, c > o ? c : 24 * 60];
}
// ---- Equipo ----
// Profesionales activos que hacen un servicio (vacío si el negocio no usa equipo o su plan no lo incluye).
function staffFor(shop, pid) {
  if (!shop.staff_ok) return [];
  const rows = all('SELECT * FROM staff WHERE shop_id=? AND active=1 ORDER BY sort, id', shop.id);
  if (!rows.length || !pid) return rows;
  const links = all(`SELECT staff_id, product_id FROM staff_services WHERE staff_id IN (${rows.map(() => '?').join(',')})`, ...rows.map((r) => r.id));
  return rows.filter((r) => { const l = links.filter((x) => x.staff_id === r.id); return !l.length || l.some((x) => x.product_id === pid); });
}
const hoursOf = (raw) => { try { const h = JSON.parse(raw || '{}'); return h && typeof h === 'object' ? h : {}; } catch { return {}; } };
// Ventana de un profesional en un día: su horario propio (si lo tiene) dentro del horario del negocio.
function staffWindow(shop, st, day) {
  const w = window_(shop, day); if (!w) return null;
  const own = hoursOf(st.hours);
  if (!Object.keys(own).length) return w;
  const h = own[dowKey(day)]; if (!h) return null;
  const o = Math.max(w[0], toM(h[0])), c = Math.min(w[1], toM(h[1]) > toM(h[0]) ? toM(h[1]) : 24 * 60);
  return c > o ? [o, c] : null;
}
// Prepara un día: devuelve una función que dice qué profesionales están libres a una hora. Se reutiliza para listar horarios y para reservar.
function prepTeam(shop, dur, day, ignoreId, team) {
  const bl = all('SELECT start_min s, end_min e, staff_id sid FROM agenda_blocks WHERE shop_id=? AND day_from<=? AND day_to>=?', shop.id, day, day);
  const busy = all("SELECT start_min s, end_min e, staff_id sid FROM appointments WHERE shop_id=? AND day=? AND id<>? AND status NOT IN ('cancelled','expired') AND NOT (status='awaiting_payment' AND dep_expires<?)", shop.id, day, ignoreId, now());
  const wins = new Map(team.map((st) => [st.id, staffWindow(shop, st, day)]));
  const ov = (x, m) => x.s < m + dur && x.e > m;
  return {
    blockedAll: bl.some((b) => b.sid === null && b.s === null),
    free(m) { // { list: profesionales libres, loose: citas sin profesional que ocupan un lugar }
      if (bl.some((b) => b.sid === null && b.s !== null && ov(b, m))) return { list: [], loose: 0 };
      const list = team.filter((st) => { const w = wins.get(st.id); if (!w || m < w[0] || m + dur > w[1]) return false;
        if (bl.some((b) => b.sid === st.id && (b.s === null || ov(b, m)))) return false;
        return !busy.some((b) => b.sid === st.id && ov(b, m)); });
      return { list, loose: busy.filter((b) => b.sid === null && ov(b, m)).length };
    },
    load: (id) => busy.filter((b) => b.sid === id).length,
  };
}
// Horarios libres de un servicio en un día. Con equipo (opt.team): libre si el profesional elegido (opt.staff) —o cualquiera— lo está.
function slots(shop, dur, day, ignoreId = 0, opt = {}) {
  const w = window_(shop, day); if (!w || !(dur > 0)) return [];
  const t = localNow(shop), step = Math.max(5, Math.min(120, shop.agenda_step || 30)), cap = Math.max(1, Math.min(20, shop.agenda_cap || 1));
  if (day < t.day || day > addDays(t.day, Math.max(1, Math.min(60, shop.agenda_days || 14)))) return [];
  const out = [];
  if (opt.team && opt.team.length) {
    const P = prepTeam(shop, dur, day, ignoreId, opt.team); if (P.blockedAll) return [];
    for (let m = w[0]; m + dur <= w[1]; m += step) {
      if (day === t.day && m < t.mins + 30) continue;
      const f = P.free(m), n = opt.staff ? f.list.filter((x) => x.id === opt.staff).length : f.list.length - f.loose;
      if (n > 0) out.push({ m, t: label(m, shop.lang) });
    }
    return out;
  }
  const bl = all('SELECT start_min s, end_min e FROM agenda_blocks WHERE shop_id=? AND day_from<=? AND day_to>=? AND staff_id IS NULL', shop.id, day, day);
  if (bl.some((b) => b.s === null)) return []; // día bloqueado completo
  const busy = all("SELECT start_min s, end_min e FROM appointments WHERE shop_id=? AND day=? AND id<>? AND status NOT IN ('cancelled','expired') AND NOT (status='awaiting_payment' AND dep_expires<?)", shop.id, day, ignoreId, now());
  for (let m = w[0]; m + dur <= w[1]; m += step) {
    if (day === t.day && m < t.mins + 30) continue; // mínimo 30 min de anticipación
    if (bl.some((b) => b.s < m + dur && b.e > m)) continue; // franja bloqueada
    if (busy.filter((b) => b.s < m + dur && b.e > m).length < cap) out.push({ m, t: label(m, shop.lang) });
  }
  return out;
}
// Próximos días con atención (y si les queda algún horario).
function days(shop, dur, ignoreId = 0, opt = {}) {
  const tt = I.tr(shop.lang);
  const t = localNow(shop), n = Math.max(1, Math.min(60, shop.agenda_days || 14)), out = [];
  for (let i = 0; i <= n && out.length < 21; i++) {
    const day = addDays(t.day, i);
    if (!window_(shop, day)) continue;
    const d = new Date(day + 'T12:00:00Z');
    const es = I.norm(shop.lang) === 'es', sh = es ? null : I.dayShort(day, shop.lang);
    out.push({ day, wd: i === 0 ? tt('Hoy') : i === 1 ? tt('Mañana') : (es ? NAMES[dowKey(day)] : sh.wd), dm: es ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` : sh.dm, free: slots(shop, dur, day, ignoreId, opt).length });
  }
  return out;
}
function fmtDay(day, lang) { if (I.norm(lang) !== 'es') return I.dayLong(day, lang); const d = new Date(day + 'T12:00:00Z'); return `${({ sun: 'domingo', mon: 'lunes', tue: 'martes', wed: 'miércoles', thu: 'jueves', fri: 'viernes', sat: 'sábado' })[dowKey(day)]} ${d.getUTCDate()} de ${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][d.getUTCMonth()]}`; }

// ÚNICA puerta para saber qué se reserva: un servicio del negocio (p) o, si p viene ausente o vacío, una "Cita" genérica
// con la duración del negocio. Un p con valor que no resuelve (inexistente, inactivo, sin duración o de otro negocio) devuelve
// null: nunca cae en la genérica.
function resolve(shop, p) {
  if (p === undefined || p === null || p === '') return { id: null, name: I.tr(shop.lang)('Cita'), price_cents: 0, dur: Math.max(5, Math.min(720, parseInt(shop.appt_duration, 10) || 30)) };
  const r = one('SELECT id, name, price_cents, duration FROM products WHERE id=? AND shop_id=? AND active=1', parseInt(p, 10) || 0, shop.id);
  return r && r.duration > 0 ? { id: r.id, name: r.name, price_cents: r.price_cents, dur: r.duration } : null;
}

// Crea la reserva verificando de nuevo, dentro de una transacción, que el horario siga libre.
function book(shop, b) {
  const t = I.tr(shop.lang);
  const name = U.clean(b.name, 60), phone = U.intlPhone(b.phone, Countries.dialOf(shop)), note = U.clean(b.note, 300), email = String(b.email || '').trim().toLowerCase().slice(0, 120), day = String(b.day || ''), m = parseInt(b.start, 10);
  if (!shop.agenda_on) throw U.fail(400, t('Este negocio no está recibiendo reservas en línea.'));
  if (name.length < 2) throw U.fail(400, t('Escribe tu nombre.'));
  if (!phone) throw U.fail(400, t('Escribe tu WhatsApp para confirmarte la cita.'));
  const p = resolve(shop, b.product);
  if (!p) throw U.fail(400, t('Ese servicio no se puede reservar en línea.'));
  if (!isDay(day) || !(m >= 0)) throw U.fail(400, t('Elige el día y la hora.'));
  // Seña: si el negocio la pide (y tiene un medio de cobro conectado), la cita queda "esperando pago" y retiene el horario unos minutos.
  const D = require('./deposits'), need = D.required(shop, p.price_cents), pay = String(b.pay || '');
  if (need.cents > 0 && !need.providers.includes(pay)) throw U.fail(402, t('Para reservar hay que pagar la seña.'));
  // Equipo: con un solo profesional se asigna solo; con varios, el cliente elige uno o "cualquiera".
  const team = staffFor(shop, p.id), want = String(b.staff || ''), pick = team.length > 1 && /^\d+$/.test(want) ? parseInt(want, 10) : 0;
  if (pick && !team.some((x) => x.id === pick)) throw U.fail(400, t('Ese profesional no está disponible para este servicio.'));
  return tx(() => {
    const only = team.length === 1 ? team[0].id : pick || 0;
    if (!slots(shop, p.dur, day, 0, { team, staff: only }).some((x) => x.m === m)) throw U.fail(409, t('Ese horario se acaba de ocupar. Elige otro, por favor.'));
    let st = null;
    if (team.length) { // se asigna el profesional: el elegido o, con "cualquiera", el menos ocupado ese día
      const P = prepTeam(shop, p.dur, day, 0, team), f = P.free(m).list;
      st = (only ? f.find((x) => x.id === only) : f.sort((a, c) => P.load(a.id) - P.load(c.id))[0]) || null;
      if (!st) throw U.fail(409, t('Ese horario se acaba de ocupar. Elige otro, por favor.'));
    }
    // Número de reserva: el mayor usado + 1 (con COUNT se repetía si se borraba alguna cita)
    const last = one("SELECT COALESCE(MAX(CAST(SUBSTR(code, 2) AS INTEGER)), 0) m, COUNT(*) c FROM appointments WHERE shop_id=?", shop.id), n = Math.max(last.m, last.c) + 1, dep = need.cents > 0;
    const a = { code: 'R' + n, service: p.name, price_cents: p.price_cents, day, start_min: m, end_min: m + p.dur, customer_name: name, customer_phone: phone, note, dep_cents: dep ? need.cents : 0, dep_provider: dep ? pay : '', dep_status: dep ? 'pending' : 'none', staff_id: st ? st.id : null, staff_name: st ? st.name : '', token: require('crypto').randomBytes(12).toString('hex'), customer_email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : '' };
    a.id = Number(run('INSERT INTO appointments(shop_id,product_id,service,price_cents,day,start_min,end_min,customer_name,customer_phone,note,code,created_at,status,dep_cents,dep_status,dep_provider,dep_expires,token,customer_email,staff_id,staff_name) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      shop.id, p.id, a.service, a.price_cents, day, m, a.end_min, name, phone, note, a.code, now(), dep ? 'awaiting_payment' : 'pending', a.dep_cents, a.dep_status, a.dep_provider, dep ? D.hold() : null, a.token, a.customer_email, a.staff_id, a.staff_name).lastInsertRowid);
    return a;
  });
}
const text = (shop, a) => { const t = I.tr(shop.lang), L = shop.lang; return [`📅 *${t('Nueva reserva {c}', { c: a.code })}*`, '', `• ${a.service}${a.price_cents > 0 ? ' — ' + S.money(a.price_cents, shop.currency, S.shopLocale(shop)) : ''}`, `🗓️ ${fmtDay(a.day, L)}`, `🕒 ${t('{a} a {b}', { a: label(a.start_min, L), b: label(a.end_min, L) })}`, a.staff_name ? `🙋 ${t('Con {p}', { p: a.staff_name })}` : '', '', `👤 ${a.customer_name}`, a.note ? `📝 ${a.note}` : '', a.dep_status === 'paid' ? `💳 ${t('Seña pagada: {m}', { m: S.money(a.dep_cents, shop.currency, S.shopLocale(shop)) })}` : ''].filter((l, i, arr) => l || (arr[i - 1] && arr[i - 1] !== '')).join('\n').trim(); };
module.exports = { staffFor, staffWindow, prepTeam, toM, hhmm, slots, days, resolve, book, text, fmtDay, label, localNow, addDays, isDay };
