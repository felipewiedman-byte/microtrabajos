-- Bitácora de creación: entradas con fecha del servidor, encadenadas entre sí; al "sellar" se registra la bitácora completa en el libro
CREATE TABLE IF NOT EXISTS work_log (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_id        BIGINT UNSIGNED NOT NULL,
  user_id        BIGINT UNSIGNED NOT NULL,
  seq            INT NOT NULL,
  kind           ENUM('prompt','respuesta','edicion','nota') NOT NULL,
  tool           VARCHAR(80) NULL,
  body           TEXT NOT NULL,
  at_iso         CHAR(24) NOT NULL,
  prev_hash      CHAR(64) NOT NULL,
  entry_hash     CHAR(64) NOT NULL,
  sealed_reg_id  BIGINT UNSIGNED NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_wl (work_id, seq), INDEX idx_wl_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
