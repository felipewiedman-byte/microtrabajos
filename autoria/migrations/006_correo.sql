-- Verificación de correo, recuperación de contraseña y sesiones persistentes
ALTER TABLE users ADD COLUMN email_verified_at DATETIME NULL;
UPDATE users SET email_verified_at = UTC_TIMESTAMP() WHERE email_verified_at IS NULL;
CREATE TABLE IF NOT EXISTS auth_tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  kind VARCHAR(10) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY (token_hash),
  KEY (user_id, kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS sessions (
  sid VARCHAR(64) NOT NULL PRIMARY KEY,
  data MEDIUMTEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  KEY (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
