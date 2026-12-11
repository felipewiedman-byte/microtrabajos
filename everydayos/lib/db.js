const mysql = require('mysql2/promise');

let pool;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'everydayos',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'everydayos',
      waitForConnections: true,
      connectionLimit: 10,
      dateStrings: true,
    });
  }
  return pool;
}

async function query(sql, params) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

// Ejecuta fn(q) dentro de UNA transacción: q(sql, params) usa la misma conexión.
// Si fn lanza un error se hace ROLLBACK (nada queda a medias); si termina, COMMIT.
async function transaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const q = async (sql, params) => { const [rows] = await conn.execute(sql, params); return rows; };
    const out = await fn(q);
    await conn.commit();
    return out;
  } catch (err) {
    try { await conn.rollback(); } catch { /* la conexión ya se perdió */ }
    throw err;
  } finally {
    conn.release();
  }
}

async function ping() {
  await query('SELECT 1');
}

// Migraciones aditivas: cada sentencia es CREATE TABLE IF NOT EXISTS,
// así que correrlas en cada arranque es seguro e idempotente. Nunca
// contienen DROP ni ALTER destructivo, y nunca tocan tablas existentes.
const MIGRATIONS = [
  // ---------- Escritos (documentos y hojas livianos) ----------
  `CREATE TABLE IF NOT EXISTS writings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    kind VARCHAR(10) NOT NULL DEFAULT 'doc',
    title VARCHAR(120) NOT NULL,
    bytes INT NOT NULL DEFAULT 0,
    r2_key VARCHAR(200) NULL,
    body MEDIUMBLOB NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_writings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_writings_user (user_id, updated_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  // ---------- Alimentación ----------
  `CREATE TABLE IF NOT EXISTS recipes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(80) NULL,
    image_url VARCHAR(500) NULL,
    prep_minutes INT NULL,
    servings INT NULL,
    instructions TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_recipes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_recipes_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ingredients (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(160) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ingredients_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY uq_ingredient_user_name (user_id, name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS recipe_ingredients (
    id INT AUTO_INCREMENT PRIMARY KEY,
    recipe_id INT NOT NULL,
    ingredient_id INT NOT NULL,
    quantity VARCHAR(60) NULL,
    CONSTRAINT fk_ri_recipe FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE,
    CONSTRAINT fk_ri_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE,
    INDEX idx_ri_recipe (recipe_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS meal_plan_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    week_start DATE NOT NULL,
    day_of_week TINYINT NOT NULL,
    meal_type ENUM('desayuno','almuerzo','cena','merienda') NOT NULL,
    recipe_id INT NULL,
    title VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_mpi_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_mpi_recipe FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE SET NULL,
    INDEX idx_mpi_user_week (user_id, week_start)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS shopping_lists (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_sl_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS shopping_list_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    shopping_list_id INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    quantity VARCHAR(60) NULL,
    is_checked TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sli_list FOREIGN KEY (shopping_list_id) REFERENCES shopping_lists(id) ON DELETE CASCADE,
    INDEX idx_sli_list (shopping_list_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS meal_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    log_date DATE NOT NULL,
    meal_type ENUM('desayuno','almuerzo','cena','merienda') NOT NULL,
    title VARCHAR(255) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_meal_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_meal_logs_user_date (user_id, log_date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ---------- Aprendizaje ----------
  `CREATE TABLE IF NOT EXISTS courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(80) NULL,
    status ENUM('activo','pausado','completado') NOT NULL DEFAULT 'activo',
    progress_pct TINYINT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_courses_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_courses_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS lessons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    is_done TINYINT(1) NOT NULL DEFAULT 0,
    order_index INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_lessons_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    INDEX idx_lessons_course (course_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS study_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    course_id INT NULL,
    session_date DATE NOT NULL,
    minutes INT NOT NULL,
    notes VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_study_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_study_sessions_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
    INDEX idx_study_sessions_user_date (user_id, session_date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS learning_notes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    course_id INT NULL,
    title VARCHAR(255) NOT NULL,
    body VARCHAR(2000) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_learning_notes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_learning_notes_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
    INDEX idx_learning_notes_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS learning_materials (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    course_id INT NULL,
    title VARCHAR(255) NOT NULL,
    url VARCHAR(500) NULL,
    type VARCHAR(40) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_learning_materials_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_learning_materials_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
    INDEX idx_learning_materials_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ---------- Documentos ----------
  `CREATE TABLE IF NOT EXISTS doc_folders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(160) NOT NULL,
    parent_id INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_doc_folders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_doc_folders_parent FOREIGN KEY (parent_id) REFERENCES doc_folders(id) ON DELETE CASCADE,
    INDEX idx_doc_folders_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    folder_id INT NULL,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(80) NULL,
    file_url VARCHAR(500) NULL,
    is_favorite TINYINT(1) NOT NULL DEFAULT 0,
    expires_at DATE NULL,
    notes VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_documents_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_documents_folder FOREIGN KEY (folder_id) REFERENCES doc_folders(id) ON DELETE SET NULL,
    INDEX idx_documents_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ---------- Aprendizaje: objetivos independientes ----------
  `CREATE TABLE IF NOT EXISTS learning_goals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    course_id INT NULL,
    title VARCHAR(255) NOT NULL,
    description VARCHAR(1000) NULL,
    start_date DATE NULL,
    due_date DATE NULL,
    progress_pct TINYINT NOT NULL DEFAULT 0,
    status ENUM('activo','pausado','completado') NOT NULL DEFAULT 'activo',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_learning_goals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_learning_goals_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
    INDEX idx_learning_goals_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ---------- Panel de administración: admins, ajustes del sitio, tienda ----------
  `CREATE TABLE IF NOT EXISTS admins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS site_settings (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value TEXT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    type VARCHAR(40) NOT NULL DEFAULT 'otro',
    title VARCHAR(255) NOT NULL,
    description VARCHAR(2000) NULL,
    content_body TEXT NULL,
    image_url VARCHAR(500) NULL,
    price_cents INT NOT NULL DEFAULT 0,
    currency VARCHAR(10) NOT NULL DEFAULT 'COP',
    is_free TINYINT(1) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'activo',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    product_id INT NOT NULL,
    provider VARCHAR(30) NOT NULL,
    provider_ref VARCHAR(255) NULL,
    amount_cents INT NOT NULL DEFAULT 0,
    currency VARCHAR(10) NOT NULL DEFAULT 'COP',
    status VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    paid_at DATETIME NULL,
    CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_orders_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    INDEX idx_orders_user (user_id),
    INDEX idx_orders_provider_ref (provider_ref)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS purchases (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    product_id INT NOT NULL,
    order_id INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_purchases_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_purchases_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE KEY uq_user_product (user_id, product_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    endpoint VARCHAR(500) NOT NULL,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_push_subs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY uq_push_endpoint (endpoint)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS reminders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    event_id INT NULL,
    title VARCHAR(255) NOT NULL,
    remind_at DATETIME NOT NULL,
    channel VARCHAR(20) NOT NULL DEFAULT 'push',
    sent TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_reminders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_reminders_due (sent, remind_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS dues (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(160) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'Otro',
    amount DECIMAL(12,2) NULL,
    due_date DATE NOT NULL,
    recurrence VARCHAR(10) NOT NULL DEFAULT 'none',
    pay_url VARCHAR(500) NULL,
    notes VARCHAR(255) NULL,
    remind_days TINYINT NOT NULL DEFAULT 3,
    notify_email TINYINT(1) NOT NULL DEFAULT 0,
    auto_expense TINYINT(1) NOT NULL DEFAULT 0,
    is_paid TINYINT(1) NOT NULL DEFAULT 0,
    paid_at DATE NULL,
    reminded_for DATE NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_dues_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_dues_user (user_id, is_paid, due_date),
    INDEX idx_dues_remind (is_paid, due_date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS user_prefs (
    user_id INT NOT NULL PRIMARY KEY,
    weekly_email TINYINT(1) NOT NULL DEFAULT 0,
    last_digest DATE NULL,
    email_dues TINYINT(1) NOT NULL DEFAULT 1,
    email_family TINYINT(1) NOT NULL DEFAULT 1,
    email_budget TINYINT(1) NOT NULL DEFAULT 1,
    email_savings TINYINT(1) NOT NULL DEFAULT 1,
    CONSTRAINT fk_user_prefs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,


  // Registro de acciones del panel admin (quién hizo qué y sobre qué): suspender, borrar, otorgar, reparar, borrar productos.
  `CREATE TABLE IF NOT EXISTS admin_audit (
    id INT AUTO_INCREMENT PRIMARY KEY,
    admin_id INT NULL,
    action VARCHAR(40) NOT NULL,
    target VARCHAR(120) NULL,
    detail VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_admin_audit_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS households (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    owner_id INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS household_members (
    user_id INT NOT NULL PRIMARY KEY,
    household_id INT NOT NULL,
    joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_hm_house (household_id),
    CONSTRAINT fk_hm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_hm_house FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS household_invites (
    code VARCHAR(12) NOT NULL PRIMARY KEY,
    household_id INT NOT NULL,
    expires_at DATETIME NOT NULL,
    CONSTRAINT fk_hi_house FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS household_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    household_id INT NOT NULL,
    kind VARCHAR(12) NOT NULL,
    title VARCHAR(160) NOT NULL,
    amount DECIMAL(14,2) NULL,
    due_date DATE NULL,
    item_date DATE NOT NULL,
    is_done TINYINT(1) NOT NULL DEFAULT 0,
    notified TINYINT(1) NOT NULL DEFAULT 0,
    reminded_for DATE NULL,
    created_by INT NOT NULL,
    done_by INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_hit_house (household_id, kind, is_done),
    CONSTRAINT fk_hit_house FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS budget_alerts (
    user_id INT NOT NULL,
    category VARCHAR(100) NOT NULL,
    month CHAR(7) NOT NULL,
    level SMALLINT NOT NULL,
    sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, category, month, level),
    CONSTRAINT fk_ba_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS savings_goals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(120) NOT NULL,
    target DECIMAL(14,2) NOT NULL,
    deadline DATE NULL,
    last_milestone SMALLINT NOT NULL DEFAULT 0,
    behind_month CHAR(7) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_sg_user (user_id),
    CONSTRAINT fk_sg_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS savings_deposits (
    id INT AUTO_INCREMENT PRIMARY KEY,
    goal_id INT NOT NULL,
    user_id INT NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    note VARCHAR(120) NULL,
    dep_date DATE NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_sd_goal (goal_id),
    INDEX idx_sd_user_date (user_id, dep_date),
    CONSTRAINT fk_sd_goal FOREIGN KEY (goal_id) REFERENCES savings_goals(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS coach_events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    pack_key VARCHAR(60) NOT NULL,
    kind VARCHAR(10) NOT NULL,
    day DATE NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_ce (user_id, pack_key, kind, day),
    INDEX idx_ce_pack (pack_key, kind, day),
    CONSTRAINT fk_ce_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS recurring_tx (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    type VARCHAR(10) NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    category VARCHAR(80) NOT NULL,
    description VARCHAR(255) NULL,
    day_of_month TINYINT NOT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    last_run DATE NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_rtx_user (user_id),
    INDEX idx_rtx_due (active, last_run),
    CONSTRAINT fk_rtx_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS user_plans (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    pack_key VARCHAR(60) NOT NULL,
    product_id INT NULL,
    title VARCHAR(160) NOT NULL,
    start_date DATE NOT NULL,
    params TEXT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'activo',
    goal_id INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_up_user_product (user_id, product_id),
    INDEX idx_up_user (user_id, status),
    CONSTRAINT fk_up_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS plan_checks (
    plan_id INT NOT NULL,
    day_idx SMALLINT NOT NULL,
    done_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ref_kind VARCHAR(12) NULL,
    ref_id INT NULL,
    PRIMARY KEY (plan_id, day_idx),
    CONSTRAINT fk_pc_plan FOREIGN KEY (plan_id) REFERENCES user_plans(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS course_modules (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    title VARCHAR(160) NOT NULL,
    position INT NOT NULL DEFAULT 0,
    INDEX idx_cm_product (product_id, position),
    CONSTRAINT fk_cm_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS course_lessons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    module_id INT NOT NULL,
    title VARCHAR(160) NOT NULL,
    kind VARCHAR(8) NOT NULL,
    video_id VARCHAR(20) NULL,
    file_key VARCHAR(80) NULL,
    file_name VARCHAR(200) NULL,
    body TEXT NULL,
    position INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_cl_module (module_id, position),
    INDEX idx_cl_product (product_id),
    CONSTRAINT fk_cl_module FOREIGN KEY (module_id) REFERENCES course_modules(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS course_certificates (
    code VARCHAR(20) NOT NULL PRIMARY KEY,
    user_id INT NOT NULL,
    product_id INT NOT NULL,
    issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_cc_user_product (user_id, product_id),
    CONSTRAINT fk_cc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS course_progress (
    user_id INT NOT NULL,
    lesson_id INT NOT NULL,
    done_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, lesson_id),
    CONSTRAINT fk_cp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_cp_lesson FOREIGN KEY (lesson_id) REFERENCES course_lessons(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS important_dates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(120) NOT NULL,
    kind VARCHAR(60) NOT NULL DEFAULT 'Otro',
    event_date DATE NOT NULL,
    yearly TINYINT(1) NOT NULL DEFAULT 0,
    remind_days TINYINT NOT NULL DEFAULT 3,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_idates_user (user_id),
    CONSTRAINT fk_idates_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS debts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(120) NOT NULL,
    creditor VARCHAR(120) NULL,
    kind VARCHAR(40) NOT NULL DEFAULT 'Otro',
    principal DECIMAL(14,2) NOT NULL,
    balance DECIMAL(14,2) NOT NULL,
    installment DECIMAL(14,2) NULL,
    rate DECIMAL(5,2) NULL,
    pay_day TINYINT NULL,
    reminded_month CHAR(7) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_debts_user (user_id),
    CONSTRAINT fk_debts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS debt_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    debt_id INT NOT NULL,
    user_id INT NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    note VARCHAR(120) NULL,
    pay_date DATE NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_dp_debt (debt_id),
    CONSTRAINT fk_dp_debt FOREIGN KEY (debt_id) REFERENCES debts(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS guide_progress (
    user_id INT NOT NULL,
    item_key VARCHAR(80) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, item_key),
    CONSTRAINT fk_guide_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS sessions (
    sid VARCHAR(128) NOT NULL PRIMARY KEY,
    data MEDIUMTEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    INDEX idx_sessions_expires (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

// Columnas nuevas sobre `documents` para carga real de archivos. Son
// aditivas (ADD COLUMN NULL, nunca DROP/ALTER destructivo) y cada una se
// agrega solo si no existe, para no fallar en una reejecución ni en
// versiones de MySQL que no soportan "ADD COLUMN IF NOT EXISTS".
const DOCUMENT_UPLOAD_COLUMNS = [
  { name: 'file_path', ddl: 'ADD COLUMN file_path VARCHAR(500) NULL' },
  { name: 'file_original_name', ddl: 'ADD COLUMN file_original_name VARCHAR(255) NULL' },
  { name: 'file_mime', ddl: 'ADD COLUMN file_mime VARCHAR(120) NULL' },
  { name: 'file_size', ddl: 'ADD COLUMN file_size INT NULL' },
];

// Columna aditiva para que el panel de administración pueda suspender el
// acceso de un usuario sin borrar su cuenta ni sus datos.
const USER_COLUMNS = [
  { name: 'is_suspended', ddl: "ADD COLUMN is_suspended TINYINT(1) NOT NULL DEFAULT 0" },
  { name: 'avatar_path', ddl: 'ADD COLUMN avatar_path VARCHAR(200) NULL' },
  { name: 'banner_path', ddl: 'ADD COLUMN banner_path VARCHAR(200) NULL' },
  { name: 'phone', ddl: 'ADD COLUMN phone VARCHAR(30) NULL' },
  { name: 'weight_kg', ddl: 'ADD COLUMN weight_kg DECIMAL(5,1) NULL' },
  { name: 'google_sub', ddl: 'ADD COLUMN google_sub VARCHAR(64) NULL' },
  { name: 'pro_until', ddl: 'ADD COLUMN pro_until DATETIME NULL' },
  { name: 'pro_notified', ddl: 'ADD COLUMN pro_notified DATETIME NULL' },
];

// Columna aditiva: define por día de la semana + hora + ejercicios una
// rutina comprable estructurada (en vez de un solo bloque de texto).
const PRODUCT_COLUMNS = [
  { name: 'schedule_json', ddl: 'ADD COLUMN schedule_json TEXT NULL' },
  { name: 'finance_amount_cents', ddl: 'ADD COLUMN finance_amount_cents INT NULL' },
  { name: 'pack_key', ddl: 'ADD COLUMN pack_key VARCHAR(60) NULL' },
  { name: 'pro_months', ddl: 'ADD COLUMN pro_months INT NULL' },
];

// Columnas agregadas después de crear la tabla: se añaden solas si faltan (migración aditiva).
const EXTRA_COLUMNS = [
  { table: 'user_plans', name: 'remind_time', ddl: 'ADD COLUMN remind_time CHAR(5) NULL' },
  { table: 'user_plans', name: 'last_remind', ddl: 'ADD COLUMN last_remind DATE NULL' },
  { table: 'user_prefs', name: 'email_dues', ddl: 'ADD COLUMN email_dues TINYINT(1) NOT NULL DEFAULT 1' },
  { table: 'user_prefs', name: 'email_family', ddl: 'ADD COLUMN email_family TINYINT(1) NOT NULL DEFAULT 1' },
  { table: 'user_prefs', name: 'email_savings', ddl: 'ADD COLUMN email_savings TINYINT(1) NOT NULL DEFAULT 1' },
  { table: 'user_prefs', name: 'email_budget', ddl: 'ADD COLUMN email_budget TINYINT(1) NOT NULL DEFAULT 1' },
  { table: 'user_prefs', name: 'email_plans', ddl: 'ADD COLUMN email_plans TINYINT(1) NOT NULL DEFAULT 1' },
  { table: 'user_prefs', name: 'last_plan_mail', ddl: 'ADD COLUMN last_plan_mail DATE NULL' },
  { table: 'user_prefs', name: 'email_coach', ddl: 'ADD COLUMN email_coach TINYINT(1) NOT NULL DEFAULT 1' },
  { table: 'user_prefs', name: 'last_coach_mail', ddl: 'ADD COLUMN last_coach_mail DATE NULL' },
  { table: 'meal_logs', name: 'kcal', ddl: 'ADD COLUMN kcal INT NULL' },
  { table: 'transactions', name: 'recurring_id', ddl: 'ADD COLUMN recurring_id INT NULL' },
  { table: 'household_items', name: 'notified', ddl: 'ADD COLUMN notified TINYINT(1) NOT NULL DEFAULT 0' },
  { table: 'household_items', name: 'reminded_for', ddl: 'ADD COLUMN reminded_for DATE NULL' },
  { table: 'sessions', name: 'user_id', ddl: 'ADD COLUMN user_id INT NULL' },
];

// Índices compuestos (user_id + fecha/estado): las consultas filtran por usuario
// y ordenan o filtran por fecha, así MySQL no recorre ni ordena todas las filas.
const INDEXES = [
  { table: 'users', name: 'idx_users_google_sub', cols: 'google_sub' },
  { table: 'tasks', name: 'idx_tasks_user_done_due', cols: 'user_id, is_done, due_date' },
  { table: 'events', name: 'idx_events_user_date', cols: 'user_id, event_date' },
  { table: 'transactions', name: 'idx_tx_user_date', cols: 'user_id, tx_date' },
  { table: 'transactions', name: 'idx_tx_user_type_date', cols: 'user_id, type, tx_date' },
  { table: 'transactions', name: 'idx_tx_recurring', cols: 'recurring_id, tx_date' },
  { table: 'health_logs', name: 'idx_health_user_date', cols: 'user_id, log_date' },
  { table: 'medical_appointments', name: 'idx_appt_user_date', cols: 'user_id, appt_date' },
  { table: 'module_items', name: 'idx_mi_user_module_date', cols: 'user_id, module, item_date' },
  { table: 'documents', name: 'idx_documents_user_folder', cols: 'user_id, folder_id' },
  { table: 'courses', name: 'idx_courses_user_created', cols: 'user_id, created_at' },
  { table: 'recipes', name: 'idx_recipes_user_created', cols: 'user_id, created_at' },
  { table: 'orders', name: 'idx_orders_user_status', cols: 'user_id, status' },
  { table: 'sessions', name: 'idx_sessions_user', cols: 'user_id' },
];

// Añade las columnas que falten en `table` (migración aditiva, idempotente).
async function addMissingColumns(conn, table, cols) {
  for (const col of cols) {
    const [rows] = await conn.query(
      'SELECT COUNT(*) AS c FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?',
      [table, col.name]
    );
    if (rows[0].c === 0) await conn.query(`ALTER TABLE ${table} ${col.ddl}`);
  }
}

async function addMissingIndexes(conn) {
  for (const ix of INDEXES) {
    try {
      const [rows] = await conn.query(
        'SELECT COUNT(*) AS c FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?',
        [ix.table, ix.name]
      );
      if (rows[0].c === 0) await conn.query(`ALTER TABLE ${ix.table} ADD INDEX ${ix.name} (${ix.cols})`);
    } catch (err) {
      // Un índice que no se puede crear (tabla o columna ausente) no debe impedir el arranque.
      console.warn(`[db] índice ${ix.name} omitido: ${err.message}`);
    }
  }
}

async function migrate() {
  const conn = await getPool().getConnection();
  try {
    for (const sql of MIGRATIONS) await conn.query(sql);
    await addMissingColumns(conn, 'users', USER_COLUMNS);
    await addMissingColumns(conn, 'documents', DOCUMENT_UPLOAD_COLUMNS);
    await addMissingColumns(conn, 'products', [{ name: 'is_course', ddl: 'ADD COLUMN is_course TINYINT(1) NOT NULL DEFAULT 0' }, { name: 'cert_on', ddl: 'ADD COLUMN cert_on TINYINT(1) NOT NULL DEFAULT 0' }]);
    for (const [table, cols] of Object.entries(EXTRA_COLUMNS.reduce((m, c) => ((m[c.table] = m[c.table] || []).push(c), m), {}))) {
      await addMissingColumns(conn, table, cols);
    }
    await addMissingColumns(conn, 'products', PRODUCT_COLUMNS);
    await addMissingColumns(conn, 'orders', [{ name: 'pro_granted', ddl: 'ADD COLUMN pro_granted TINYINT(1) NOT NULL DEFAULT 0' }]);
    await require('./pro').seedProducts(conn);
    await addMissingIndexes(conn);
  } finally {
    conn.release();
  }
}

module.exports = { getPool, query, transaction, ping, migrate };
