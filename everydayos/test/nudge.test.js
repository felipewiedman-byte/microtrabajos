// Asistente que insiste: frases editables por tema, rotación diaria y mensaje con lo de hoy y lo atrasado
// (plan, pendientes, hábitos, metas, cursos, ejercicio) calculado con datos reales de la base.
const assert = require('assert'), path = require('path');
const N = require('../lib/nudge');
let failed = 0;
const check = async (n, f) => { try { await f(); console.log('ok - ' + n); } catch (e) { failed++; console.log('FAIL - ' + n + '\n  ' + e.message); } };
const finish = () => { console.log(failed ? '\nFALLAS: ' + failed : '\nAsistente que insiste: todo en orden'); process.exit(failed ? 1 : 0); };
(async () => {
  await check('frases: tema del admin > generales del admin > ejemplo', () => {
    assert.deepStrictEqual(N.messages('', 'Uno\n\n  Dos \r\nTres', 'ahorro'), ['Uno', 'Dos', 'Tres']);
    assert.deepStrictEqual(N.messages('G1\nG2', '', 'ahorro'), ['G1', 'G2']);
    assert.strictEqual(N.messages('', '', 'ahorro'), N.CAT_MSGS.ahorro);
    N.CATS.forEach(([c]) => assert.ok(N.CAT_MSGS[c].length >= 20, c));
  });
  await check('la frase cambia cada día y por persona', () => {
    const l = N.CAT_MSGS.habitos; const a = N.pick(l, 1, '2026-12-11'), b = N.pick(l, 1, '2026-12-12');
    assert.notStrictEqual(a, b); assert.strictEqual(N.pick(l, 1, '2026-12-11'), a);
  });
  await check('mensaje: cada tema con su frase, push corto y texto para voz', () => {
    const r = N.build({ name: 'Ana Pérez', brandName: 'Cloubly Life', userId: 1, date: '2026-12-11', pools: { ahorro: ['FRASE-AHORRO'], habitos: ['FRASE-HABITO'] }, sections: [
      { cat: 'ahorro', items: ['• Viaje: llevas 9 días sin aportar. Aunque sea poco, suma.'] },
      { cat: 'habitos', items: ['• Leer: hoy aún no lo registras.'] },
      { cat: 'plan', today: [], late: [{ title: 'Ahorro 30', n: 2 }] }] });
    assert.ok(r.push.length <= 180 && r.push.includes('Hola Ana') && r.push.includes('FRASE-AHORRO'));
    assert.ok(r.text.includes('FRASE-HABITO') && r.text.includes('Leer: hoy aún no') && r.text.includes('llevas 2 días sin marcar') && r.text.includes('Cloubly Life'));
    assert.ok(r.spoken.startsWith('Hola Ana.') && !r.spoken.includes('•'));
  });
  await check('sin nada pendiente no se manda mensaje', () => assert.strictEqual(N.build({ name: 'x', sections: [{ cat: 'plan', today: [], late: [] }, { cat: 'tareas', items: [] }] }), null));

  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const db = require('../lib/db');
  try { await db.ping(); } catch { console.log('ok - (omitida) asistente con datos: no hay MySQL disponible'); return finish(); }
  await db.migrate();
  const email = `nudge-${Date.now()}@example.com`;
  await require('../lib/auth').registerUser({ name: 'Prueba Asistente', email, password: 'Prueba-segura-123' });
  const [u] = await db.query('SELECT id FROM users WHERE email = ?', [email]); const uid = u.id;
  const D = require('../lib/dates'), today = D.localToday();
  try {
    await check('con datos propios: pendiente vencido, hábito sin registrar, meta sin aportar y curso parado', async () => {
      await db.query('INSERT INTO tasks (user_id, title, due_date) VALUES (?, ?, ?)', [uid, 'Pagar el seguro', D.addDays(today, -2)]);
      await db.query("INSERT INTO module_items (user_id, module, title, item_date, status) VALUES (?, 'habitos', 'Leer 20 minutos', ?, 'hecho')", [uid, D.addDays(today, -1)]);
      await db.query("INSERT INTO module_items (user_id, module, title, item_date, status) VALUES (?, 'fitness', 'Correr', ?, 'hecho')", [uid, D.addDays(today, -6)]);
      const g = await db.query('INSERT INTO savings_goals (user_id, title, target) VALUES (?, ?, ?)', [uid, 'Viaje a la playa', 1000000]);
      await db.query('INSERT INTO savings_deposits (goal_id, user_id, amount, dep_date) VALUES (?, ?, 50000, ?)', [g.insertId, uid, D.addDays(today, -10)]);
      await db.query("INSERT INTO courses (user_id, title) VALUES (?, 'Inglés básico')", [uid]);
      await db.query("UPDATE courses SET created_at = DATE_SUB(NOW(), INTERVAL 5 DAY) WHERE user_id = ?", [uid]);
      await db.query("INSERT INTO important_dates (user_id, title, kind, event_date, yearly, remind_days) VALUES (?, 'Cumpleaños de Mamá', 'Cumpleaños', ?, 1, 3)", [uid, '1970' + D.addDays(today, 1).slice(4)]);
      const r = await require('../lib/nudge-data').compose(uid, today, 'Prueba Asistente', 'Cloubly Life');
      assert.ok(r, 'debe haber mensaje');
      assert.ok(r.text.includes('Cumpleaños de Mamá (cumple ') && r.text.includes('es mañana') && r.text.includes('Fechas importantes'), r.text);
      ['Pagar el seguro: venció hace 2 días', 'Leer 20 minutos: hoy aún no lo registras', 'Viaje a la playa: llevas 10 días sin aportar', 'Inglés básico: llevas 5 días sin estudiar', 'Hace 6 días que no registras ejercicio'].forEach((t) => assert.ok(r.text.includes(t), t + '\n' + r.text));
      assert.ok(r.push.length <= 180);
    });
    await check('si lo hizo hoy ya no insiste con eso', async () => {
      await db.query("INSERT INTO module_items (user_id, module, title, item_date, status) VALUES (?, 'habitos', 'Leer 20 minutos', ?, 'hecho')", [uid, today]);
      await db.query('UPDATE tasks SET is_done = 1 WHERE user_id = ?', [uid]);
      const r = await require('../lib/nudge-data').compose(uid, today, 'x', 'x');
      assert.ok(!r.text.includes('Leer 20 minutos') && !r.text.includes('Pagar el seguro'));
    });
  } finally { await db.query('DELETE FROM users WHERE id = ?', [uid]); }
  finish();
})().catch((e) => { console.error(e); process.exit(1); });
