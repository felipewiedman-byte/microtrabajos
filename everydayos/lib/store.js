const db = require('./db');
const schedule = require('./schedule');

// Al comprar/agregar un producto de la tienda, además de quedar listado en
// "Mis compras", su contenido se crea de verdad dentro de la sección de
// NEXORA a la que pertenece (una receta real en Alimentación, un registro
// real en Hábitos/Fitness/etc, un curso real en Aprendizaje...), igual que
// si el usuario lo hubiera creado él mismo a mano. Así "cumple lo que hace
// la web" en vez de quedar aislado en una lista aparte.
//
// Finanzas crea una meta real en Presupuestos (no una transacción falsa,
// porque el usuario registra sus propios ingresos/gastos a mano). "Otro"
// no tiene un contenedor natural, así que su contenido se queda
// únicamente en "Mis compras".

const MODULE_ITEM_TYPES = new Set([
  'fitness', 'habitos', 'trabajo', 'hogar',
  'viajes', 'objetivos',
]);

function truncate(text, max) {
  if (!text) return null;
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

async function unlockProductContent(userId, product, q = db.query) {
  const title = product.title;
  const body = product.content_body || '';

  // Plan guiado: se activa solo en la sección correspondiente (ver lib/plans.js).
  if (product.pack_key) {
    const planId = await require('./plans').activate(userId, product, require('./dues').localToday(), q);
    if (planId) return;
  }

  if (product.type === 'nutricion') {
    await q(
      'INSERT INTO recipes (user_id, title, category, instructions) VALUES (?, ?, ?, ?)',
      [userId, title, 'Comprado en la tienda', body || null]
    );
    return;
  }

  if (product.is_course) return; // los cursos con lecciones se ven en /cursos/:id, no se copian a Aprendizaje

  if (product.type === 'estudios') {
    const course = await q(
      "INSERT INTO courses (user_id, title, category, status, progress_pct) VALUES (?, ?, 'Comprado en la tienda', 'activo', 0)",
      [userId, title]
    );
    if (body) {
      await q(
        'INSERT INTO learning_notes (user_id, course_id, title, body) VALUES (?, ?, ?, ?)',
        [userId, course.insertId, 'Contenido', truncate(body, 2000)]
      );
    }
    return;
  }

  if (product.type === 'salud') {
    // Si trae horario (ej. citas/medicamentos con hora), se crean eventos
    // reales y recurrentes en el Calendario, igual que Fitness/Hábitos.
    const created = await schedule.createRoutineEvents(userId, product, 8, q);
    if (created > 0) return;

    await q(
      'INSERT INTO health_logs (user_id, log_date, notes) VALUES (?, CURDATE(), ?)',
      [userId, truncate(`${title}: ${body}`, 500)]
    );
    return;
  }

  if (product.type === 'finanzas') {
    // Un plan/estrategia de ahorro comprado crea una meta real en
    // Presupuestos (el módulo donde el usuario ya administra sus propios
    // ingresos y gastos), con el monto sugerido del producto. El contenido
    // del plan (la guía/estrategia en sí) sigue disponible en "Mis compras".
    if (product.finance_amount_cents != null) {
      const monthlyLimit = (product.finance_amount_cents / 100).toFixed(2);
      await q(
        'INSERT INTO budgets (user_id, category, monthly_limit) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE monthly_limit = VALUES(monthly_limit)',
        [userId, truncate(title, 80), monthlyLimit]
      );
    }
    return;
  }

  if (MODULE_ITEM_TYPES.has(product.type)) {
    // Si el producto trae un horario estructurado (días + hora + ejercicios),
    // se crean eventos reales y recurrentes en el Calendario, con sus
    // recordatorios, en vez de una sola nota de texto.
    // Además, SIEMPRE se registra el ítem en su propia sección (Fitness,
    // Hogar...), para que aparezca ahí y no solo en el Calendario.
    await schedule.createRoutineEvents(userId, product, 8, q);

    // Trabajo: además queda como tarea real en "Mi día" para no olvidarla.
    if (product.type === 'trabajo') {
      await q("INSERT INTO tasks (user_id, title, notes, area) VALUES (?, ?, ?, 'Proyectos')", [userId, truncate(title, 255), truncate(body, 1000)]);
    }

    await q(
      "INSERT INTO module_items (user_id, module, title, item_date, notes) VALUES (?, ?, ?, CURDATE(), ?)",
      [userId, product.type, title, truncate(body, 500)]
    );
    return;
  }

  // "otro": sin contenedor natural, se queda solo en "Mis compras".
}

// Registra la compra (una vez, aunque se llame varias veces: por el retorno
// del checkout y por el webhook) y, solo la primera vez, crea el contenido
// real en su sección.
async function grantPurchase(userId, product, orderId, q) {
  // Life Pro suma tiempo de acceso (una sola vez por orden) en vez de registrar una compra única.
  if (product.type === 'pro') return orderId ? require('./pro').grantFromOrder({ id: orderId, user_id: userId }, product, q || db.query) : false;
  const run = async (qq) => {
    const result = await qq(
      'INSERT IGNORE INTO purchases (user_id, product_id, order_id) VALUES (?, ?, ?)',
      [userId, product.id, orderId || null]
    );
    if (result.affectedRows > 0) await unlockProductContent(userId, product, qq);
    return result.affectedRows > 0;
  };
  // Compra + contenido en UNA transacción (o dentro de la que ya está abierta): si algo falla, no queda una compra sin su contenido.
  return q ? run(q) : db.transaction(run);
}

module.exports = { unlockProductContent, grantPurchase, MODULE_ITEM_TYPES, truncate };
