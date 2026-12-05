-- EVERYDAY OS — esquema MySQL/MariaDB
-- Uso: mysql -u root -p < schema.sql

CREATE DATABASE IF NOT EXISTS everydayos
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE everydayos;

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(190) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  plan          VARCHAR(40) NOT NULL DEFAULT 'free',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 09. Tareas y productividad
CREATE TABLE IF NOT EXISTS tasks (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  title       VARCHAR(255) NOT NULL,
  notes       VARCHAR(1000) NULL,
  due_date    DATE NULL,
  priority    ENUM('baja','media','alta') NOT NULL DEFAULT 'media',
  area        VARCHAR(80) NULL,
  is_done     TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tasks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_tasks_user (user_id),
  INDEX idx_tasks_due (due_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 08. Calendario universal
CREATE TABLE IF NOT EXISTS events (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  title       VARCHAR(255) NOT NULL,
  event_date  DATE NOT NULL,
  event_time  TIME NULL,
  category    VARCHAR(80) NULL,
  notes       VARCHAR(1000) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_events_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_events_user (user_id),
  INDEX idx_events_date (event_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 07. Finanzas personales
CREATE TABLE IF NOT EXISTS transactions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  type        ENUM('ingreso','gasto') NOT NULL,
  amount      DECIMAL(12,2) NOT NULL,
  category    VARCHAR(80) NOT NULL,
  description VARCHAR(255) NULL,
  tx_date     DATE NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_transactions_user (user_id),
  INDEX idx_transactions_date (tx_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS budgets (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  category    VARCHAR(80) NOT NULL,
  monthly_limit DECIMAL(12,2) NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_budgets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_budget_user_category (user_id, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 02. Salud y bienestar
CREATE TABLE IF NOT EXISTS health_logs (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  log_date    DATE NOT NULL,
  weight_kg   DECIMAL(5,2) NULL,
  sleep_hours DECIMAL(4,2) NULL,
  mood        ENUM('mal','regular','bien','excelente') NULL,
  notes       VARCHAR(500) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_health_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_health_logs_user (user_id),
  INDEX idx_health_logs_date (log_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS medical_appointments (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  title       VARCHAR(255) NOT NULL,
  specialty   VARCHAR(120) NULL,
  appt_date   DATE NOT NULL,
  appt_time   TIME NULL,
  notes       VARCHAR(500) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_medical_appointments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_medical_appointments_user (user_id),
  INDEX idx_medical_appointments_date (appt_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 03-18. Módulos genéricos (Fitness, Hogar, Relaciones, Viajes, Vehículos,
-- Mascotas, Entretenimiento, Objetivos): una tabla compartida, una fila por
-- registro, filtrada por `module`. Hábitos y Trabajo (Proyectos) tienen
-- además su propia vista dedicada, aunque siguen almacenando en esta
-- tabla. Alimentación, Aprendizaje y Documentos NO usan esta tabla: tienen
-- sus propias tablas normalizadas, creadas y mantenidas automáticamente al
-- iniciar el servidor por `lib/db.js::migrate()` (ver ese archivo para su
-- definición exacta: recipes, ingredients, recipe_ingredients,
-- meal_plan_items, shopping_lists, shopping_list_items, meal_logs, courses,
-- lessons, study_sessions, learning_notes, learning_materials, doc_folders,
-- documents).
CREATE TABLE IF NOT EXISTS module_items (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NOT NULL,
  module       VARCHAR(30) NOT NULL,
  title        VARCHAR(255) NOT NULL,
  category     VARCHAR(120) NULL,
  item_date    DATE NULL,
  number_value DECIMAL(12,2) NULL,
  status       VARCHAR(40) NULL,
  notes        VARCHAR(500) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_module_items_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_module_items_user_module (user_id, module),
  INDEX idx_module_items_date (item_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
