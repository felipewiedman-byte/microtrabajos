-- Beneficios concedidos desde Wiedman Records (plan Artista Plus: registro de obras incluido).
-- Si la persona aún no tiene cuenta en Autoría (o su correo no está verificado), el beneficio queda pendiente
-- y se aplica cuando verifica su correo. (origen, ref) es único: repetir el aviso nunca suma días dos veces.
CREATE TABLE IF NOT EXISTS beneficios (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL,
  plan_id       VARCHAR(30)  NOT NULL,
  dias          INT NOT NULL,
  origen        VARCHAR(30)  NOT NULL,
  ref           VARCHAR(80)  NOT NULL,
  nota          VARCHAR(120) NULL,
  user_id       BIGINT UNSIGNED NULL,
  aplicado_at   DATETIME NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_benef (origen, ref),
  INDEX (email, aplicado_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
