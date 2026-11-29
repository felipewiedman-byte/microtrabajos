// Motor de horarios con equipo: profesionales, servicios que hace cada uno, horarios propios, bloqueos y reservas.
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-st-'));
const { run, one, now } = require('../lib/db');
const A = require('../lib/agenda');
let pass = 0; const ok = (n, c, x) => { if (!c) { console.error('✗ ' + n, x ?? ''); process.exit(1); } pass++; };
const throws = (f) => { try { f(); } catch (e) { return e.status || 500; } return 0; };

const u = Number(run("INSERT INTO users(name,email,password_hash,role,plan,created_at) VALUES ('o','o@t.co','x','owner','pro',?)", now()).lastInsertRowid);
const H = {}; for (const d of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) H[d] = ['08:00', '18:00'];
const sid = Number(run("INSERT INTO shops(user_id,slug,name,whatsapp,hours,agenda_on,agenda_step,agenda_cap,agenda_days,tz,created_at) VALUES (?,?,?,?,?,1,30,1,30,'America/Bogota',?)", u, 'taller', 'Taller', '573001112222', JSON.stringify(H), now()).lastInsertRowid);
const prod = (name, dur) => Number(run('INSERT INTO products(shop_id,name,price_cents,duration,created_at) VALUES (?,?,?,?,?)', sid, name, 1000, dur, now()).lastInsertRowid);
const pCorte = prod('Corte', 30), pBarba = prod('Barba', 30), pLargo = prod('Tratamiento', 60);
const shop = () => ({ ...one('SELECT * FROM shops WHERE id=?', sid), staff_ok: true });
const staff = (name, hours = {}, active = 1) => Number(run('INSERT INTO staff(shop_id,name,hours,active,sort,created_at) VALUES (?,?,?,?,?,?)', sid, name, JSON.stringify(hours), active, 0, now()).lastInsertRowid);

// Un día laborable y un sábado dentro de la ventana de reservas
const tzDay = (n) => A.addDays(A.localNow(shop()).day, n), dow = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
let wk = '', sat = ''; for (let i = 2; i < 14 && (!wk || !sat); i++) { const d = tzDay(i); if (dow(d) === 3 && !wk) wk = d; if (dow(d) === 6 && !sat) sat = d; }
if (!wk) wk = tzDay(2); if (!sat) sat = tzDay(5);

// ---- Sin equipo: comportamiento anterior ----
ok('sin equipo staffFor es vacío', A.staffFor(shop(), pCorte).length === 0);
ok('sin equipo: horarios por citas a la vez', A.slots(shop(), 30, wk).length === 20);
const ana = staff('Ana'), luis = staff('Luis'), marta = staff('Marta', { mon: ['10:00', '14:00'], tue: ['10:00', '14:00'], wed: ['10:00', '14:00'], thu: ['10:00', '14:00'], fri: ['10:00', '14:00'] });
run('INSERT INTO staff_services(staff_id,product_id) VALUES (?,?)', luis, pBarba); // Luis solo hace Barba
ok('equipo: sin el plan no se usa', A.staffFor({ ...shop(), staff_ok: false }, pCorte).length === 0);
ok('equipo: Corte lo hacen Ana y Marta (Luis solo hace Barba)', A.staffFor(shop(), pCorte).map((x) => x.name).join() === 'Ana,Marta');
ok('equipo: Barba la hacen todos', A.staffFor(shop(), pBarba).length === 3);
ok('equipo: un profesional pausado no cuenta', (() => { run('UPDATE staff SET active=0 WHERE id=?', marta); const n = A.staffFor(shop(), pCorte).length; run('UPDATE staff SET active=1 WHERE id=?', marta); return n === 1; })());

const team = (p) => A.staffFor(shop(), p), S = (day, dur, p, st = 0) => A.slots(shop(), dur, day, 0, { team: team(p), staff: st });
const has = (list, m) => list.some((x) => x.m === m);
// ---- Horarios propios ----
ok('Marta: sábado no trabaja', S(sat, 30, pCorte, marta).length === 0);
const sm = S(wk, 30, pCorte, marta);
ok('Marta: entre 10:00 y 14:00 (primer 10:00, último 13:30)', sm[0].m === 600 && sm[sm.length - 1].m === 810 && sm.length === 8, sm.map((x) => x.m).join());
ok('Ana: horario del negocio (08:00 a 17:30)', (() => { const l = S(wk, 30, pCorte, ana); return l[0].m === 480 && l[l.length - 1].m === 1050; })());
ok('cualquiera: a las 9:00 solo Ana (Marta aún no entra)', has(S(wk, 30, pCorte, 0), 540));
// ---- Ocupación por profesional ----
const ins = (st, name, m, dur = 30, status = 'confirmed', day = wk) => Number(run("INSERT INTO appointments(shop_id,service,day,start_min,end_min,customer_name,code,status,staff_id,staff_name,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", sid, 'Corte', day, m, m + dur, name, 'X' + Math.random(), status, st, st ? 'x' : '', now()).lastInsertRowid);
const a1 = ins(ana, 'c1', 540);
ok('Ana ocupada a las 9:00: no aparece para Ana ni para "cualquiera"', !has(S(wk, 30, pCorte, ana), 540) && !has(S(wk, 30, pCorte, 0), 540));
ok('pero a esa hora Luis (Barba) sí está libre', has(S(wk, 30, pBarba, luis), 540) && has(S(wk, 30, pBarba, 0), 540));
const a2 = ins(ana, 'c2', 660); // 11:00 Ana
ok('11:00: Ana ocupada pero Marta libre -> "cualquiera" sigue libre, Ana no', has(S(wk, 30, pCorte, 0), 660) && !has(S(wk, 30, pCorte, ana), 660) && has(S(wk, 30, pCorte, marta), 660));
ins(marta, 'c3', 660);
ok('11:00 con las dos ocupadas: ya no hay horario para "cualquiera"', !has(S(wk, 30, pCorte, 0), 660));
ok('un servicio largo (60 min) choca con una cita que empieza dentro de su duración', !has(S(wk, 60, pLargo, ana), 630) && has(S(wk, 30, pCorte, ana), 630));
ok('cancelada o vencida libera', (() => { run("UPDATE appointments SET status='cancelled' WHERE id=?", a2); const r = has(S(wk, 30, pCorte, ana), 660); run("UPDATE appointments SET status='confirmed' WHERE id=?", a2); return r; })());
ok('al reprogramar, la propia cita no cuenta (ignoreId)', A.slots(shop(), 30, wk, a1, { team: team(pCorte), staff: ana }).some((x) => x.m === 540));
// ---- Citas anteriores sin profesional ----
ins(null, 'sin pro', 720); // 12:00
ok('cita sin profesional ocupa un lugar de "cualquiera" (Ana y Marta libres: queda 1)', has(S(wk, 30, pCorte, 0), 720));
ins(null, 'sin pro 2', 720);
ok('con dos citas sin profesional a las 12:00 "cualquiera" se agota, pero Ana sigue libre', !has(S(wk, 30, pCorte, 0), 720) && has(S(wk, 30, pCorte, ana), 720));
// ---- Bloqueos ----
const blk = (sidv, s0, e0, day = wk) => run('INSERT INTO agenda_blocks(shop_id,day_from,day_to,start_min,end_min,reason,created_at,staff_id) VALUES (?,?,?,?,?,?,?,?)', sid, day, day, s0, e0, '', now(), sidv);
blk(ana, null, null, tzDay(9));
const d9 = tzDay(9);
ok('bloqueo de un profesional: ese día no tiene horarios, los demás sí', S(d9, 30, pBarba, ana).length === 0 && S(d9, 30, pBarba, luis).length > 0 && S(d9, 30, pBarba, 0).length > 0);
const d10 = tzDay(10); blk(null, null, null, d10);
ok('bloqueo de todo el negocio: nadie', S(d10, 30, pBarba, 0).length === 0 && A.slots(shop(), 30, d10).length === 0);
blk(null, 780, 840, wk); // 13:00-14:00 todo el negocio
ok('franja bloqueada del negocio quita las horas a todos', !has(S(wk, 30, pCorte, ana), 780) && !has(S(wk, 30, pCorte, 0), 810 - 30) && has(S(wk, 30, pCorte, ana), 840));
blk(luis, 540, 600, wk);
ok('franja bloqueada de un profesional solo le afecta a él', !has(S(wk, 30, pBarba, luis), 540) && has(S(wk, 30, pBarba, ana), 570));
// ---- Reservar ----
const base = { name: 'Cliente Uno', phone: '3001234567', day: wk };
const bk = (extra) => A.book(shop(), { ...base, ...extra });
const mFree = 960; // 16:00
let r1 = bk({ product: pCorte, start: mFree, staff: String(ana) });
ok('reservar con un profesional elegido: queda asignado con su nombre', r1.staff_id === ana && r1.staff_name === 'Ana', JSON.stringify(r1));
ok('reservar el mismo horario con el mismo profesional da 409', throws(() => bk({ product: pCorte, start: mFree, staff: String(ana) })) === 409);
ok('un profesional que no hace ese servicio da 400', throws(() => bk({ product: pCorte, start: 1000, staff: String(luis) })) === 400);
ok('un id de otro negocio o inventado da 400', throws(() => bk({ product: pCorte, start: 1000, staff: '99999' })) === 400);
ok('"cualquiera" a las 16:00: solo Ana trabaja y ya está ocupada → 409', throws(() => bk({ product: pCorte, start: mFree, staff: 'any' })) === 409);
// "cualquiera" reparte: a las 10:30 están libres Ana y Marta; se asigna a la menos ocupada del día (Marta: 1 cita vs Ana: 3)
const r3 = bk({ product: pCorte, start: 630, staff: 'any' });
ok('"cualquiera" asigna a la menos ocupada del día', r3.staff_name === 'Marta', r3.staff_name);
const r4 = bk({ product: pCorte, start: 630 });
ok('sin elegir profesional ("cualquiera" por defecto) asigna al que sigue libre', r4.staff_name === 'Ana', r4.staff_name);
ok('con todos ocupados a las 10:30 ya no se puede reservar', throws(() => bk({ product: pCorte, start: 630 })) === 409 && !has(S(wk, 30, pCorte, 0), 630));
// Un solo profesional para el servicio: se asigna solo, aunque no se elija
const lone = prod('Solo Luis', 30); run('INSERT INTO staff_services(staff_id,product_id) VALUES (?,?)', luis, lone);
const r5 = bk({ product: lone, start: 990 });
ok('un solo profesional hace el servicio: se asigna automáticamente', r5.staff_name === 'Luis' && r5.staff_id === luis, JSON.stringify(r5));
ok('la reserva con "cita genérica" (sin servicio) usa a todo el equipo', (() => { const g = A.book(shop(), { ...base, start: 1020 }); return !!g.staff_name; })());
// Servicio que nadie hace (vínculos que no incluyen a nadie activo) → cae al modo sin equipo
const orphan = prod('Sin nadie', 30); run('UPDATE staff SET active=0 WHERE id IN (?,?,?)', ana, luis, marta);
ok('sin profesionales activos vuelve al modo de citas a la vez', A.staffFor(shop(), orphan).length === 0 && A.slots(shop(), 30, tzDay(11)).length > 0);
console.log(`✔ ${pass} comprobaciones del motor de equipo`);
