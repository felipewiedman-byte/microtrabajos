// Gestión de una cita por el cliente (con el enlace único de su cita): calendario, cancelar, cambiar horario, y correos.
const { one, run, tx, now } = require('./db');
const A = require('./agenda');
const I = require('./i18n');
const S = require('./shop');
const mail = require('./mail');
const U = require('./util');
const TC = require('./ttlcache');

// ---- Fechas: hora local del negocio -> instante UTC ----
function offsetMs(tz, utc) { // diferencia (ms) entre la hora local de la zona y UTC en ese instante
  const f = require('./tzfmt').get(tz, true); if (!f) throw new Error('zona horaria inválida');
  const p = f.formatToParts(new Date(utc));
  const g = (t) => parseInt(p.find((x) => x.type === t).value, 10);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - utc;
}
function utcOf(tz, day, mins) {
  const [y, m, d] = day.split('-').map(Number), naive = Date.UTC(y, m - 1, d, Math.floor(mins / 60), mins % 60);
  let t; try { t = naive - offsetMs(tz, naive); t = naive - offsetMs(tz, t); } catch { t = naive; }
  return t;
}
const startMs = (shop, a) => utcOf(shop.tz, a.day, a.start_min);
const endMs = (shop, a) => utcOf(shop.tz, a.day, a.end_min);

// ---- Calendario ----
const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
function fold(line) { // RFC 5545: líneas de hasta 75 octetos, continuación con espacio
  const out = []; let cur = '', bytes = 0;
  for (const ch of line) { const n = Buffer.byteLength(ch); if (bytes + n > 74) { out.push(cur); cur = ' ' + ch; bytes = 1 + n; } else { cur += ch; bytes += n; } }
  out.push(cur); return out.join('\r\n');
}
function details(shop, a, base) {
  const t = I.tr(shop.lang);
  return { title: `${a.service} · ${shop.name}`, where: [shop.address, shop.city].filter(Boolean).join(', '), desc: [t('Reserva {c}', { c: a.code }), a.staff_name ? t('Con {p}', { p: a.staff_name }) : '', a.price_cents > 0 ? S.money(a.price_cents, shop.currency, S.shopLocale(shop)) : '', `${base}/t/${shop.slug}/cita/${a.token}`].filter(Boolean).join('\n') };
}
function ics(shop, a, base) {
  const d = details(shop, a, base), t = I.tr(shop.lang), host = (base || '').replace(/^https?:\/\//, '') || 'cloubly';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cloubly//Agenda//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${a.code}-${shop.id}-${a.id}@${host}`, `DTSTAMP:${stamp(now())}`, `DTSTART:${stamp(startMs(shop, a))}`, `DTEND:${stamp(endMs(shop, a))}`,
    `SUMMARY:${esc(d.title)}`, ...(d.where ? [`LOCATION:${esc(d.where)}`] : []), `DESCRIPTION:${esc(d.desc)}`, `URL:${base}/t/${shop.slug}/cita/${a.token}`,
    `STATUS:${a.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`, 'BEGIN:VALARM', 'TRIGGER:-PT60M', 'ACTION:DISPLAY', `DESCRIPTION:${esc(t('Tu cita en {n}', { n: shop.name }))}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  return L.map(fold).join('\r\n') + '\r\n';
}
function googleUrl(shop, a, base) {
  const d = details(shop, a, base);
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: d.title, dates: `${stamp(startMs(shop, a))}/${stamp(endMs(shop, a))}`, details: d.desc, location: d.where }).toString();
}

// ---- Reglas de cambio ----
const OPEN = ['pending', 'confirmed'];
function canManage(shop, a) { // { ok, why }
  if (shop.cust_cutoff < 0) return { ok: false, why: 'off' };
  if (!OPEN.includes(a.status)) return { ok: false, why: 'status' };
  const left = startMs(shop, a) - now();
  if (left <= 0) return { ok: false, why: 'past' };
  if (left < shop.cust_cutoff * 3600000) return { ok: false, why: 'late' };
  return { ok: true };
}
function cancelByCustomer(shop, a) {
  const t = I.tr(shop.lang), g = canManage(shop, a);
  if (!g.ok) throw U.fail(409, g.why === 'late' ? t('Ya no se puede cancelar en línea. Escríbele al negocio.') : t('Esta cita ya no se puede cancelar.'));
  run("UPDATE appointments SET status='cancelled', cancelled_by='customer' WHERE id=? AND status IN ('pending','confirmed')", a.id);
  TC.bustPrefix(`ag:${shop.id}:`);
  notifyOwner(shop, a, 'cancel').catch(() => {});
}
function reschedule(shop, a, day, m) {
  const t = I.tr(shop.lang), g = canManage(shop, a);
  if (!g.ok) throw U.fail(409, g.why === 'late' ? t('Ya no se puede cambiar en línea. Escríbele al negocio.') : t('Esta cita ya no se puede cambiar.'));
  m = parseInt(m, 10); if (!A.isDay(day) || !(m >= 0)) throw U.fail(400, t('Elige el día y la hora.'));
  const dur = a.end_min - a.start_min, team = A.staffFor(shop, a.product_id), keep = a.staff_id && team.some((x) => x.id === a.staff_id) ? a.staff_id : (team.length === 1 ? team[0].id : 0);
  const out = tx(() => {
    if (!A.slots(shop, dur, day, a.id, { team, staff: keep }).some((x) => x.m === m)) throw U.fail(409, t('Ese horario se acaba de ocupar. Elige otro, por favor.'));
    // Si ya había pagado la seña sigue confirmada; si no, el negocio debe volver a confirmar el nuevo horario.
    const st = a.dep_status === 'paid' ? 'confirmed' : 'pending';
    if (team.length && !keep) { // cita sin profesional (anterior al equipo): se le asigna uno libre
      const P = A.prepTeam(shop, dur, day, a.id, team), f = P.free(m).list.sort((x, y) => P.load(x.id) - P.load(y.id))[0];
      if (f) run('UPDATE appointments SET staff_id=?, staff_name=? WHERE id=?', f.id, f.name, a.id);
    }
    run('UPDATE appointments SET day=?, start_min=?, end_min=?, status=?, remind_sent=NULL, confirm_sent=NULL, rescheduled_at=? WHERE id=?', day, m, m + dur, st, now(), a.id);
    return one('SELECT * FROM appointments WHERE id=?', a.id);
  });
  TC.bustPrefix(`ag:${shop.id}:`);
  notifyOwner(shop, out, 'resched', a).catch(() => {});
  return out;
}

// ---- Correos ----
const baseUrl = () => (process.env.BASE_URL || '').replace(/\/$/, '');
const manageUrl = (shop, a) => `${baseUrl()}/t/${shop.slug}/cita/${a.token}`;
const whenOf = (shop, a) => `${A.fmtDay(a.day, shop.lang)}, ${A.label(a.start_min, shop.lang)}`;
async function toCustomer(shop, a, kind) {
  if (!a.customer_email || !mail.configured() || shop.is_demo) return false;
  const t = I.tr(shop.lang), w = whenOf(shop, a) + (a.staff_name ? ' · ' + t('Con {p}', { p: a.staff_name }) : ''), place = [shop.address, shop.city].filter(Boolean).join(', ');
  const T = {
    received: [t('Recibimos tu reserva en {n}', { n: shop.name }), t('Reserva recibida'), [t('Hola {x}, recibimos tu reserva {c}.', { x: a.customer_name.split(' ')[0], c: a.code }), `${a.service} · ${w}`, t('El negocio la confirmará pronto por WhatsApp.')]],
    confirmed: [t('Tu cita en {n} está confirmada', { n: shop.name }), t('¡Cita confirmada!'), [t('Hola {x}, tu cita {c} quedó confirmada.', { x: a.customer_name.split(' ')[0], c: a.code }), `${a.service} · ${w}`]],
    reminder: [t('Recordatorio: tu cita en {n} es pronto', { n: shop.name }), t('Te esperamos'), [t('Hola {x}, te recordamos tu cita {c}.', { x: a.customer_name.split(' ')[0], c: a.code }), `${a.service} · ${w}`]],
  }[kind];
  if (place) T[2].push(t('Dónde: {p}', { p: place }));
  return mail.send({ to: a.customer_email, subject: T[0], title: T[1], lines: T[2], button: { text: t('Ver, cambiar o cancelar mi cita'), url: manageUrl(shop, a) } });
}
async function notifyOwner(shop, a, kind, old) {
  if (shop.is_demo) return false;
  const w0 = whenOf({ ...shop, lang: 'es' }, a);
  try { require('./push').notify(shop.id, { title: kind === 'cancel' ? `Cita cancelada ${a.code}` : `Cita cambiada ${a.code}`, body: `${a.customer_name} · ${a.service} · ${w0}`, url: '/panel/agenda' }); } catch { /* sin notificaciones push */ }
  const u = one('SELECT email, name FROM users WHERE id=?', shop.user_id); if (!u || !mail.configured()) return false;
  const t = I.tr('es'), w = whenOf({ ...shop, lang: 'es' }, a);
  const lines = kind === 'cancel' ? [`${a.customer_name} canceló su cita ${a.code}.`, `${a.service} · ${w}`, 'El horario quedó libre.'] : [`${a.customer_name} cambió su cita ${a.code}.`, `Antes: ${whenOf({ ...shop, lang: 'es' }, old)}`, `Ahora: ${w}`, 'Quedó por confirmar.'];
  return mail.send({ to: u.email, subject: kind === 'cancel' ? `Cita cancelada · ${a.customer_name}` : `Cita cambiada · ${a.customer_name}`, title: kind === 'cancel' ? 'Un cliente canceló su cita' : 'Un cliente cambió su cita', lines, button: { text: 'Abrir la agenda', url: `${baseUrl()}/panel/agenda` } });
}
// Recordatorio 24 h antes (una sola vez por cita). Solo si hay correo del cliente y SMTP configurado.
async function sendReminders() {
  if (!mail.configured()) return 0;
  const { all } = require('./db');
  const rows = all(`SELECT a.*, s.tz, s.name sname FROM appointments a JOIN shops s ON s.id=a.shop_id WHERE a.status IN ('pending','confirmed') AND a.customer_email<>'' AND a.remind_sent IS NULL AND a.day BETWEEN ? AND ? LIMIT 200`,
    new Date(now() - 86400000).toISOString().slice(0, 10), new Date(now() + 3 * 86400000).toISOString().slice(0, 10));
  let n = 0;
  for (const a of rows) {
    const shop = one('SELECT * FROM shops WHERE id=?', a.shop_id), left = startMs(shop, a) - now();
    if (left <= 0 || left > 24 * 3600000) continue;
    run('UPDATE appointments SET remind_sent=? WHERE id=?', now(), a.id); // se marca antes de enviar: nunca se manda dos veces
    if (a.created_at > now() - 2 * 3600000) continue; // reservó hace poco: ya tiene la confirmación
    if (await toCustomer(shop, a, 'reminder')) n++;
  }
  return n;
}
const schedule = () => setInterval(() => sendReminders().catch((e) => console.error('[Vitrina] Recordatorios:', e.message)), Number(process.env.REMIND_MS) || 10 * 60 * 1000).unref();
module.exports = { startMs, endMs, ics, googleUrl, canManage, cancelByCustomer, reschedule, toCustomer, notifyOwner, sendReminders, schedule, manageUrl, whenOf, utcOf };
