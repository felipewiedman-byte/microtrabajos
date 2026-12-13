-- Evidencia de proceso (stems, sesiones, bocetos...) y registro de divulgación (dónde y cuándo se publicó la obra).
-- Cada uno queda sellado como un registro del libro (registration_id); aquí va el detalle.
CREATE TABLE IF NOT EXISTS work_process (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_id         BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  registration_id BIGINT UNSIGNED NOT NULL,
  kind            VARCHAR(20) NOT NULL,
  note            VARCHAR(500) NULL,
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
  UNIQUE KEY uq_proc_reg (registration_id), INDEX (work_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS work_disclosures (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_id         BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  registration_id BIGINT UNSIGNED NOT NULL,
  platform        VARCHAR(80) NOT NULL,
  url             VARCHAR(500) NULL,
  published_on    DATE NULL,
  note            VARCHAR(500) NULL,
  body            TEXT NOT NULL,
  created_at      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
  INDEX (work_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
