const db = require('./db');
const schedule = require('./schedule');

// Al comprar/agregar un producto de la tienda, además de quedar listado en
// "Mis compras", su contenido se crea de verdad dentro de la sección de
// NEXORA a la que pertenece (una receta real en Alimentación, un registro
// real en Hábitos/Fitness/etc, un curso real en Aprendizaje...), igual que
// si el usuario lo hubiera creado él mismo a mano. Así "cumple lo que hace
// la web" en vez de quedar aislado en una lista aparte.
//
// Finanzas y "Otro" no tienen un contenedor de texto natural en sus tablas
// (transacciones son movimientos de dinero reales, no una guía), así que
// para esos dos el contenido se queda únicamente en "Mis compras".

const MODULE_ITEM_TYPES = new Set([
  'fitness', 'habitos', 'trabajo', 'hogar', 'relaciones',
  'viajes', 'vehiculos', 'mascotas', 'entretenimiento', 'objetivos',
]);

function truncate(text, max) {
  if (!text) return null;
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

async function unlockProductContent(userId, product) {
  const title = product.title;
  const body = product.content_body || '';

  if (product.type === 'nutricion') {
    await db.query(
      'INSERT INTO recipes (user_id, title, category, instructions) VALUES (?, ?, ?, ?)',
      [userId, title, 'Comprado en la tienda', body || null]
    );
    return;
  }

  if (product.type === 'estudios') {
    const course = await db.query(
      "INSERT INTO courses (user_id, title, category, status, progress_pct) VALUES (?, ?, 'Comprado en la tienda', 'activo', 0)",
      [userId, title]
    );
    if (body) {
      await db.query(
        'INSERT INTO learning_notes (user_id, course_id, title, body) VALUES (?, ?, ?, ?)',
        [userId, course.insertId, 'Contenido', truncate(body, 2000)]
      );
    }
    return;
  }

  if (product.type === 'salud') {
    await db.query(
      'INSERT INTO health_logs (user_id, log_date, notes) VALUES (?, CURDATE(), ?)',
      [userId, truncate(`${title}: ${body}`, 500)]
    );
    return;
  }

  if (MODULE_ITEM_TYPES.has(product.type)) {
    // Si el producto trae un horario estructurado (días + hora + ejercicios),
    // se crean eventos reales y recurrentes en el Calendario, con sus
    // recordatorios, en vez de una sola nota de texto.
    const created = await schedule.createRoutineEvents(userId, product);
    if (created > 0) return;

    await db.query(
      "INSERT INTO module_items (user_id, module, title, item_date, notes) VALUES (?, ?, ?, CURDATE(), ?)",
      [userId, product.type, title, truncate(body, 500)]
    );
    return;
  }

  // finanzas y otro: sin contenedor natural, se queda solo en "Mis compras".
}

// Registra la compra (una vez, aunque se llame varias veces: por el retorno
// del checkout y por el webhook) y, solo la primera vez, crea el contenido
// real en su sección.
async function grantPurchase(userId, product, orderId) {
  const result = await db.query(
    'INSERT IGNORE INTO purchases (user_id, product_id, order_id) VALUES (?, ?, ?)',
    [userId, product.id, orderId || null]
  );
  if (result.affectedRows > 0) {
    await unlockProductContent(userId, product);
  }
  return result.affectedRows > 0;
}

module.exports = { unlockProductContent, grantPurchase };
