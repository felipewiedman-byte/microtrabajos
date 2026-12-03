const LIM = require('../lib/limits');
// Panel del dueño del negocio.
const express = require('express');
const bcrypt = require('bcryptjs');
const { one, all, run, now, tx, settings } = require('../lib/db');
const S = require('../lib/shop');
const Countries = require('../lib/countries');
const I18n = require('../lib/i18n');
const U = require('../lib/util');
const secrets = require('../lib/secrets');
const mp = require('../lib/mp');
const storage = require('../lib/storage');
const trial = require('../lib/trial');
const Tpl = require('../lib/templates');
const Themes = require('../lib/themes');
const Ref = require('../lib/referrals');
const Plans = require('../lib/plans');
const platpay = require('../lib/platpay');
const Opt = require('../lib/options');

// Texto nuevo: se recorta al máximo. Si el usuario no lo tocó, se conserva tal cual (no se borra lo ya guardado).
const keep = (v, old, max) => { const full = U.clean(v, 2000); return full === String(old || '') ? full : U.clean(v, max); };
const r = express.Router();
const own = U.requireOwner;
// Cualquier cambio del negocio invalida su catálogo en caché.
r.use((req, res, next) => { if (req.method === 'POST' && req.shop) res.on('finish', () => { require('../lib/pagecache').bust(req.shop.id); require('../lib/pagecache').bustKey('sitemap.xml'); require('../lib/ttlcache').bustPrefix(`ag:${req.shop.id}:`); }); next(); });
const L = (res, view, data = {}) => res.render('panel/' + view, { layout: 'panel', noindex: true, ...data });
// Volver de "entrar como" al panel de administración (sin exigir negocio: puede que el usuario ayudado no tenga uno todavía).
r.post('/salir-impersonar', (req, res) => {
  const backId = req.session.impersonatorId;
  if (!req.user || !backId) return res.redirect('/panel');
  delete req.session.impersonatorId;
  req.session.userId = backId;
  res.redirect('/admin/usuarios');
});

// ---------- Crear el negocio ----------
r.get('/crear', U.requireAuth, (req, res) => req.shop ? res.redirect('/panel') : res.render('panel/create', { title: 'Crea tu catálogo', form: { country: Countries.guess(req), currency: '', tz: '', sector: Tpl.has(String(req.query.sector)) ? req.query.sector : '' }, noindex: true }));
r.post('/crear', U.requireAuth, (req, res, next) => {
  try {
    if (req.shop) return res.redirect('/panel');
    const b = req.body, co = Countries.get(b.country) || Countries.get(Countries.fromTz(b.tz)), cur = S.CURRENCIES[b.currency] ? b.currency : (co ? co.currency : 'COP');
    const sector = Tpl.has(b.sector) ? b.sector : '', kindIn = S.KINDS[b.sector] ? b.sector : b.kind;
    const f = { name: U.clean(b.name, LIM.NAME), sector: b.sector || '', examples: b.examples === '1' ? '1' : '0', kind: sector ? Tpl.T[sector].kind : S.KINDS[kindIn] ? kindIn : 'productos', whatsapp: U.intlPhone(b.whatsapp, co && co.dial), city: U.clean(b.city, 60), country: co ? co.code : '', lang: co ? co.lang : 'es', currency: cur, tz: S.validTz(b.tz) ? b.tz : (co ? co.tz[0] : 'America/Bogota') };
    const bad = (error) => res.status(400).render('panel/create', { title: 'Crea tu catálogo', form: f, error, noindex: true });
    if (f.name.length < 2) return bad('Escribe el nombre de tu negocio.');
    if (!f.whatsapp) return bad('Escribe tu número de WhatsApp (con el código del país si no es el de tu país).');
    const slug = S.uniqueSlug(f.name);
    // Una prueba gratis por número de WhatsApp: evita crear cuentas nuevas para repetirla.
    const repeated = trial.used('wa', f.whatsapp) && !!req.user.trial_until;
    const ins = run('INSERT INTO shops(user_id,slug,name,kind,whatsapp,city,currency,tz,country,lang,sector,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', req.user.id, slug, f.name, f.kind, f.whatsapp, f.city, f.currency, f.tz, f.country, f.lang, sector, now());
    if (f.kind === 'productos') run("UPDATE shops SET layout='market' WHERE id=?", Number(ins.lastInsertRowid)); // los negocios de productos empiezan con el estilo Tienda
    const withExamples = sector && f.examples === '1';
    if (withExamples) Tpl.apply(Number(ins.lastInsertRowid), sector, { lang: f.lang, currency: f.currency });
    else if (sector) run('UPDATE shops SET kind=?, hours=?, color=?, agenda_on=?, agenda_step=? WHERE id=?', f.kind, JSON.stringify(Tpl.T[sector].hours), Tpl.T[sector].color, Tpl.T[sector].agenda ? 1 : 0, Tpl.T[sector].step, Number(ins.lastInsertRowid));
    if (repeated) run('UPDATE users SET trial_until=NULL WHERE id=?', req.user.id); else if (req.user.trial_until) trial.mark('wa', f.whatsapp);
    req.flash(repeated ? 'error' : 'ok', repeated ? 'Esta prueba gratis ya se usó con ese número de WhatsApp. Elige un plan para activar tu catálogo.' : withExamples ? '¡Listo! Tu negocio ya está armado con ejemplos. Cámbiales el nombre y el precio, y compártelo.' : '¡Listo! Tu catálogo ya existe. Agrega tus primeros productos.');
    res.redirect(withExamples ? '/panel' : '/panel/productos/nuevo');
  } catch (e) { next(e); }
});

// ---------- Resumen ----------
r.get('/', own, (req, res) => {
  const id = req.shop.id, today = S.dayKey();
  const startMonth = new Date(); startMonth.setUTCDate(1); startMonth.setUTCHours(0, 0, 0, 0);
  const d14 = S.dayKey(now() - 13 * 86400000);
  const visits = all('SELECT day, n FROM visits WHERE shop_id=? AND day>=? ORDER BY day', id, d14);
  const ordersByDay = all("SELECT date(created_at/1000,'unixepoch') day, COUNT(*) n FROM orders WHERE shop_id=? AND created_at>=? AND status<>'cancelled' GROUP BY day", id, now() - 14 * 86400000);
  const days = [];
  for (let i = 13; i >= 0; i--) { const d = S.dayKey(now() - i * 86400000); days.push({ d, v: (visits.find((x) => x.day === d) || {}).n || 0, o: (ordersByDay.find((x) => x.day === d) || {}).n || 0 }); }
  const st = {
    visitsToday: (visits.find((x) => x.day === today) || {}).n || 0,
    visits7: days.slice(-7).reduce((a, x) => a + x.v, 0),
    newOrders: one("SELECT COUNT(*) c FROM (SELECT 1 FROM orders WHERE shop_id=? AND status='new' LIMIT 99)", id).c,
    ordersMonth: one("SELECT COUNT(*) c FROM orders WHERE shop_id=? AND created_at>=? AND status<>'cancelled'", id, startMonth.getTime()).c,
    salesMonth: one("SELECT COALESCE(SUM(total_cents),0) s FROM orders WHERE shop_id=? AND created_at>=? AND status='done'", id, startMonth.getTime()).s,
    products: one('SELECT COUNT(*) c FROM products WHERE shop_id=?', id).c,
    samples: Tpl.samples(id),
  };
  // Asistente de bienvenida: cada paso se marca solo cuando el negocio lo hace.
  const svcs = req.shop.kind === 'servicios' || req.shop.agenda_on;
  const steps = [
    { done: st.samples === 0 && st.products >= 1, key: 'items' },
    { done: !!(req.shop.logo || req.shop.cover), key: 'brand' },
    { done: Object.keys(S.parseHours(req.shop.hours)).length > 0 && !!(req.shop.address || req.shop.city), key: 'hours' },
    { done: !!req.shop.sector, key: 'sector' },
    { done: !!req.shop.shared_at, key: 'share' },
  ];
  if (svcs) steps.splice(3, 0, { done: !!req.shop.agenda_on, key: 'agenda' });
  const top = res.locals.can('stats') ? all(`SELECT json_extract(j.value,'$.name') name, SUM(json_extract(j.value,'$.qty')) qty
    FROM orders o, json_each(o.items) j WHERE o.shop_id=? AND o.created_at>=? AND o.status<>'cancelled' GROUP BY name ORDER BY qty DESC LIMIT 5`, id, now() - 30 * 86400000) : [];
  const recent = all('SELECT * FROM orders WHERE shop_id=? ORDER BY id DESC LIMIT 5', id);
  L(res, 'index', { title: 'Resumen', st, days, top, recent, steps, tab: 'resumen' });
});

// Borra solo los ejemplos de la plantilla (los productos que el negocio creó o ya editó quedan intactos).
r.post('/ejemplos/borrar', own, (req, res, next) => {
  try { const n = Tpl.clearSamples(req.shop.id); req.flash('ok', n ? 'Listo, quitamos los ejemplos. Ahora agrega los tuyos.' : 'No había ejemplos para quitar.'); res.redirect(n ? '/panel/productos/nuevo' : '/panel'); } catch (e) { next(e); }
});

// ---------- Pedidos ----------
r.get('/pedidos', own, (req, res) => {
  const f = Object.keys(S.STATUS).includes(req.query.estado) ? req.query.estado : '';
  const page = Math.max(1, U.int(req.query.page, 1)), per = 25;
  const where = f ? 'shop_id=? AND status=?' : 'shop_id=?', args = f ? [req.shop.id, f] : [req.shop.id];
  const total = one(`SELECT COUNT(*) c FROM orders WHERE ${where}`, ...args).c;
  const rows = all(`SELECT * FROM orders WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...args, per, (page - 1) * per).map((o) => ({ ...o, list: JSON.parse(o.items) }));
  // Foto de cada producto del pedido (una sola consulta para toda la página).
  const ids = [...new Set(rows.flatMap((o) => o.list.map((it) => +it.id)).filter(Boolean))];
  const pics = ids.length ? Object.fromEntries(all(`SELECT id, image, images FROM products WHERE shop_id=? AND id IN (${ids.map(() => '?').join(',')})`, req.shop.id, ...ids).map((p) => [p.id, p.image || Opt.gallery(p)[0] || ''])) : {};
  rows.forEach((o) => o.list.forEach((it) => { it.img = pics[it.id] || ''; }));
  const Rv = require('../lib/reviews'), Tr = require('../lib/tracking'); rows.forEach((o) => { o.reviewUrl = Rv.linkFor(res.locals.baseUrl, req.shop, o.id); o.trackUrl = Tr.linkFor(res.locals.baseUrl, req.shop, o.id); });
  res.locals.CARRIERS = Tr.CARRIERS;
  L(res, 'orders', { title: 'Pedidos', rows, f, page, pages: Math.max(1, Math.ceil(total / per)), tab: 'pedidos' });
});
// Tiquete para imprimir (impresora térmica de 58/80 mm o una hoja normal).
r.get('/pedidos/:id/imprimir', own, (req, res, next) => {
  const o = one('SELECT * FROM orders WHERE id=? AND shop_id=?', U.int(req.params.id), req.shop.id);
  if (!o) return next(U.fail(404, 'Pedido no encontrado.'));
  res.render('panel/ticket', { layout: 'none', o, items: JSON.parse(o.items), shop: req.shop });
});
// Número de guía de la transportadora (opcional): el cliente lo ve en su página de seguimiento.
r.post('/pedidos/:id/guia', own, (req, res, next) => {
  try {
    const T = require('../lib/tracking'), o = one('SELECT id FROM orders WHERE id=? AND shop_id=?', U.int(req.params.id), req.shop.id);
    if (!o) throw U.fail(404, 'Pedido no encontrado.');
    const code = U.clean(req.body.code, 60).replace(/[^\w.\- ]/g, ''), carrier = T.CARRIERS[req.body.carrier] ? req.body.carrier : (code ? 'otra' : '');
    run('UPDATE orders SET ship_carrier=?, ship_code=? WHERE id=?', code ? carrier : '', code, o.id);
    req.flash('ok', code ? 'Guía guardada: tu cliente ya la ve en su seguimiento.' : 'Guía eliminada.');
    res.redirect(U.safeNext(req.body.back || '/panel/pedidos') + '#o' + o.id);
  } catch (e) { next(e); }
});
r.post('/pedidos/:id/estado', own, (req, res, next) => {
  try {
    const o = one('SELECT * FROM orders WHERE id=? AND shop_id=?', U.int(req.params.id), req.shop.id);
    const to = req.body.estado;
    if (!o || !S.STATUS[to]) throw U.fail(400, 'Pedido no encontrado.');
    tx(() => {
      // Al cancelar se devuelve el inventario y el uso del cupón; al reabrir se vuelve a descontar.
      if (to === 'cancelled' && o.status !== 'cancelled') {
        for (const it of JSON.parse(o.items)) run('UPDATE products SET stock = stock + ? WHERE id=? AND stock IS NOT NULL', it.qty, it.id);
        if (o.coupon_code) run('UPDATE coupons SET uses = MAX(0, uses - 1) WHERE shop_id=? AND code=?', o.shop_id, o.coupon_code);
      } else if (o.status === 'cancelled' && to !== 'cancelled') {
        for (const it of JSON.parse(o.items)) run('UPDATE products SET stock = MAX(0, stock - ?) WHERE id=? AND stock IS NOT NULL', it.qty, it.id);
        if (o.coupon_code) run('UPDATE coupons SET uses = uses + 1 WHERE shop_id=? AND code=?', o.shop_id, o.coupon_code);
      }
      run('UPDATE orders SET status=? WHERE id=?', to, o.id);
      if (to !== o.status) require('../lib/tracking').log(o.id, to);
    });
    res.redirect(U.safeNext(req.body.back || '/panel/pedidos'));
  } catch (e) { next(e); }
});

// ---------- Agenda (citas) ----------
r.get('/agenda', own, (req, res) => {
  const A = require('../lib/agenda'), t = A.localNow(req.shop), past = req.query.ver === 'pasadas';
  const rows = past ? all("SELECT * FROM appointments WHERE shop_id=? AND day<? AND (status<>'expired' OR dep_status='paid') ORDER BY day DESC, start_min DESC LIMIT 100", req.shop.id, t.day)
    : all("SELECT * FROM appointments WHERE shop_id=? AND day>=? AND (status<>'expired' OR dep_status='paid') ORDER BY day, start_min LIMIT 300", req.shop.id, t.day);
  const blocks = all('SELECT b.*, (SELECT name FROM staff WHERE id=b.staff_id) staff_name FROM agenda_blocks b WHERE b.shop_id=? AND b.day_to>=? ORDER BY b.day_from, b.start_min LIMIT 100', req.shop.id, t.day);
  const team = res.locals.can('staff') ? all('SELECT id, name FROM staff WHERE shop_id=? AND active=1 ORDER BY sort, id', req.shop.id) : [], pro = team.find((x) => x.id === U.int(req.query.pro));
  L(res, 'agenda', { title: 'Agenda', tab: 'agenda', team, pro: pro ? pro.id : 0, rows: pro ? rows.filter((a) => a.staff_id === pro.id) : rows, past, A, blocks, today: t.day, tomorrow: A.addDays(t.day, 1), mailOn: require('../lib/mail').configured() });
});
// Bloqueos de la agenda: un día, un rango de días (vacaciones) o unas horas. Las citas que ya existan no se cancelan solas.
r.post('/agenda/bloqueos', own, (req, res, next) => {
  try {
    const A = require('../lib/agenda'), b = req.body, t = A.localNow(req.shop), day = (v) => (A.isDay(v) && !Number.isNaN(Date.parse(v + 'T12:00:00Z')) ? String(v) : '');
    const from = day(b.from), to = day(b.to) || from, hours = b.scope === 'hours', sid = one('SELECT id FROM staff WHERE id=? AND shop_id=?', U.int(b.staff), req.shop.id);
    if (!from) throw U.fail(400, 'Elige la fecha del bloqueo.');
    if (to < from) throw U.fail(400, 'La fecha final no puede ser anterior a la inicial.');
    if (to < t.day) throw U.fail(400, 'Ese bloqueo ya pasó.');
    if (A.addDays(from, 366) < to) throw U.fail(400, 'El bloqueo puede durar como máximo un año.');
    let sm = null, em = null;
    if (hours) {
      if (!/^\d\d:\d\d$/.test(String(b.hs)) || !/^\d\d:\d\d$/.test(String(b.he))) throw U.fail(400, 'Elige la hora de inicio y la de fin.');
      sm = A.toM(b.hs); em = A.toM(b.he);
      if (!(sm >= 0 && em <= 1440 && sm < em)) throw U.fail(400, 'La hora de fin debe ser posterior a la de inicio.');
    }
    const reason = U.clean(b.reason, 80);
    run('INSERT INTO agenda_blocks(shop_id,day_from,day_to,start_min,end_min,reason,created_at,staff_id) VALUES (?,?,?,?,?,?,?,?)', req.shop.id, from, to, sm, em, reason, now(), sid ? sid.id : null);
    const clash = one("SELECT COUNT(*) n FROM appointments WHERE shop_id=? AND day>=? AND day<=? AND status NOT IN ('cancelled','expired')" + (hours ? ' AND start_min<? AND end_min>?' : ''), ...[req.shop.id, from, to, ...(hours ? [em, sm] : [])]).n;
    req.flash(clash ? 'error' : 'ok', clash ? `Bloqueo guardado. Ojo: ya tienes ${clash} cita${clash === 1 ? '' : 's'} en ese período; no se cancelan solas, revísalas en la lista.` : 'Bloqueo guardado: tus clientes ya no verán esos horarios.');
    res.redirect('/panel/agenda');
  } catch (e) { if (e.status === 400) { req.flash('error', e.message); return res.redirect('/panel/agenda'); } next(e); }
});
r.post('/agenda/bloqueos/:id/borrar', own, (req, res) => {
  run('DELETE FROM agenda_blocks WHERE id=? AND shop_id=?', U.int(req.params.id), req.shop.id);
  req.flash('ok', 'Bloqueo eliminado: esos horarios vuelven a estar disponibles.');
  res.redirect('/panel/agenda');
});
r.post('/agenda/:id', own, (req, res) => {
  const to = req.body.estado, id = U.int(req.params.id), prev = one('SELECT status FROM appointments WHERE id=? AND shop_id=?', id, req.shop.id);
  if (prev && ['confirmed', 'done', 'cancelled', 'pending'].includes(to)) {
    run("UPDATE appointments SET status=?, cancelled_by=CASE WHEN ?='cancelled' THEN 'owner' ELSE '' END WHERE id=? AND shop_id=?", to, to, id, req.shop.id);
    // Al confirmar, el cliente que dejó su correo recibe la confirmación (una sola vez por horario).
    if (to === 'confirmed' && prev.status !== 'confirmed') {
      const a = one('SELECT * FROM appointments WHERE id=?', id);
      if (a && a.customer_email && !a.confirm_sent) { run('UPDATE appointments SET confirm_sent=? WHERE id=?', now(), id); require('../lib/appt').toCustomer(req.shop, a, 'confirmed').catch(() => {}); }
    }
  }
  res.redirect(U.safeNext(req.body.back || '/panel/agenda'));
});
// Marca que ya le recordaste la cita al cliente (se usa al tocar "Recordar por WhatsApp").
r.post('/agenda/:id/recordado', own, (req, res) => { run('UPDATE appointments SET remind_sent=? WHERE id=? AND shop_id=? AND remind_sent IS NULL', now(), U.int(req.params.id), req.shop.id); res.json({ ok: true }); });

// ---------- Equipo: profesionales con agenda propia ----------
r.get('/equipo', own, (req, res) => {
  const rows = all('SELECT * FROM staff WHERE shop_id=? ORDER BY sort, id', req.shop.id);
  const svc = all('SELECT id, name, duration FROM products WHERE shop_id=? AND active=1 AND duration>0 ORDER BY sort, id', req.shop.id);
  const byStaff = new Map(rows.map((x) => [x.id, []]));
  if (rows.length) for (const l of all(`SELECT staff_id, product_id FROM staff_services WHERE staff_id IN (${rows.map(() => '?').join(',')})`, ...rows.map((r) => r.id))) byStaff.get(l.staff_id).push(l.product_id);
  const links = Object.fromEntries(byStaff);
  const ed = U.int(req.query.e) ? rows.find((x) => x.id === U.int(req.query.e)) : null;
  const hours = S.parseHours(ed ? ed.hours : '{}'), shopHours = S.parseHours(req.shop.hours);
  L(res, 'team', { title: 'Equipo', tab: 'equipo', rows, svc, links, ed, hours, shopHours, canStaff: res.locals.can('staff'), counts: Object.fromEntries(all("SELECT staff_id, COUNT(*) c FROM appointments WHERE shop_id=? AND staff_id IS NOT NULL AND day>=? AND status IN ('pending','confirmed') GROUP BY staff_id", req.shop.id, require('../lib/agenda').localNow(req.shop).day).map((x) => [x.staff_id, x.c])) });
});
r.post('/equipo/guardar', own, (req, res, next) => {
  try {
    if (!res.locals.can('staff')) throw U.fail(403, 'El equipo está disponible en el plan Pro.');
    const b = req.body, id = U.int(b.id, 0), name = U.clean(b.name, 40), s = req.shop;
    if (name.length < 2) throw U.fail(400, 'Escribe el nombre del profesional.');
    const old = id ? one('SELECT * FROM staff WHERE id=? AND shop_id=?', id, s.id) : null;
    if (id && !old) throw U.fail(404, 'No encontrado.');
    if (!old && one('SELECT COUNT(*) c FROM staff WHERE shop_id=?', s.id).c >= 30) throw U.fail(400, 'Llegaste al máximo de 30 profesionales.');
    const hours = b.custom_hours === '1' ? S.hoursFromForm(b) : '{}', active = b.active ? 1 : 0;
    const sid = old ? old.id : Number(run('INSERT INTO staff(shop_id,name,hours,active,sort,created_at) VALUES (?,?,?,?,?,?)', s.id, name, hours, active, one('SELECT COALESCE(MAX(sort),0)+1 n FROM staff WHERE shop_id=?', s.id).n, now()).lastInsertRowid);
    if (old) run('UPDATE staff SET name=?, hours=?, active=? WHERE id=?', name, hours, active, sid);
    // Servicios que hace (solo productos de este negocio con duración); ninguno marcado = hace todos.
    run('DELETE FROM staff_services WHERE staff_id=?', sid);
    const want = [].concat(b.services || []).map((v) => U.int(v, 0)).filter(Boolean);
    for (const p of all(`SELECT id FROM products WHERE shop_id=? AND duration>0 AND id IN (${want.map(() => '?').join(',') || '0'})`, s.id, ...want)) run('INSERT OR IGNORE INTO staff_services(staff_id,product_id) VALUES (?,?)', sid, p.id);
    if (old) run('UPDATE appointments SET staff_name=? WHERE staff_id=? AND shop_id=?', name, sid, s.id);
    req.flash('ok', old ? 'Profesional actualizado.' : 'Profesional agregado. Ya aparece en tu agenda pública.');
    res.redirect('/panel/equipo');
  } catch (e) { next(e); }
});
r.post('/equipo/:id/borrar', own, (req, res) => {
  const id = U.int(req.params.id);
  // Las citas ya hechas conservan el nombre; las futuras quedan sin profesional asignado.
  if (one('SELECT 1 x FROM staff WHERE id=? AND shop_id=?', id, req.shop.id)) { run('UPDATE appointments SET staff_id=NULL WHERE staff_id=? AND shop_id=?', id, req.shop.id); run('DELETE FROM agenda_blocks WHERE staff_id=? AND shop_id=?', id, req.shop.id); run('DELETE FROM staff WHERE id=? AND shop_id=?', id, req.shop.id); req.flash('ok', 'Profesional eliminado.'); }
  res.redirect('/panel/equipo');
});

// ---------- Referidos: invita y gana meses gratis ----------
r.get('/referidos', own, (req, res) => {
  const code = Ref.codeOf(req.user.id), st = Ref.stats(req.user.id), url = `${res.locals.baseUrl}/r/${code}`, c = Ref.cfg();
  L(res, 'referrals', { title: 'Invita y gana', tab: 'referidos', st, url, on: c.on, hold: c.hold, wa: `https://wa.me/?text=${encodeURIComponent(`Te recomiendo ${res.locals.settings.site_name}: crea tu catálogo con pedidos y agenda por WhatsApp. Con mi enlace tienes ${c.guest} días extra de prueba: ${url}`)}` });
});

// ---------- Reseñas ----------
r.get('/resenas', own, (req, res) => {
  const Rv = require('../lib/reviews');
  L(res, 'reviews', { title: 'Reseñas', tab: 'resenas', rv: Rv.summary(req.shop.id), rows: all('SELECT r.*, o.code FROM reviews r LEFT JOIN orders o ON o.id=r.order_id WHERE r.shop_id=? ORDER BY r.id DESC LIMIT 200', req.shop.id) });
});
r.post('/resenas/:id', own, (req, res) => {
  run('UPDATE reviews SET visible=1-visible WHERE id=? AND shop_id=?', U.int(req.params.id), req.shop.id);
  require('../lib/reviews').bust(req.shop.id);
  res.redirect('/panel/resenas');
});

// ---------- Avisos de pedidos nuevos ----------
// Contador liviano para el panel abierto (una consulta indexada; el navegador pregunta cada 20 s solo si la pestaña está visible).
r.get('/api/nuevos', own, (req, res) => {
  // Cuenta hasta 99 (se muestra 99+) y toma el último por índice: tiempo constante aunque haya miles de pedidos.
  const id = req.shop.id;
  const o = { c: one("SELECT COUNT(*) c FROM (SELECT 1 FROM orders WHERE shop_id=? AND status='new' AND pay_status<>'pending' LIMIT 99)", id).c,
    last: req.shop.order_seq || 0 }; // número del último pedido: ya viene con el negocio, sin consulta extra
  res.set('Cache-Control', 'no-store').json({ n: o.c, last: o.last || 0 });
});
const push = require('../lib/push');
r.get('/api/push-key', own, (req, res) => res.json({ key: push.publicKey() }));
r.post('/api/push', own, (req, res) => {
  const ok = req.body && req.body.off ? (push.unsubscribe(req.shop.id, req.body.endpoint), true) : push.subscribe(req.shop.id, req.body && req.body.sub);
  res.status(ok ? 200 : 400).json({ ok, devices: push.count(req.shop.id) });
});

// ---------- Productos y categorías ----------
r.get('/productos', own, (req, res) => {
  const cats = all('SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id=c.id) n FROM categories c WHERE shop_id=? ORDER BY sort, id', req.shop.id);
  const q = U.clean(req.query.q, 60);
  const where = `p.shop_id=? ${q ? "AND p.name LIKE ? ESCAPE '\\'" : ''}`, args = q ? [req.shop.id, '%' + q.replace(/[\\%_]/g, '\\$&') + '%'] : [req.shop.id];
  const per = 40, page = Math.max(1, U.int(req.query.page, 1)), shown = one(`SELECT COUNT(*) c FROM products p WHERE ${where}`, ...args).c;
  const rows = all(`SELECT p.*, c.name AS cat FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE ${where} ORDER BY p.sort, p.id DESC LIMIT ? OFFSET ?`, ...args, per, (page - 1) * per);
  L(res, 'products', { title: 'Productos', rows, cats, q, page, pages: Math.max(1, Math.ceil(shown / per)), limit: S.productLimit(req.user), count: one('SELECT COUNT(*) c FROM products WHERE shop_id=?', req.shop.id).c, tab: 'productos' });
});
// Espacio del plan: se rechaza la subida si el negocio ya usa (o superaría) su cuota.
function checkQuota(req, incoming) {
  const quota = S.quotaBytes(req.user);
  if (storage.usedBytes(req.shop.id) + incoming > quota) throw U.fail(400, `Llegaste al límite de espacio de tu plan (${Math.round(quota / 1048576)} MB). Elimina imágenes que no uses o mejora tu plan.`);
}
const noun = (shop) => shop.kind === 'servicios' ? ['servicio', 'servicios'] : ['producto', 'productos'];

function productForm(req) {
  const b = req.body, shopId = req.shop.id;
  const cat = U.int(b.category_id, 0);
  const price = U.toCents(b.price), compare = U.toCents(b.compare);
  const stockRaw = String(b.stock ?? '').trim();
  const f = {
    name: U.clean(b.name, 80), description: U.clean(b.description, 500), price_cents: price, compare_cents: compare > price ? compare : 0,
    stock: stockRaw === '' ? null : Math.max(0, Math.min(999999, U.int(stockRaw, 0))),
    category_id: cat && one('SELECT 1 x FROM categories WHERE id=? AND shop_id=?', cat, shopId) ? cat : null,
    duration: (() => { const d = U.int(b.duration, 0); return d >= 5 && d <= 720 ? d : null; })(),
    active: b.active ? 1 : 0, featured: b.featured ? 1 : 0, options: Opt.format(Opt.parse(String(b.options || '').slice(0, 3000))),
  };
  if (!f.name) throw U.fail(400, 'Escribe el nombre.');
  return f;
}
const formRender = (req, res, p, error) => L(res, 'product-form', { title: p && p.id ? 'Editar' : 'Nuevo', p: p || { active: 1, price_cents: 0, stock: null }, gal: Opt.gallery(p || {}), cats: all('SELECT * FROM categories WHERE shop_id=? ORDER BY sort, id', req.shop.id), error, tab: 'productos', noun: noun(req.shop) });
r.get('/productos/nuevo', own, (req, res) => formRender(req, res, null));
r.get('/productos/:id/editar', own, (req, res, next) => {
  const p = one('SELECT * FROM products WHERE id=? AND shop_id=?', U.int(req.params.id), req.shop.id);
  p ? formRender(req, res, p) : next(U.fail(404, 'No encontrado.'));
});
const imgUp = U.uploadProduct.fields([{ name: 'image', maxCount: 1 }, { name: 'gallery', maxCount: 5 }]);
r.post('/productos/guardar', own, imgUp, U.csrfMultipart, async (req, res, next) => {
  try {
    const id = U.int(req.body.id, 0), old = id ? one('SELECT * FROM products WHERE id=? AND shop_id=?', id, req.shop.id) : null;
    if (id && !old) throw U.fail(404, 'No encontrado.');
    if (!old && one('SELECT COUNT(*) c FROM products WHERE shop_id=?', req.shop.id).c >= S.productLimit(req.user)) throw U.fail(400, `Llegaste al límite de ${S.productLimit(req.user)} ${noun(req.shop)[1]} de tu plan. Mejora tu plan para agregar más.`);
    let f;
    try { f = productForm(req); } catch (e) { U.dropTemp(req); return formRender(req, res.status(400), { ...(old || {}), ...req.body, id, price_cents: U.toCents(req.body.price), stock: req.body.stock === '' ? null : U.int(req.body.stock, 0), image: old && old.image }, e.message); }
    let image = old ? old.image : null;
    const up = req.files && req.files.image && req.files.image[0];
    if (up) { checkQuota(req, up.size); const n = await U.keepImage(up, 1000); if (n) { U.dropImage(image); image = n; } }
    else if (req.body.remove_image && image) { U.dropImage(image); image = null; }
    // Fotos adicionales (máx. 5): se quitan las marcadas y se agregan las nuevas.
    const drop = new Set([].concat(req.body.remove_gal || []).map(String));
    let gal = old ? Opt.gallery(old) : [];
    for (const g of gal) if (drop.has(g)) U.dropImage(g);
    gal = gal.filter((g) => !drop.has(g));
    for (const gf of (req.files && req.files.gallery) || []) {
      if (gal.length >= 5) break;
      checkQuota(req, gf.size);
      const n = await U.keepImage(gf, 1000); if (n) gal.push(n);
    }
    U.dropTemp(req);
    const images = JSON.stringify(gal);
    if (old) run('UPDATE products SET name=?, description=?, price_cents=?, compare_cents=?, stock=?, category_id=?, active=?, featured=?, image=?, options=?, images=?, duration=?, sample=0 WHERE id=?', f.name, f.description, f.price_cents, f.compare_cents, f.stock, f.category_id, f.active, f.featured, image, f.options, images, f.duration, old.id);
    else run('INSERT INTO products(shop_id,category_id,name,description,price_cents,compare_cents,image,stock,active,featured,options,images,duration,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', req.shop.id, f.category_id, f.name, f.description, f.price_cents, f.compare_cents, image, f.stock, f.active, f.featured, f.options, images, f.duration, now());
    req.flash('ok', old ? 'Cambios guardados.' : 'Agregado a tu catálogo.');
    res.redirect(!old && req.body.another ? '/panel/productos/nuevo' : '/panel/productos');
  } catch (e) { U.dropTemp(req); next(e); }
});
r.post('/productos/:id/accion', own, (req, res, next) => {
  try {
    const p = one('SELECT * FROM products WHERE id=? AND shop_id=?', U.int(req.params.id), req.shop.id);
    if (!p) throw U.fail(404, 'No encontrado.');
    const a = req.body.accion;
    if (a === 'toggle') run('UPDATE products SET active=1-active WHERE id=?', p.id);
    else if (a === 'soldout') run('UPDATE products SET stock=0 WHERE id=?', p.id);
    else if (a === 'delete') { run('DELETE FROM products WHERE id=?', p.id); U.dropImage(p.image); Opt.gallery(p).forEach(U.dropImage); req.flash('ok', 'Eliminado.'); }
    res.redirect('/panel/productos');
  } catch (e) { next(e); }
});
// ---------- Carga masiva (CSV de Excel o Google Sheets) ----------
const CSV = require('../lib/csv');
const COLS = ['nombre', 'precio', 'descripcion', 'categoria', 'precio_anterior', 'inventario', 'opciones', 'destacado', 'visible'];
const norm = (h) => String(h || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z_ ]/g, '').trim().replace(/\s+/g, '_');
r.get('/productos/plantilla.csv', own, (req, res) => {
  res.type('text/csv; charset=utf-8').attachment('plantilla-productos.csv').send(CSV.write([COLS,
    ['Croissant de mantequilla', '3500', 'Hojaldrado, recién horneado', 'Panes', '4500', '20', '', 'si', 'si'],
    ['Torta personalizada', '45000', 'Pídela con 1 día de anticipación', 'Tortas', '', '', 'Tamaño: 10 porciones, 20 porciones +35000 | Sabor: Chocolate, Vainilla', 'no', 'si']]));
});
r.get('/productos/exportar.csv', own, (req, res) => {
  const rows = all('SELECT p.*, c.name AS cat FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.shop_id=? ORDER BY p.sort, p.id', req.shop.id);
  const n = (c) => c ? (c % 100 ? (c / 100).toFixed(2) : String(c / 100)) : '';
  res.type('text/csv; charset=utf-8').attachment(`productos-${req.shop.slug}.csv`).send(CSV.write([COLS, ...rows.map((p) => [p.name, n(p.price_cents), p.description, p.cat || '', n(p.compare_cents), p.stock ?? '', String(p.options || '').replace(/\n/g, ' | '), p.featured ? 'si' : 'no', p.active ? 'si' : 'no'])]));
});
const csvUp = require('multer')({ storage: require('multer').memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 5 } }).single('archivo');
r.post('/productos/importar', own, csvUp, U.csrfMultipart, (req, res, next) => {
  try {
    const f = req.file;
    if (!f || !f.buffer.length) throw U.fail(400, 'Elige el archivo CSV.');
    if (/^(PK|\xD0\xCF)/.test(f.buffer.subarray(0, 2).toString('latin1'))) throw U.fail(400, 'Ese archivo es de Excel (.xlsx). En Excel ve a Archivo → Guardar como → "CSV UTF-8 (delimitado por comas)" y súbelo de nuevo.');
    const rows = CSV.parse(f.buffer.toString('utf8'), 2001);
    if (rows.length < 2) throw U.fail(400, 'El archivo no tiene productos. Usa la plantilla.');
    const head = rows[0].map(norm), at = (k) => head.indexOf(k);
    if (at('nombre') < 0 || at('precio') < 0) throw U.fail(400, 'El archivo debe tener las columnas "nombre" y "precio". Descarga la plantilla para ver el formato.');
    const limit = S.productLimit(req.user), have = one('SELECT COUNT(*) c FROM products WHERE shop_id=?', req.shop.id).c;
    const yes = (v, d) => { const t = norm(v); return t ? /^(si|s|yes|y|1|true|x)$/.test(t) : d; };
    const catId = new Map(all('SELECT id, name FROM categories WHERE shop_id=?', req.shop.id).map((c) => [c.name.toLowerCase(), c.id]));
    let added = 0, updated = 0, skipped = 0; const errors = [];
    tx(() => {
      for (let i = 1; i < rows.length; i++) {
        const g = (k) => (at(k) >= 0 ? String(rows[i][at(k)] ?? '') : '').trim();
        const name = U.clean(g('nombre'), 80), price = U.toCents(g('precio'));
        if (!name) { skipped++; continue; }
        if (!price && !/^0+([.,]0+)?$/.test(g('precio'))) { errors.push(`Fila ${i + 1}: "${name}" no tiene un precio válido.`); continue; }
        let cat = null; const cn = U.clean(g('categoria'), 40);
        if (cn) { cat = catId.get(cn.toLowerCase()); if (!cat && catId.size < 30) { cat = Number(run('INSERT INTO categories(shop_id,name,sort) VALUES (?,?,?)', req.shop.id, cn, catId.size).lastInsertRowid); catId.set(cn.toLowerCase(), cat); } }
        const cmp = U.toCents(g('precio_anterior')), st = g('inventario');
        const f2 = { description: U.clean(g('descripcion'), 500), compare: cmp > price ? cmp : 0, stock: st === '' ? null : Math.max(0, Math.min(999999, U.int(st, 0))),
          options: Opt.format(Opt.parse(g('opciones').replace(/\s*\|\s*/g, '\n').slice(0, 3000))), featured: yes(g('destacado'), false) ? 1 : 0, active: yes(g('visible'), true) ? 1 : 0 };
        const old = one('SELECT id FROM products WHERE shop_id=? AND name=? COLLATE NOCASE', req.shop.id, name);
        if (old) { run('UPDATE products SET price_cents=?, description=?, category_id=COALESCE(?, category_id), compare_cents=?, stock=?, options=?, featured=?, active=? WHERE id=?', price, f2.description, cat, f2.compare, f2.stock, f2.options, f2.featured, f2.active, old.id); updated++; continue; }
        if (have + added >= limit) { errors.push(`Fila ${i + 1}: llegaste al límite de ${limit} productos de tu plan.`); continue; }
        run('INSERT INTO products(shop_id,category_id,name,description,price_cents,compare_cents,stock,active,featured,options,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', req.shop.id, cat, name, f2.description, price, f2.compare, f2.stock, f2.active, f2.featured, f2.options, now());
        added++;
      }
    });
    const msg = [`Listo: ${added} agregado${added === 1 ? '' : 's'} y ${updated} actualizado${updated === 1 ? '' : 's'}.`, added ? 'Ahora agrégales foto desde “Editar”.' : '', errors.length ? `${errors.length} fila${errors.length === 1 ? '' : 's'} con problema: ${errors.slice(0, 3).join(' ')}${errors.length > 3 ? '…' : ''}` : ''].filter(Boolean).join(' ');
    req.flash(errors.length && !added && !updated ? 'error' : 'ok', msg);
    res.redirect('/panel/productos');
  } catch (e) { next(e); }
});
r.post('/categorias', own, (req, res, next) => {
  try {
    const a = req.body.accion, name = U.clean(req.body.name, 40);
    if (a === 'add') {
      if (!name) throw U.fail(400, 'Escribe el nombre de la categoría.');
      if (one('SELECT COUNT(*) c FROM categories WHERE shop_id=?', req.shop.id).c >= 30) throw U.fail(400, 'Máximo 30 categorías.');
      run('INSERT INTO categories(shop_id,name,sort) VALUES (?,?,COALESCE((SELECT MAX(sort)+1 FROM categories WHERE shop_id=?),0))', req.shop.id, name, req.shop.id);
    } else if (a === 'delete') run('DELETE FROM categories WHERE id=? AND shop_id=?', U.int(req.body.id), req.shop.id);
    else if (a === 'rename' && name) run('UPDATE categories SET name=? WHERE id=? AND shop_id=?', name, U.int(req.body.id), req.shop.id);
    res.redirect('/panel/productos#categorias');
  } catch (e) { next(e); }
});

// ---------- Cupones ----------
r.get('/cupones', own, (req, res) => L(res, 'coupons', { title: 'Cupones', rows: all('SELECT * FROM coupons WHERE shop_id=? ORDER BY id DESC', req.shop.id), tab: 'cupones' }));
r.post('/cupones', own, (req, res, next) => {
  try {
    if (!res.locals.can('coupons')) throw U.fail(403, 'Los cupones están disponibles desde el plan Básico.');
    const a = req.body.accion;
    if (a === 'add') {
      const code = U.clean(req.body.code, 20).toUpperCase().replace(/[^A-Z0-9_-]/g, ''), kind = req.body.kind === 'fixed' ? 'fixed' : 'pct';
      const value = kind === 'pct' ? Math.max(1, Math.min(100, U.int(req.body.value, 0))) : U.toCents(req.body.value);
      if (code.length < 3) throw U.fail(400, 'El código debe tener al menos 3 letras o números.');
      if (!value) throw U.fail(400, 'Escribe el valor del descuento.');
      if (one('SELECT 1 x FROM coupons WHERE shop_id=? AND code=?', req.shop.id, code)) throw U.fail(400, 'Ya tienes un cupón con ese código.');
      run('INSERT INTO coupons(shop_id,code,kind,value,min_cents,max_uses) VALUES (?,?,?,?,?,?)', req.shop.id, code, kind, value, U.toCents(req.body.min), Math.max(0, U.int(req.body.max_uses, 0)));
      req.flash('ok', `Cupón ${code} creado.`);
    } else if (a === 'toggle') run('UPDATE coupons SET active=1-active WHERE id=? AND shop_id=?', U.int(req.body.id), req.shop.id);
    else if (a === 'delete') run('DELETE FROM coupons WHERE id=? AND shop_id=?', U.int(req.body.id), req.shop.id);
    res.redirect('/panel/cupones');
  } catch (e) { next(e); }
});

// ---------- Mi negocio ----------
r.get('/negocio', own, (req, res) => {
  const svc = Number((one('SELECT COUNT(*) n FROM products WHERE shop_id=? AND active=1 AND duration>0', req.shop.id) || {}).n) || 0;
  L(res, 'business', { title: 'Mi negocio', hours: S.parseHours(req.shop.hours), tab: 'negocio', svc, depProviders: require('../lib/deposits').providers({ ...req.shop, plan: req.user.plan, plan_until: req.user.plan_until, trial_until: req.user.trial_until, owner_role: req.user.role }) });
});
r.post('/negocio', own, U.uploadBiz.fields([{ name: 'logo', maxCount: 1 }, { name: 'cover', maxCount: 1 }, { name: 'seo_image', maxCount: 1 }]), U.csrfMultipart, async (req, res, next) => {
  try {
    const b = req.body, s = req.shop;
    const co = Countries.get(b.country) || Countries.get(s.country), name = keep(b.name, s.name, LIM.NAME), wa = U.intlPhone(b.whatsapp, co && co.dial);
    if (name.length < 2) throw U.fail(400, 'Escribe el nombre de tu negocio.');
    if (!wa) throw U.fail(400, 'Escribe tu número de WhatsApp (con el código del país si no es el de tu país).');
    const slugWanted = U.clean(b.slug, 40);
    const slug = slugWanted && S.slugify(slugWanted) !== s.slug ? S.uniqueSlug(slugWanted, s.id) : s.slug;
    let logo = s.logo, cover = s.cover;
    const lf = req.files && req.files.logo && req.files.logo[0], cf = req.files && req.files.cover && req.files.cover[0];
    if (lf) { checkQuota(req, lf.size); const n = await U.keepImage(lf, 400); if (n) { U.dropImage(logo); logo = n; } } else if (b.remove_logo && logo) { U.dropImage(logo); logo = null; }
    if (cf) { checkQuota(req, cf.size); const n = await U.keepImage(cf, 1600); if (n) { U.dropImage(cover); cover = n; } } else if (b.remove_cover && cover) { U.dropImage(cover); cover = null; }
    // Imagen al compartir (1200×630, JPG)
    let seoImg = s.seo_image || null;
    const sf = req.files && req.files.seo_image && req.files.seo_image[0];
    if (sf) { checkQuota(req, sf.size); const n = await U.keepShareImage(sf); if (n) { U.dropImage(seoImg); seoImg = n; } }
    else if (b.remove_seo_image && seoImg) { U.dropImage(seoImg); seoImg = null; }
    run('UPDATE shops SET seo_title=?, seo_desc=?, seo_keywords=?, seo_image=? WHERE id=?', U.clean(b.seo_title, 70), U.clean(b.seo_desc, 160), U.clean(b.seo_keywords, 300).split(',').map((k) => k.trim()).filter(Boolean).slice(0, 20).join(', '), seoImg, s.id);
    U.dropTemp(req);
    // Dominio propio (plan Pro): solo el nombre, sin http ni rutas; único entre negocios.
    let domain = s.domain || null;
    if (res.locals.can('domain') && b.domain !== undefined) {
      const d = String(b.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
      if (d && !/^(?=.{4,80}$)([a-z0-9](-?[a-z0-9])*\.)+[a-z]{2,}$/.test(d)) throw U.fail(400, 'El dominio no es válido. Escríbelo así: www.tunegocio.com');
      if (d && one('SELECT 1 x FROM shops WHERE domain=? AND id<>?', d, s.id)) throw U.fail(400, 'Ese dominio ya lo usa otro negocio.');
      domain = d || null;
    }
    const pixel = String(b.fb_pixel || '').replace(/\D/g, '').slice(0, 20), ga = String(b.ga_id || '').trim().toUpperCase();
    if (pixel && pixel.length < 8) throw U.fail(400, 'El ID del píxel de Meta son solo números (ej.: 123456789012345).');
    if (ga && !/^G-[A-Z0-9]{4,15}$/.test(ga)) throw U.fail(400, 'El ID de Google Analytics empieza por G- (ej.: G-ABC123XYZ).');
    if (b.dep_mode !== undefined) { // seña de las citas (si el formulario no la envía, se conserva la actual)
      const dm = ['percent', 'fixed'].includes(b.dep_mode) ? b.dep_mode : 'off';
      const dv = dm === 'percent' ? Math.max(0, Math.min(100, U.int(b.dep_value, 0))) : dm === 'fixed' ? U.toCents(b.dep_value) : 0;
      if (dm !== 'off' && dv <= 0) throw U.fail(400, dm === 'percent' ? 'Escribe el porcentaje de la seña (de 1 a 100).' : 'Escribe el monto de la seña.');
      run('UPDATE shops SET dep_mode=?, dep_value=?, dep_policy=? WHERE id=?', dm, dv, U.clean(b.dep_policy, 300), s.id);
    }
    const apptDur = b.appt_duration === undefined ? (s.appt_duration || 30) : ([15, 20, 30, 45, 60, 90, 120].includes(U.int(b.appt_duration)) ? U.int(b.appt_duration) : 30); // si el formulario no lo envía, se conserva
    run('UPDATE shops SET appt_duration=? WHERE id=?', apptDur, s.id);
    if (b.cust_cutoff !== undefined) run('UPDATE shops SET cust_cutoff=? WHERE id=?', [-1, 2, 4, 12, 24, 48].includes(U.int(b.cust_cutoff, 12)) ? U.int(b.cust_cutoff, 12) : 12, s.id);
    run('UPDATE shops SET agenda_on=?, agenda_step=?, agenda_days=?, agenda_cap=? WHERE id=?', b.agenda_on ? 1 : 0,[15, 20, 30, 45, 60].includes(U.int(b.agenda_step)) ? U.int(b.agenda_step) : 30, [7, 14, 30, 60].includes(U.int(b.agenda_days)) ? U.int(b.agenda_days) : 14, Math.max(1, Math.min(20, U.int(b.agenda_cap, 1))), s.id);
    // Tema y colores: los temas con candado y el color del precio requieren la función "themes" del plan; sin ella se conserva lo que había.
    const canT = res.locals.can('themes');
    const theme = b.theme !== undefined && Themes.has(b.theme) && (Themes.THEMES[b.theme].free || canT) ? b.theme : s.theme;
    const priceC = b.price_auto ? '' : (canT && Themes.HEX.test(b.price_color || '') ? b.price_color.toLowerCase() : s.price_color);
    const coverMode = Themes.COVER[b.cover_mode] ? b.cover_mode : s.cover_mode;
    const heroTone = Themes.HERO[b.hero_tone] ? b.hero_tone : (s.hero_tone || 'dark');
    run('UPDATE shops SET theme=?, price_color=?, cover_mode=?, hero_tone=? WHERE id=?', theme, b.price_color === undefined && !b.price_auto ? s.price_color : priceC, coverMode, heroTone, s.id);
    run('UPDATE shops SET zones=?, layout=?, fb_pixel=?, ga_id=?, domain=? WHERE id=?', Opt.formatZones(Opt.zones(String(b.zones || '').slice(0, 3000))), ['grid', 'market'].includes(b.layout) ? b.layout : 'list', pixel, ga, domain, s.id);
    const address = U.clean(b.address, 150), city = U.clean(b.city, 60), country = co ? co.code : '';
    run(`UPDATE shops SET name=?, slug=?, tagline=?, description=?, kind=?, whatsapp=?, messenger=?, instagram=?, address=?, city=?, currency=?, tz=?, country=?, lang=?, color=?, logo=?, cover=?, hours=?,
      pickup_on=?, delivery_on=?, delivery_fee_cents=?, min_order_cents=?, payment_info=?, accepting=?, sector=? WHERE id=?`,
    name, slug, keep(b.tagline, s.tagline, LIM.TAGLINE), keep(b.description, s.description, LIM.DESCRIPTION), S.KINDS[b.kind] ? b.kind : s.kind, wa, U.handle(b.messenger), U.handle(b.instagram), address, city,
    S.CURRENCIES[b.currency] ? b.currency : s.currency, S.validTz(b.tz) ? b.tz : s.tz, country, I18n.LANGS[b.lang] ? b.lang : s.lang, /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : s.color, logo, cover, S.hoursFromForm(b),
    b.pickup_on ? 1 : 0, b.delivery_on ? 1 : 0, U.toCents(b.delivery_fee), U.toCents(b.min_order), U.clean(b.payment_info, 400).replace(/\r\n?/g, '\n'), b.accepting ? 1 : 0, b.sector !== undefined ? (Tpl.has(b.sector) ? b.sector : '') : s.sector, s.id);
    // Ubicación en el mapa del directorio: el propio negocio la marca arrastrando el pin (más preciso que adivinar
    // la dirección). Si el mapa no se tocó, el formulario no manda lat/lng y se conserva la que ya había.
    if (b.lat && b.lng) {
      const lat = Number(b.lat), lng = Number(b.lng);
      if (Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180) run('UPDATE shops SET lat=?, lng=? WHERE id=?', lat, lng, s.id);
    }
    req.flash('ok', 'Cambios guardados.');
    res.redirect('/panel/negocio');
  } catch (e) { U.dropTemp(req); next(e); }
});

// ---------- Compartir ----------
r.get('/compartir', own, (req, res) => { if (!req.shop.shared_at) run('UPDATE shops SET shared_at=? WHERE id=?', now(), req.shop.id); L(res, 'share', { title: 'Compartir', url: `${res.locals.baseUrl}/t/${req.shop.slug}`, prods: all('SELECT id, name, description, price_cents, image FROM products WHERE shop_id=? AND active=1 ORDER BY featured DESC, sort, id LIMIT 200', req.shop.id), tab: 'compartir' }); });

// ---------- Clientes (Pro) ----------
function customers(shopId) {
  return all(`SELECT customer_name name, customer_phone phone, COUNT(*) orders, SUM(CASE WHEN status='done' THEN total_cents ELSE 0 END) spent, MAX(created_at) last
    FROM orders WHERE shop_id=? AND status<>'cancelled' GROUP BY CASE WHEN customer_phone<>'' THEN customer_phone ELSE lower(customer_name) END ORDER BY last DESC LIMIT 500`, shopId);
}
r.get('/clientes', own, (req, res) => L(res, 'clients', { title: 'Clientes', rows: res.locals.can('clients') ? customers(req.shop.id) : [], tab: 'clientes' }));
r.get('/clientes.csv', own, (req, res, next) => {
  if (!res.locals.can('clients')) return next(U.fail(403, 'Disponible en el plan Pro.'));
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  res.type('text/csv').set('Content-Disposition', 'attachment; filename="clientes.csv"')
    .send('﻿' + ['Nombre,Teléfono,Pedidos,Total comprado,Último pedido', ...customers(req.shop.id).map((c) => [q(c.name), q(c.phone), c.orders, c.spent / 100, q(new Date(c.last).toISOString().slice(0, 10))].join(','))].join('\n'));
});

// ---------- Cobro en línea (Mercado Pago, cuenta del propio negocio) ----------
const mpOnly = (req, res, next) => settings().mp_enabled === '1' ? next() : next(U.fail(404, 'Esta función no está disponible.'));
r.get('/pagos', own, (req, res) => {
  const D = require('../lib/deposits'), id = req.shop.id;
  L(res, 'payments', { title: 'Cobro en línea', tab: 'pagos', mpEnabled: settings().mp_enabled === '1', connected: !!secrets.get(id, 'mp_token'), masked: secrets.mask(id, 'mp_token'), hook: `${res.locals.baseUrl}/webhooks/mp/${req.shop.slug}`, https: /^https:/.test(res.locals.baseUrl),
    ppConnected: !!secrets.get(id, 'pp_secret'), ppMasked: secrets.mask(id, 'pp_id'), ppMode: secrets.get(id, 'pp_mode') === 'live' ? 'live' : 'sandbox', ppCurrencyOk: D.PP_CURRENCIES.has(req.shop.currency),
    mpMarketplaceOn: require('../lib/mpconnect').on(), mpOauthConnected: !!secrets.get(id, 'mp_oauth_token'), mpFeePct: settings().mp_fee_pct });
});
// Conectar con Mercado Pago (OAuth): el negocio autoriza, y Cloubly cobra una comisión por venta (marketplace_fee).
r.get('/pagos/mp-conectar', own, (req, res, next) => {
  const mpc = require('../lib/mpconnect');
  if (!mpc.on()) return next(U.fail(404, 'Esta función no está disponible.'));
  const url = mpc.start(req, res.locals.baseUrl);
  if (!url) return res.redirect('/panel/pagos');
  req.session.save(() => res.redirect(url));
});
r.get('/pagos/mp-callback', own, async (req, res, next) => {
  try {
    const t = await require('../lib/mpconnect').finish(req, res.locals.baseUrl);
    const id = req.shop.id;
    secrets.set(id, 'mp_oauth_token', t.access_token); secrets.set(id, 'mp_oauth_refresh', t.refresh_token); secrets.set(id, 'mp_oauth_exp', String(t.expires_at));
    run('UPDATE shops SET pay_mp=1 WHERE id=?', id);
    req.flash('ok', 'Cuenta de Mercado Pago conectada. Cloubly retiene su comisión de cada venta y el resto va directo a tu cuenta.');
  } catch (e) { req.flash('error', e.expose ? e.message : 'No se pudo conectar con Mercado Pago.'); }
  res.redirect('/panel/pagos');
});
r.post('/pagos', own, async (req, res, next) => {
  try {
    if (!res.locals.can('payments')) throw U.fail(403, 'El cobro en línea está disponible desde el plan Básico.');
    const a = req.body.accion, id = req.shop.id;
    if (a.startsWith('pp_')) {
      if (a === 'pp_connect') {
        const cid = U.clean(req.body.pp_id, 200), sec = U.clean(req.body.pp_secret, 300), mode = req.body.pp_mode === 'live' ? 'live' : 'sandbox';
        if (cid.length < 4 || sec.length < 4) throw U.fail(400, 'Escribe el Client ID y el Secret de tu app de PayPal.');
        try { await require('../lib/pp').token(cid, sec, mode); } catch { throw U.fail(400, 'PayPal no aceptó esas claves. Revisa que sean de la misma app y del modo correcto (pruebas o real).'); }
        secrets.set(id, 'pp_id', cid); secrets.set(id, 'pp_secret', sec); secrets.set(id, 'pp_mode', mode);
        run('UPDATE shops SET pay_pp=1 WHERE id=?', id);
        req.flash('ok', 'PayPal conectado. Ya puedes cobrar la seña de tus citas con PayPal.');
      } else if (a === 'pp_disconnect') {
        secrets.set(id, 'pp_id', ''); secrets.set(id, 'pp_secret', ''); secrets.set(id, 'pp_mode', '');
        run('UPDATE shops SET pay_pp=0 WHERE id=?', id);
        req.flash('ok', 'PayPal desconectado.');
      } else if (a === 'pp_toggle' && secrets.get(id, 'pp_secret')) {
        run('UPDATE shops SET pay_pp=1-pay_pp WHERE id=?', id);
        req.flash('ok', req.shop.pay_pp ? 'PayPal pausado.' : 'PayPal activado.');
      }
      return res.redirect('/panel/pagos');
    }
    if (settings().mp_enabled !== '1') throw U.fail(404, 'Esta función no está disponible.');
    if (a === 'connect') {
      const token = U.clean(req.body.token, 300);
      if (!/^[A-Za-z_]{3,10}-[\w-]{20,}$/.test(token)) throw U.fail(400, 'Esa clave no tiene el formato de un Access Token de Mercado Pago.');
      let who;
      try { who = await mp.whoami(token); } catch { throw U.fail(400, 'Mercado Pago no aceptó esa clave. Copia el Access Token completo desde tus credenciales.'); }
      secrets.set(id, 'mp_token', token);
      run('UPDATE shops SET pay_mp=1 WHERE id=?', id);
      req.flash('ok', `Cuenta conectada${who && who.nickname ? ': ' + who.nickname : ''}. Ya puedes cobrar en línea.`);
    } else if (a === 'disconnect') {
      secrets.set(id, 'mp_token', '');
      run('UPDATE shops SET pay_mp=0 WHERE id=?', id);
      req.flash('ok', 'Cuenta desconectada. Los clientes volverán a pedir por WhatsApp.');
    } else if (a === 'mp_oauth_disconnect') {
      secrets.set(id, 'mp_oauth_token', ''); secrets.set(id, 'mp_oauth_refresh', ''); secrets.set(id, 'mp_oauth_exp', '');
      run('UPDATE shops SET pay_mp=0 WHERE id=?', id);
      req.flash('ok', 'Cuenta desconectada. Los clientes volverán a pedir por WhatsApp.');
    } else if (a === 'toggle' && (secrets.get(id, 'mp_token') || secrets.get(id, 'mp_oauth_token'))) {
      run('UPDATE shops SET pay_mp=1-pay_mp WHERE id=?', id);
      req.flash('ok', req.shop.pay_mp ? 'Cobro en línea pausado.' : 'Cobro en línea activado.');
    }
    res.redirect('/panel/pagos');
  } catch (e) { next(e); }
});

// ---------- Plan y cuenta ----------
r.get('/plan', own, (req, res) => L(res, 'plan', { title: 'Mi plan', tab: 'plan', pv: platpay.providers(), months: platpay.MONTHS,
  contact: settings().contact_whatsapp ? `https://wa.me/${settings().contact_whatsapp}?text=${encodeURIComponent(`Hola, quiero mejorar mi plan de ${settings().site_name} (${req.shop.name}).`)}` : '',
  count: one('SELECT COUNT(*) c FROM products WHERE shop_id=?', req.shop.id).c, limit: S.productLimit(req.user), used: storage.usedBytes(req.shop.id), quota: S.quotaBytes(req.user) }));
r.post('/plan/pagar', own, async (req, res, next) => {
  try {
    const url = await platpay.startCheckout(req.user, String(req.body.plan), U.int(req.body.months, 1), req.body.provider === 'paypal' ? 'paypal' : 'mp', res.locals.baseUrl);
    // Un redirect HTTP normal (303) aquí lo bloquean los navegadores: el CSP "form-action 'self'" también rige
    // la navegación que resulta de un envío de formulario, incluidos sus redirects, y Mercado Pago/PayPal son
    // otro origen. Una página propia con meta-refresh es una navegación aparte, no un "redirect de formulario",
    // así que el CSP no la alcanza.
    const safeUrl = /^https:\/\//.test(url) ? url.replace(/"/g, '%22') : '';
    if (!safeUrl) throw new Error('El proveedor de pago no devolvió un enlace https válido');
    res.type('html').send(`<!doctype html><html lang="es"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${safeUrl}"><title>Redirigiendo…</title><body style="font:16px system-ui;padding:40px;text-align:center">Te estamos llevando a la pasarela de pago…<br><a href="${safeUrl}">Si no pasa nada, hacé clic acá</a></body></html>`);
  } catch (e) { if (!e.expose) { console.error('[Vitrina] Cobro de plan:', e.message); e = U.fail(502, 'No pudimos iniciar el pago. Intenta de nuevo en unos minutos.'); } next(e); }
});
// Regreso desde Mercado Pago / PayPal: el pago se verifica contra su API antes de activar el plan.
r.get('/plan/gracias', own, async (req, res, next) => {
  try {
    const pid = String(req.query.payment_id || req.query.collection_id || '');
    let o = null;
    if (/^\d{3,20}$/.test(pid)) o = await platpay.verifyMp(pid).catch((e) => { console.error('[Vitrina] Verificación de plan:', e.message); return null; });
    req.flash(o && o.status === 'paid' ? 'ok' : 'error', o && o.status === 'paid' ? '¡Pago recibido! Tu plan ya está activo.' : 'Tu pago aún no está confirmado. Si ya pagaste, se activará en unos minutos.');
    res.redirect('/panel/plan');
  } catch (e) { next(e); }
});
r.get('/plan/paypal', own, async (req, res, next) => {
  try {
    const o = req.query.token ? await platpay.capturePp(String(req.query.token)).catch((e) => { console.error('[Vitrina] PayPal:', e.message); return null; }) : null;
    req.flash(o && o.status === 'paid' ? 'ok' : 'error', o && o.status === 'paid' ? '¡Pago recibido! Tu plan ya está activo.' : 'No se pudo confirmar el pago con PayPal.');
    res.redirect('/panel/plan');
  } catch (e) { next(e); }
});
r.get('/cuenta', U.requireAuth, (req, res) => res.render('panel/account', { layout: 'panel', noindex: true, title: 'Mi cuenta', tab: 'cuenta' }));
r.post('/cuenta/clave', U.requireAuth, async (req, res, next) => {
  try {
    const np = String(req.body.new || '');
    if (!(await bcrypt.compare(String(req.body.current || '').slice(0, 72), req.user.password_hash))) throw U.fail(400, 'La contraseña actual no es correcta.');
    if (np.length < 8 || Buffer.byteLength(np) > 72) throw U.fail(400, 'La nueva contraseña debe tener entre 8 y 72 caracteres.');
    run('UPDATE users SET password_hash=? WHERE id=?', await bcrypt.hash(np, 11), req.user.id);
    req.flash('ok', 'Contraseña actualizada.');
    res.redirect('/panel/cuenta');
  } catch (e) { next(e); }
});
r.post('/cuenta/eliminar', U.requireAuth, async (req, res, next) => {
  try {
    if (U.isStaff(req.user)) throw U.fail(400, 'Las cuentas del equipo no se eliminan aquí.');
    if (!(await bcrypt.compare(String(req.body.password || '').slice(0, 72), req.user.password_hash))) throw U.fail(400, 'La contraseña no es correcta.');
    for (const p of all('SELECT image, images FROM products WHERE shop_id=(SELECT id FROM shops WHERE user_id=?)', req.user.id)) { U.dropImage(p.image); Opt.gallery(p).forEach(U.dropImage); }
    if (req.shop) { U.dropImage(req.shop.logo); U.dropImage(req.shop.cover); U.dropImage(req.shop.seo_image); }
    run('DELETE FROM users WHERE id=?', req.user.id); // borra en cascada negocio, productos, pedidos y cupones
    req.session.destroy(() => res.redirect('/'));
  } catch (e) { next(e); }
});

module.exports = r;
