// Rellena en su sección (Fitness, Hogar...) las compras hechas ANTES de la
// corrección que guarda siempre el ítem del módulo. Solo agrega lo que falta
// (mismo usuario + módulo + título) y NO recrea eventos del Calendario.
//
//   node scripts/backfill-module-items.js           -> simulación (no escribe)
//   node scripts/backfill-module-items.js --apply   -> inserta lo que falta
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const db = require('../lib/db');
const { MODULE_ITEM_TYPES, truncate } = require('../lib/store');

async function main() {
  const apply = process.argv.includes('--apply');
  const types = [...MODULE_ITEM_TYPES];
  const rows = await db.query(
    `SELECT pu.user_id, p.type, p.title, p.content_body
       FROM purchases pu JOIN products p ON p.id = pu.product_id
      WHERE p.type IN (${types.map(() => '?').join(',')})`,
    types
  );
  let missing = 0;
  for (const r of rows) {
    const found = await db.query(
      'SELECT id FROM module_items WHERE user_id = ? AND module = ? AND title = ? LIMIT 1',
      [r.user_id, r.type, r.title]
    );
    if (found.length) continue;
    missing++;
    console.log(`${apply ? 'agrega' : 'faltaría'}: usuario ${r.user_id} · ${r.type} · ${r.title}`);
    if (apply) {
      await db.query(
        'INSERT INTO module_items (user_id, module, title, item_date, notes) VALUES (?, ?, ?, CURDATE(), ?)',
        [r.user_id, r.type, r.title, truncate(r.content_body || '', 500)]
      );
    }
  }
  console.log(`\nCompras revisadas: ${rows.length}. ${apply ? 'Agregadas' : 'Por agregar'}: ${missing}.`);
  if (!apply && missing) console.log('Corre de nuevo con --apply para insertarlas.');
}

main().then(() => process.exit(0)).catch((e) => { console.error('Error:', e.message); process.exit(1); });
