// Referidos: premio al invitador cuando el invitado paga, tope, créditos para quien está en prueba, y reglas contra el abuso.
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-rf-')); process.env.MAIL_QUIET = '1';
const { run, one, now, setSetting } = require('../lib/db');
let pass = 0; const ok = (n, c, x) => { if (!c) { console.error('✗ ' + n, x ?? ''); process.exit(1); } pass++; };
// ---- Base de datos de producción con una tabla "referrals" y columnas antiguas de otra versión: no debe chocar ni caerse al arrancar ----
const { db: rawdb } = require('../lib/db');
rawdb.exec('CREATE TABLE referrals (id INTEGER PRIMARY KEY, owner_email TEXT, invited_email TEXT, paid INTEGER)');
rawdb.exec('CREATE INDEX idx_ref_referrer ON referrals(owner_email)');
rawdb.exec("INSERT INTO referrals(owner_email, invited_email, paid) VALUES ('viejo@t.co','nuevo@t.co',1)");
rawdb.exec('ALTER TABLE users ADD COLUMN ref_code TEXT'); rawdb.exec('ALTER TABLE users ADD COLUMN ref_months TEXT');
run("INSERT INTO users(name,email,password_hash,ref_code,created_at) VALUES ('Legacy A','la@t.co','x','abcd234',1)");
run("INSERT INTO users(name,email,password_hash,ref_code,created_at) VALUES ('Legacy B','lb@t.co','x','CODIGO-ANTIGUO-99',1)");
const Ref = require('../lib/referrals'), PP = require('../lib/platpay'), Plans = require('../lib/plans');
ok('tabla antigua "referrals": intacta (mismas columnas y datos)', rawdb.prepare('PRAGMA table_info(referrals)').all().map((c) => c.name).join() === 'id,owner_email,invited_email,paid' && rawdb.prepare('SELECT COUNT(*) c FROM referrals').get().c === 1);
ok('mi tabla propia se creó aparte (ref_invites con status)', rawdb.prepare('PRAGMA table_info(ref_invites)').all().some((c) => c.name === 'status'));
ok('arrancar los procesos de fondo no falla aunque exista la tabla antigua', (() => { const t = Ref.schedule(); clearInterval(t); return true; })());
ok('se conserva un código antiguo con el formato nuevo y se descarta el que no lo tiene', one("SELECT rf_code FROM users WHERE email='la@t.co'").rf_code === 'abcd234' && one("SELECT rf_code FROM users WHERE email='lb@t.co'").rf_code === null);
ok('las columnas antiguas ref_code y ref_months no se tocan', one("SELECT ref_code, ref_months FROM users WHERE email='lb@t.co'").ref_code === 'CODIGO-ANTIGUO-99');
const mkUser = (email, o = {}) => Number(run("INSERT INTO users(name,email,password_hash,plan,plan_until,trial_until,created_at) VALUES (?,?,'x',?,?,?,?)", o.name || email.split('@')[0], email, o.plan || 'free', o.until || null, o.trial || null, now()).lastInsertRowid);
const order = (uid, amount = 8, plan = 'pro', months = 1) => Number(run("INSERT INTO plan_orders(user_id,plan,months,amount,currency,provider,ref,status,created_at) VALUES (?,?,?,?,'USD','mp',?,'pending',?)", uid, plan, months, amount, 'r' + Math.random(), now()).lastInsertRowid);
const U = (id) => one('SELECT * FROM users WHERE id=?', id), DAY = 86400000;
const monthsBetween = (a, b) => Math.round((b - a) / (30 * DAY));

// ---- Códigos ----
const A = mkUser('ana@t.co', { plan: 'pro', until: now() + 60 * DAY });
const code = Ref.codeOf(A);
ok('código de referido: 7 caracteres sin letras confusas y estable', /^[a-hj-km-np-z2-9]{7}$/.test(code) && Ref.codeOf(A) === code, code);
ok('el código identifica al invitador', Ref.inviter(code).id === A && !Ref.inviter('inexistente') && !Ref.inviter('') && !Ref.inviter('../etc'));
ok('configuración por defecto: 1 mes, tope 12, 7 días de prueba, 7 de garantía, 10 invitados al día', JSON.stringify(Ref.cfg()) === JSON.stringify({ on: true, per: 1, cap: 12, guest: 7, hold: 7, daily: 10 }));
setSetting('ref_hold_days', '0'); // las pruebas siguientes revisan el premio inmediato; la garantía se prueba al final

// ---- Registro con el enlace ----
const B = mkUser('beto@t.co', { trial: now() + 14 * DAY });
ok('registro con enlace: días extra y referido pendiente', Ref.onSignup(code, { id: B, email: 'beto@t.co' }, '1.1.1.1') === 7 && one('SELECT status FROM ref_invites WHERE referred_id=?', B).status === 'registered');
ok('no se puede registrar dos veces al mismo invitado', Ref.onSignup(code, { id: B, email: 'beto@t.co' }, '1.1.1.1') === 0 && one('SELECT COUNT(*) c FROM ref_invites WHERE referred_id=?', B).c === 1);
const self = mkUser('ana+otra@t.co');
ok('autoinvitación (mismo correo normalizado): rechazada y sin días extra', Ref.onSignup(code, { id: self, email: 'ana+otra@t.co' }, '2.2.2.2') === 0 && one('SELECT status, reason FROM ref_invites WHERE referred_id=?', self).status === 'rejected');
ok('invitarse a sí mismo por id no hace nada', Ref.onSignup(code, { id: A, email: 'ana@t.co' }, '3.3.3.3') === 0);
ok('programa pausado: el código ya no sirve', (() => { setSetting('ref_on', '0'); const r = Ref.inviter(code); setSetting('ref_on', '1'); return r === null; })());

// ---- Premio: el invitado paga su primer plan ----
const planUntil0 = U(A).plan_until;
const o1 = order(B);
ok('el invitado paga: el pago se activa', PP.activate(o1, 'pay1') === true);
const a1 = U(A);
ok('el invitador con plan activo gana 1 mes sumado a su plan', monthsBetween(planUntil0, a1.plan_until) === 1 && a1.rf_months === 1 && a1.rf_credit === 0, JSON.stringify(a1));
ok('el referido queda como premiado', one('SELECT status, months FROM ref_invites WHERE referred_id=?', B).status === 'rewarded' && one('SELECT months FROM ref_invites WHERE referred_id=?', B).months === 1);
PP.activate(order(B), 'pay2');
ok('un segundo pago del mismo invitado NO premia otra vez', U(A).rf_months === 1 && monthsBetween(planUntil0, U(A).plan_until) === 1);
ok('activar dos veces el mismo pedido no duplica', PP.activate(o1, 'pay1') === false);
// pago de monto 0 no premia
const C = mkUser('carla@t.co', { trial: now() + 14 * DAY }); Ref.onSignup(code, { id: C, email: 'carla@t.co' }, '4.4.4.4');
PP.activate(order(C, 0), 'gratis');
ok('un pedido de monto 0 no premia', one('SELECT status FROM ref_invites WHERE referred_id=?', C).status === 'registered' && U(A).rf_months === 1);
PP.activate(order(C), 'pay3');
ok('el siguiente pago real sí premia', one('SELECT status FROM ref_invites WHERE referred_id=?', C).status === 'rewarded' && U(A).rf_months === 2);

// ---- Invitador en prueba: crédito guardado ----
const T = mkUser('tito@t.co', { trial: now() + 10 * DAY }), tcode = Ref.codeOf(T);
const D = mkUser('dora@t.co', { trial: now() + 14 * DAY }); Ref.onSignup(tcode, { id: D, email: 'dora@t.co' }, '5.5.5.5');
PP.activate(order(D), 'pay4');
ok('invitador en prueba: el mes se guarda como crédito (no toca su plan)', U(T).rf_credit === 1 && U(T).rf_months === 1 && U(T).plan === 'free' && !U(T).plan_until, JSON.stringify(U(T)));
const t0 = now(); PP.activate(order(T, 8, 'basic', 1), 'pay5');
const tu = U(T);
ok('al contratar su plan se le suma el mes guardado (1 comprado + 1 gratis)', tu.rf_credit === 0 && monthsBetween(t0, tu.plan_until) === 2 && tu.plan === 'basic', monthsBetween(t0, tu.plan_until));

// ---- Tope ----
const CAP = mkUser('cap@t.co', { plan: 'pro', until: now() + 30 * DAY }), ccode = Ref.codeOf(CAP);
run('UPDATE users SET rf_months=11 WHERE id=?', CAP);
const E1 = mkUser('e1@t.co'), E2 = mkUser('e2@t.co'); Ref.onSignup(ccode, { id: E1, email: 'e1@t.co' }, '6.6.6.6'); Ref.onSignup(ccode, { id: E2, email: 'e2@t.co' }, '7.7.7.7');
const u0 = U(CAP).plan_until; PP.activate(order(E1), 'p6');
ok('con 11 de 12 meses: el siguiente mes se otorga y llega al tope', U(CAP).rf_months === 12 && monthsBetween(u0, U(CAP).plan_until) === 1);
const u1 = U(CAP).plan_until; PP.activate(order(E2), 'p7');
ok('en el tope: no se otorgan más meses y el referido queda registrado como "tope alcanzado"', U(CAP).rf_months === 12 && U(CAP).plan_until === u1 && one('SELECT months, reason FROM ref_invites WHERE referred_id=?', E2).reason === 'tope alcanzado');
setSetting('ref_months_per', '3'); run('UPDATE users SET rf_months=10 WHERE id=?', CAP);
const E3 = mkUser('e3@t.co'); Ref.onSignup(ccode, { id: E3, email: 'e3@t.co' }, '8.8.8.8'); PP.activate(order(E3), 'p8');
ok('premio parcial: con 3 por invitado y 10/12 solo se dan 2', U(CAP).rf_months === 12 && one('SELECT months, reason FROM ref_invites WHERE referred_id=?', E3).months === 2);
setSetting('ref_months_per', '1');

// ---- Misma red ----
const N = mkUser('nora@t.co'), ncode = Ref.codeOf(N); run('UPDATE users SET rf_ip=? WHERE id=?', Ref.ipHash('9.9.9.9'), N);
const M = mkUser('mario@t.co');
ok('misma red de registro: rechazado, sin días extra', Ref.onSignup(ncode, { id: M, email: 'mario@t.co' }, '9.9.9.9') === 0 && one('SELECT reason FROM ref_invites WHERE referred_id=?', M).reason === 'misma red de registro');
PP.activate(order(M), 'p9');
ok('un referido rechazado no premia aunque pague', U(N).rf_months === 0 && U(N).rf_credit === 0);
// aprobación manual: vuelve a "registered" y al pagar premia
run("UPDATE ref_invites SET status='registered', reason='aprobado por el administrador' WHERE referred_id=?", M);
const M2 = M; PP.activate(order(M2), 'p10');
ok('aprobado a mano, el siguiente pago premia', U(N).rf_months === 1);
// ---- Estadísticas del panel ----
const st = Ref.stats(A);
ok('estadísticas: invitados, clientes, meses y tope', st.registered === 2 && st.paid === 2 && st.earned === 2 && st.cap === 12 && st.left === 10, JSON.stringify({ r: st.registered, p: st.paid, e: st.earned, l: st.left }));
ok('estadísticas: no muestra a los rechazados', !st.rows.some((x) => x.name === 'ana+otra'));
// invitador desactivado: no premia
const X = mkUser('x@t.co', { plan: 'pro', until: now() + 30 * DAY }), xcode = Ref.codeOf(X), Y = mkUser('y@t.co'); Ref.onSignup(xcode, { id: Y, email: 'y@t.co' }, '10.1.1.1'); run("UPDATE users SET status='blocked' WHERE id=?", X);
PP.activate(order(Y), 'p11');
ok('invitador bloqueado: no se premia', U(X).rf_months === 0 && one('SELECT status FROM ref_invites WHERE referred_id=?', Y).status === 'rejected');

// ---- Garantía: el premio llega días después del pago y el administrador puede anularlo ----
setSetting('ref_hold_days', '7');
const G = mkUser('gus@t.co', { plan: 'pro', until: now() + 30 * DAY }), gcode = Ref.codeOf(G);
const H1 = mkUser('h1@t.co', { trial: now() + 14 * DAY }); Ref.onSignup(gcode, { id: H1, email: 'h1@t.co' }, '11.1.1.1');
const gu0 = U(G).plan_until; PP.activate(order(H1), 'g1');
ok('con garantía: al pagar el referido queda "en garantía" y todavía no hay premio', one('SELECT status FROM ref_invites WHERE referred_id=?', H1).status === 'held' && U(G).plan_until === gu0 && U(G).rf_months === 0);
ok('la garantía fija la fecha de entrega a 7 días', Math.abs(one('SELECT reward_at FROM ref_invites WHERE referred_id=?', H1).reward_at - (now() + 7 * DAY)) < 60000);
ok('antes de vencer no se entrega nada', Ref.releaseDue() === 0 && U(G).rf_months === 0);
ok('en garantía cuenta como "ya es cliente" en las estadísticas', Ref.stats(G).paid === 1 && Ref.stats(G).earned === 0);
run('UPDATE ref_invites SET reward_at=? WHERE referred_id=?', now() - 1000, H1);
ok('vencida la garantía se entrega el mes', Ref.releaseDue() === 1 && U(G).rf_months === 1 && monthsBetween(gu0, U(G).plan_until) === 1 && one('SELECT status FROM ref_invites WHERE referred_id=?', H1).status === 'rewarded');
ok('no se entrega dos veces', Ref.releaseDue() === 0 && U(G).rf_months === 1);
// anular durante la garantía
const H2 = mkUser('h2@t.co'); Ref.onSignup(gcode, { id: H2, email: 'h2@t.co' }, '12.1.1.1'); PP.activate(order(H2), 'g2');
const rid2 = one('SELECT id FROM ref_invites WHERE referred_id=?', H2).id;
ok('el admin anula un premio en garantía: nunca se entrega', Ref.revoke(rid2) === true && (run('UPDATE ref_invites SET reward_at=? WHERE id=?', now() - 1000, rid2), Ref.releaseDue() === 0) && U(G).rf_months === 1 && one('SELECT status FROM ref_invites WHERE id=?', rid2).status === 'revoked');
// quitar un premio ya entregado (plan activo)
const ridG = one('SELECT id FROM ref_invites WHERE referred_id=?', H1).id, gu1 = U(G).plan_until;
ok('quitar un premio ya entregado resta el mes del plan y del contador', Ref.revoke(ridG) === true && U(G).rf_months === 0 && monthsBetween(U(G).plan_until, gu1) === 1);
ok('un premio anulado no se anula dos veces', Ref.revoke(ridG) === false);
// quitar un premio guardado como crédito
const K = mkUser('kiko@t.co', { trial: now() + 10 * DAY }), kcode = Ref.codeOf(K), K1 = mkUser('k1@t.co'); Ref.onSignup(kcode, { id: K1, email: 'k1@t.co' }, '13.1.1.1'); PP.activate(order(K1), 'k1');
run('UPDATE ref_invites SET reward_at=? WHERE referred_id=?', now() - 1000, K1); Ref.releaseDue();
ok('premio guardado como crédito', U(K).rf_credit === 1);
Ref.revoke(one('SELECT id FROM ref_invites WHERE referred_id=?', K1).id);
ok('quitar un crédito lo devuelve a cero', U(K).rf_credit === 0 && U(K).rf_months === 0);
// referidos anulados no aparecen en el panel del invitador
ok('el panel no muestra anulados', !Ref.stats(G).rows.some((x) => x.name === 'h2'));
// ---- Límite diario de invitados ----
setSetting('ref_daily_max', '3');
const R = mkUser('rafa@t.co'), rcode = Ref.codeOf(R), res = [];
for (let i = 1; i <= 5; i++) { const x = mkUser(`rr${i}@t.co`); res.push(Ref.onSignup(rcode, { id: x, email: `rr${i}@t.co` }, `20.0.0.${i}`)); }
ok('límite diario: los 3 primeros reciben días extra y el resto se rechaza', res.join() === '7,7,7,0,0' && one("SELECT COUNT(*) c FROM ref_invites WHERE referrer_id=? AND reason='demasiados registros en un día'", R).c === 2, res.join());
setSetting('ref_daily_max', '10');
console.log(`✔ ${pass} comprobaciones de referidos`);
