// Carga datos de EJEMPLO en una cuenta para ver las gráficas y pantallas con información.
// Todo lo que crea queda marcado con "[demo]" y se puede borrar sin tocar tus datos reales.
//
//   node scripts/datos-demo.js tu@correo.com                  -> simulación (no escribe)
//   node scripts/datos-demo.js tu@correo.com --apply          -> inserta los datos de ejemplo
//   node scripts/datos-demo.js tu@correo.com --borrar --apply -> elimina SOLO lo marcado [demo]
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const db = require('../lib/db');

const TAG = '[demo]';
const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const inMonth = (back, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - back); d.setDate(day); return iso(d); };

function buildData() {
  const tx = [];
  const gastos = [['Mercado', 420000], ['Transporte', 130000], ['Servicios', 260000], ['Salud', 90000], ['Ocio', 150000], ['Educación', 120000]];
  for (let m = 5; m >= 0; m--) {
    tx.push(['ingreso', 3800000 + m * 20000, 'Salario', 'Salario mensual', inMonth(m, 1)]);
    if (m % 2 === 0) tx.push(['ingreso', 450000, 'Freelance', 'Proyecto extra', inMonth(m, 15)]);
    gastos.forEach(([cat, base], i) => tx.push(['gasto', base + ((m * 37 + i * 53) % 9) * 10000, cat, cat + ' del mes', inMonth(m, 3 + i * 4)]));
  }
  const tasks = [
    ['Pagar la tarjeta de crédito', 1, 'alta', 0], ['Llamar al médico', 2, 'media', 0], ['Preparar informe semanal', -1, 'alta', 0],
    ['Renovar seguro del carro', 6, 'media', 0], ['Hacer mercado', 0, 'baja', 1], ['Enviar factura a cliente', -2, 'alta', 1],
    ['Revisar presupuesto', -3, 'media', 1], ['Ordenar documentos', -4, 'baja', 1], ['Cita con el dentista', 4, 'media', 0],
  ].map(([t, off, pr, done]) => [t, iso(new Date(Date.now() + off * 86400000)), pr, done]);
  const events = [
    ['Reunión de equipo', 0, '09:00', 'Trabajo'], ['Cita médica', 2, '15:30', 'Médico'], ['Cumpleaños de mamá', 3, '19:00', 'Familia'],
    ['Clase de inglés', 1, '18:00', 'Estudio'], ['Pago de arriendo', 5, null, 'Personal'], ['Entrega de proyecto', 7, '17:00', 'Trabajo'],
  ].map(([t, off, h, c]) => [t, iso(new Date(Date.now() + off * 86400000)), h, c]);
  const habits = [];
  ['Caminar 30 min', 'Leer 20 min', 'Tomar agua'].forEach((h, i) => { for (let d = 0; d < 12; d++) if ((d + i) % 5 !== 4) habits.push([h, daysAgo(d)]); });
  return { tx, tasks, events, habits };
}

async function main() {
  const email = process.argv[2];
  const apply = process.argv.includes('--apply');
  const borrar = process.argv.includes('--borrar');
  if (!email || email.startsWith('--')) { console.error('Uso: node scripts/datos-demo.js tu@correo.com [--borrar] [--apply]'); process.exit(1); }
  const u = (await db.query('SELECT id, name FROM users WHERE email = ?', [email.trim().toLowerCase()]))[0];
  if (!u) { console.error('No existe un usuario con ese correo.'); process.exit(1); }
  const id = u.id;

  if (borrar) {
    const q = [
      ['tareas', 'DELETE FROM tasks WHERE user_id = ? AND notes = ?'],
      ['eventos', 'DELETE FROM events WHERE user_id = ? AND notes = ?'],
      ['movimientos', 'DELETE FROM transactions WHERE user_id = ? AND description LIKE ?'],
      ['hábitos', 'DELETE FROM module_items WHERE user_id = ? AND notes = ?'],
    ];
    for (const [name, sql] of q) {
      const param = name === 'movimientos' ? '% ' + TAG : TAG;
      const n = apply ? (await db.query(sql, [id, param])).affectedRows : '(simulación)';
      console.log(`${apply ? 'borrados' : 'se borrarían'} ${name} de ejemplo: ${n}`);
    }
    if (!apply) console.log('Añade --apply para borrar de verdad.');
    return process.exit(0);
  }

  const d = buildData();
  console.log(`Usuario: ${u.name} (id ${id})`);
  console.log(`Se ${apply ? 'insertan' : 'insertarían'}: ${d.tx.length} movimientos, ${d.tasks.length} tareas, ${d.events.length} eventos, ${d.habits.length} registros de hábitos`);
  if (!apply) { console.log('Simulación: añade --apply para insertar. Para quitarlos luego: --borrar --apply'); return process.exit(0); }
  for (const [type, amount, cat, desc, date] of d.tx) await db.query('INSERT INTO transactions (user_id, type, amount, category, description, tx_date) VALUES (?, ?, ?, ?, ?, ?)', [id, type, amount, cat, `${desc} ${TAG}`, date]);
  for (const [title, due, pr, done] of d.tasks) await db.query('INSERT INTO tasks (user_id, title, notes, due_date, priority, is_done) VALUES (?, ?, ?, ?, ?, ?)', [id, title, TAG, due, pr, done]);
  for (const [title, date, time, cat] of d.events) await db.query('INSERT INTO events (user_id, title, event_date, event_time, category, notes) VALUES (?, ?, ?, ?, ?, ?)', [id, title, date, time, cat, TAG]);
  for (const [title, date] of d.habits) await db.query("INSERT INTO module_items (user_id, module, title, item_date, status, notes) VALUES (?, 'habitos', ?, ?, 'hecho', ?)", [id, title, date, TAG]);
  console.log('Listo. Recarga Mi espacio, Finanzas, Calendario y Estadísticas. Para quitarlos: --borrar --apply');
  process.exit(0);
}
main().catch((e) => { console.error('Error:', e.message); process.exit(1); });
