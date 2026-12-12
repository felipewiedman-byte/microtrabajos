-- Autoría · esquema MySQL 8 (utf8mb4)
CREATE TABLE IF NOT EXISTS users (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL UNIQUE,
  name          VARCHAR(120) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  created_at    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS works (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT UNSIGNED NOT NULL,
  title       VARCHAR(200) NOT NULL,
  type        ENUM('musica','imagen','texto','video','software','otro') NOT NULL DEFAULT 'otro',
  description TEXT NULL,
  created_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS work_files (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_id    BIGINT UNSIGNED NOT NULL,
  filename   VARCHAR(255) NOT NULL,
  mime       VARCHAR(120) NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  sha256     CHAR(64) NOT NULL,
  stored_as  VARCHAR(255) NULL,           -- clave del objeto en R2; NULL = solo se guardó el hash
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  INDEX (sha256)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Libro de registros encadenado: entry_hash = SHA256(prev_hash|file_hash|user_id|registered_at)
CREATE TABLE IF NOT EXISTS registrations (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code          CHAR(16) NOT NULL UNIQUE,  -- código público del certificado
  work_id       BIGINT UNSIGNED NOT NULL,
  file_id       BIGINT UNSIGNED NOT NULL,
  user_id       BIGINT UNSIGNED NOT NULL,
  file_hash     CHAR(64) NOT NULL,
  prev_hash     CHAR(64) NOT NULL,
  entry_hash    CHAR(64) NOT NULL,
  registered_at DATETIME(3) NOT NULL,      -- UTC
  anchor_status ENUM('pendiente','anclado') NOT NULL DEFAULT 'pendiente',
  anchor_ref    VARCHAR(255) NULL,         -- id de tx / recibo OpenTimestamps / TSA
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (file_id) REFERENCES work_files(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX (file_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS licenses (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_id    BIGINT UNSIGNED NOT NULL,
  kind       ENUM('todos-los-derechos','cc-by','cc-by-sa','cc-by-nc','cc-by-nd','cc0','comercial') NOT NULL,
  price_cents INT UNSIGNED NULL,
  currency   CHAR(3) NULL,
  terms      TEXT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NULL,
  action     VARCHAR(60) NOT NULL,
  detail     VARCHAR(255) NULL,
  ip         VARCHAR(45) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
