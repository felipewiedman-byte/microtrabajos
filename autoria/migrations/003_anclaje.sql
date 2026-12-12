-- Sello externo (OpenTimestamps), declaración de IA, versiones, claves de API
ALTER TABLE registrations
  ADD COLUMN ots LONGBLOB NULL,
  ADD COLUMN anchor_at DATETIME NULL,
  ADD COLUMN anchor_tries INT UNSIGNED NOT NULL DEFAULT 0;
ALTER TABLE works
  ADD COLUMN ai_use ENUM('ninguno','asistido','generado') NOT NULL DEFAULT 'ninguno',
  ADD COLUMN ai_note VARCHAR(500) NULL;
CREATE TABLE api_keys (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  prefix CHAR(8) NOT NULL,
  key_hash CHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used DATETIME NULL,
  revoked TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE works MODIFY type ENUM('musica','letra','libro','texto','imagen','logo','foto','diseno','video','guion','software','web','otro') NOT NULL DEFAULT 'otro';
