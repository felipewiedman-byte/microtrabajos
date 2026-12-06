// Mide cuánto se usa cada función de NEXORA (SOLO LECTURA: no modifica nada).
//   node scripts/uso-funciones.js
// Para cada función: cuántas personas la usaron, cuántos registros hay y cuándo fue la última vez.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const db = require('../lib/db');

// [nombre, tabla, columna de fecha, filtro SQL opcional]
const F = [
  ['Tareas', 'tasks', 'created_at'], ['Calendario (eventos)', 'events', 'created_at'],
  ['Finanzas (movimientos)', 'transactions', 'created_at'], ['Presupuestos por categoría', 'budgets', null],
  ['Facturas y vencimientos', 'dues', 'created_at'], ['Deudas', 'debts', 'created_at'],
  ['Ahorro (metas)', 'savings_goals', 'created_at'], ['Salud: registros', 'health_logs', 'created_at'],
  ['Salud: citas médicas', 'medical_appointments', 'created_at'],
  ['Hábitos', 'module_items', 'created_at', "module = 'habitos'"], ['Trabajo / proyectos', 'module_items', 'created_at', "module = 'trabajo'"],
  ['Fitness', 'module_items', 'created_at', "module = 'fitness'"], ['Hogar (módulo)', 'module_items', 'created_at', "module = 'hogar'"],
  ['Relaciones', 'module_items', 'created_at', "module = 'relaciones'"], ['Viajes', 'module_items', 'created_at', "module = 'viajes'"],
  ['Vehículos', 'module_items', 'created_at', "module = 'vehiculos'"], ['Mascotas', 'module_items', 'created_at', "module = 'mascotas'"],
  ['Entretenimiento', 'module_items', 'created_at', "module = 'entretenimiento'"], ['Objetivos', 'module_items', 'created_at', "module = 'objetivos'"],
  ['Nutrición: recetas', 'recipes', 'created_at'], ['Nutrición: plan semanal', 'meal_plan_items', null],
  ['Nutrición: listas de compra', 'shopping_lists', 'created_at'], ['Nutrición: registro de comidas', 'meal_logs', null],
  ['Estudios: cursos', 'courses', 'created_at'], ['Estudios: sesiones', 'study_sessions', null],
  ['Estudios: notas', 'learning_notes', 'created_at'], ['Estudios: materiales', 'learning_materials', 'created_at'],
  ['Estudios: metas', 'learning_goals', 'created_at'], ['Documentos', 'documents', 'created_at'],
  ['Familia (hogares)', 'household_members', 'joined_at'], ['Avisos push (suscritos)', 'push_subscriptions', null],
  ['Telegram (vinculados)', 'telegram_links', null], ['Recordatorios', 'reminders', null],
  ['Tienda: compras', 'purchases', 'created_at'], ['Tienda: pedidos', 'orders', 'created_at'],
  ['Planes guiados', 'user_plans', 'created_at'],
];

(async () => {
  const total = (await db.query('SELECT COUNT(*) n FROM users'))[0].n;
  console.log(`Usuarios registrados: ${total}\n`);
  console.log('Función'.padEnd(34), 'Personas'.padStart(9), 'Registros'.padStart(10), '  Último uso');
  console.log('-'.repeat(78));
  const rows = [];
  for (const [name, table, dateCol, where] of F) {
    try {
      const w = where ? ` WHERE ${where}` : '';
      const r = (await db.query(`SELECT COUNT(DISTINCT user_id) p, COUNT(*) n${dateCol ? `, MAX(${dateCol}) last` : ''} FROM ${table}${w}`))[0];
      rows.push({ name, p: Number(r.p), n: Number(r.n), last: r.last ? String(r.last).slice(0, 10) : '—' });
    } catch (e) { rows.push({ name, p: -1, n: 0, last: 'sin tabla' }); }
  }
  rows.sort((a, b) => b.p - a.p);
  rows.forEach((r) => console.log(r.name.padEnd(34), String(r.p < 0 ? '?' : r.p).padStart(9), String(r.n).padStart(10), ' ', r.last));
  const unused = rows.filter((r) => r.p === 0).map((r) => r.name);
  console.log('\nSin ningún uso:', unused.length ? unused.join(', ') : 'ninguna');
  process.exit(0);
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
