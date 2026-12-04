-- WATCHTOWER — esquema MySQL/MariaDB
-- Uso: mysql -u root -p < schema.sql
-- (o copia y pega estas sentencias dentro de phpMyAdmin / tu cliente MySQL)

CREATE DATABASE IF NOT EXISTS watchtower
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE watchtower;

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(190) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  plan          VARCHAR(40) NOT NULL DEFAULT 'free',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sources (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  user_id           INT NOT NULL,
  name              VARCHAR(190) NOT NULL,
  url               VARCHAR(2048) NOT NULL,
  type              ENUM('page','price','title') NOT NULL DEFAULT 'page',
  frequency_minutes INT NOT NULL DEFAULT 60,
  status            ENUM('active','paused','error') NOT NULL DEFAULT 'active',
  last_checked_at   DATETIME NULL,
  last_error        VARCHAR(500) NULL,
  last_value        VARCHAR(500) NULL,
  last_label        VARCHAR(500) NULL,
  target_price      DECIMAL(12,2) NULL,
  consecutive_errors INT NOT NULL DEFAULT 0,
  auto_pause_after  INT NULL,
  min_change_pct    DECIMAL(6,2) NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sources_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sources_user (user_id),
  INDEX idx_sources_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS price_history (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  source_id  INT NOT NULL,
  user_id    INT NOT NULL,
  price      DECIMAL(12,2) NOT NULL,
  checked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_price_history_source FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE,
  CONSTRAINT fk_price_history_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_price_history_source (source_id, checked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Si ya tenías la base de datos creada antes de este cambio, ejecuta esto una vez:
-- ALTER TABLE sources ADD COLUMN target_price DECIMAL(12,2) NULL;

-- Automatizaciones: reglas reales que el motor de revisión aplica por fuente.
-- Si ya tenías la base de datos creada, ejecuta esto una vez:
-- ALTER TABLE sources ADD COLUMN consecutive_errors INT NOT NULL DEFAULT 0;
-- ALTER TABLE sources ADD COLUMN auto_pause_after INT NULL;
-- ALTER TABLE sources ADD COLUMN min_change_pct DECIMAL(6,2) NULL;

CREATE TABLE IF NOT EXISTS events (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  source_id  INT NOT NULL,
  user_id    INT NOT NULL,
  type       ENUM('change','error') NOT NULL,
  message    VARCHAR(1000) NOT NULL,
  old_value  VARCHAR(500) NULL,
  new_value  VARCHAR(500) NULL,
  is_read    TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_events_source FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE,
  CONSTRAINT fk_events_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_events_user (user_id),
  INDEX idx_events_source (source_id),
  INDEX idx_events_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
