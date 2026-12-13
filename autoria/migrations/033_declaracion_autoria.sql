-- Declaración de autoría sellada: el titular declara por escrito, con fecha, quién es el autor y quiénes participaron.
-- El texto completo se registra en el libro (registration_id) con sus sellos; aquí queda el detalle de la declaración.
CREATE TABLE IF NOT EXISTS author_declarations (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_id         BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  registration_id BIGINT UNSIGNED NOT NULL,
  text_hash       CHAR(64) NOT NULL,
  body            MEDIUMTEXT NOT NULL,
  decl_ver        VARCHAR(20) NULL,
  ip              VARCHAR(45) NULL,
  ua              VARCHAR(255) NULL,
  signed_at       DATETIME(3) NOT NULL,
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
  INDEX (work_id), INDEX (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
