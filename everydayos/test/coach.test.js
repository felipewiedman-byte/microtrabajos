// Recomendador con la base de datos real: señales, aviso semanal, medición y clic. Limpia lo que crea.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const assert = require('assert');
const db = require('../lib/db');
const coachData = require('../lib/coach-data');
const notify = require('../lib/notify');
const { localToday } = require('../lib/dues');
let fail = 0;
const t = async (n, f) => { try { await f(); console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + ': ' + e.message); } };

(async () => {
  await db.migrate();
  const email = 'coach' + Date.now() + '@ejemplo.com';
  const ins = await db.query("INSERT INTO users (name, email, password_hash) VALUES ('Coach', ?, 'x')", [email]);
  const uid = ins.insertId, today = localToday();
  try {
    await db.query("INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, 'ingreso', 2000000, 'Salario', 'x', ?), (?, 'gasto', 1900000, 'Mercado', 'x', ?)", [uid, today, uid, today]);
    await t('señales del usuario sin pasar por el panel', async () => {
      const s = await coachData.signalsFor(uid, today);
      assert.ok(s.hasData && s.income === 2000000 && s.expense === 1900000 && s.topCategories[0].category === 'Mercado');
    });
    await t('recomienda con razones reales y solo planes que no tiene', async () => {
      const r = await coachData.recommendFor(uid, today);
      assert.ok(r.length >= 1 && r.length <= 3, 'cantidad ' + r.length);
      assert.ok(r.some((x) => /1\.900\.000/.test(x.reason)), r.map((x) => x.reason).join(' | '));
    });
    await t('el registro no duplica el mismo evento del día', async () => {
      await coachData.log(uid, ['camina-21-dias', 'camina-21-dias'], 'visto', today);
      await coachData.log(uid, ['camina-21-dias'], 'visto', today);
      const [r] = await db.query("SELECT COUNT(*) AS n FROM coach_events WHERE user_id = ? AND kind = 'visto'", [uid]);
      assert.strictEqual(Number(r.n), 1);
    });
    await t('el aviso semanal marca al usuario una vez y no repite en la semana', async () => {
      const wed = new Date(); wed.setDate(wed.getDate() + ((3 - wed.getDay() + 7) % 7)); wed.setHours(10, 30, 0, 0);
      await notify.processCoachDigest(wed, uid);
      const [p1] = await db.query('SELECT last_coach_mail FROM user_prefs WHERE user_id = ?', [uid]);
      assert.ok(p1 && p1.last_coach_mail, 'no se marcó al usuario');
      const before = String(p1.last_coach_mail);
      await notify.processCoachDigest(wed, uid);
      const [p2] = await db.query('SELECT last_coach_mail FROM user_prefs WHERE user_id = ?', [uid]);
      assert.strictEqual(String(p2.last_coach_mail), before);
    });
    await t('fuera de miércoles 10-12 no envía', async () => {
      await db.query('UPDATE user_prefs SET last_coach_mail = NULL WHERE user_id = ?', [uid]);
      const mon = new Date(); mon.setDate(mon.getDate() + ((1 - mon.getDay() + 7) % 7)); mon.setHours(10, 30, 0, 0);
      await notify.processCoachDigest(mon, uid);
      const [p] = await db.query('SELECT last_coach_mail FROM user_prefs WHERE user_id = ?', [uid]);
      assert.ok(!p.last_coach_mail);
    });
    await t('quien apagó las sugerencias no recibe', async () => {
      await db.query('UPDATE user_prefs SET email_coach = 0, last_coach_mail = NULL WHERE user_id = ?', [uid]);
      const wed = new Date(); wed.setDate(wed.getDate() + ((3 - wed.getDay() + 7) % 7)); wed.setHours(10, 30, 0, 0);
      await notify.processCoachDigest(wed, uid);
      const [p] = await db.query('SELECT last_coach_mail FROM user_prefs WHERE user_id = ?', [uid]);
      assert.ok(!p.last_coach_mail);
    });
    await t('el enlace de baja solo vale firmado por el servidor', async () => {
      const a = coachData.unsubToken(uid), b = coachData.unsubToken(uid + 1);
      assert.ok(/^[0-9a-f]{32}$/.test(a) && a !== b && a === coachData.unsubToken(uid));
    });
    await t('un plan enviado 3 veces sin clic descansa; con clic no', async () => {
      const D = require('../lib/dates');
      await db.query("INSERT IGNORE INTO coach_events (user_id, pack_key, kind, day) VALUES (?, 'reto-ahorro-30', 'correo', ?), (?, 'reto-ahorro-30', 'correo', ?), (?, 'reto-ahorro-30', 'correo', ?)", [uid, today, uid, D.addDays(today, -7), uid, D.addDays(today, -14)]);
      assert.ok((await coachData.ignoredKeys(uid, today)).has('reto-ahorro-30'));
      await db.query("INSERT IGNORE INTO coach_events (user_id, pack_key, kind, day) VALUES (?, 'reto-ahorro-30', 'clic', ?)", [uid, today]);
      assert.ok(!(await coachData.ignoredKeys(uid, today)).has('reto-ahorro-30'));
    });
  } finally {
    await db.query('DELETE FROM users WHERE id = ?', [uid]);
  }
  if (fail) { console.log(fail + ' FAIL'); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
