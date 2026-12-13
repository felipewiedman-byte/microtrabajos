-- Huella acústica (Chromaprint): detecta la misma grabación aunque cambie el formato, el volumen o se recorte.
-- Solo se guarda la huella (números), nunca el audio. Se compara contra el catálogo de todos los usuarios, sin revelar datos.
CREATE TABLE IF NOT EXISTS audio_fp (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  work_id         BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  seconds         INT NOT NULL DEFAULT 0,
  fp              MEDIUMBLOB NOT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_afp_reg (registration_id), INDEX idx_afp_user (user_id), INDEX idx_afp_work (work_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS audio_fp_keys (
  fp_id BIGINT UNSIGNED NOT NULL,
  k     INT UNSIGNED NOT NULL,
  pos   SMALLINT UNSIGNED NOT NULL,
  INDEX idx_afk_k (k), INDEX idx_afk_fp (fp_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS audio_matches (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fp_id          BIGINT UNSIGNED NOT NULL,          -- el registro nuevo
  other_fp_id    BIGINT UNSIGNED NOT NULL,          -- el registro anterior
  work_id        BIGINT UNSIGNED NOT NULL,
  other_work_id  BIGINT UNSIGNED NOT NULL,
  user_id        BIGINT UNSIGNED NOT NULL,
  other_user_id  BIGINT UNSIGNED NOT NULL,
  similarity     DECIMAL(4,3) NOT NULL,
  seconds        INT NOT NULL DEFAULT 0,
  owner_status   ENUM('pendiente','permitido','ignorado') NOT NULL DEFAULT 'pendiente',   -- decisión del titular anterior sobre ser contactado
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_am (fp_id, other_fp_id), INDEX idx_am_other (other_user_id, owner_status), INDEX idx_am_user (user_id), INDEX idx_am_work (work_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
