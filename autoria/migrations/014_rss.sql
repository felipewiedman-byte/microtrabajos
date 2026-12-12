-- Registro automático desde un feed RSS (SoundCloud, podcasts...): plan, feeds del usuario y episodios ya vistos
ALTER TABLE plans ADD COLUMN rss TINYINT(1) NOT NULL DEFAULT 0;
UPDATE plans SET rss=1 WHERE id IN ('pro','estudio');
CREATE TABLE IF NOT EXISTS rss_feeds (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT UNSIGNED NOT NULL,
  url         VARCHAR(600) NOT NULL,
  title       VARCHAR(200) NULL,
  work_type   VARCHAR(20) NOT NULL DEFAULT 'musica',
  author_role VARCHAR(80) NULL,
  active      TINYINT(1) NOT NULL DEFAULT 1,
  decl_ver    VARCHAR(20) NULL,
  decl_ip     VARCHAR(45) NULL,
  last_check  DATETIME NULL,
  last_status VARCHAR(200) NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_rf_user (user_id), INDEX idx_rf_check (active, last_check)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS rss_items (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  feed_id    BIGINT UNSIGNED NOT NULL,
  guid_hash  CHAR(40) NOT NULL,
  title      VARCHAR(300) NULL,
  media_url  VARCHAR(900) NULL,
  descr      TEXT NULL,
  status     ENUM('pendiente','registrado','omitido','error') NOT NULL DEFAULT 'pendiente',
  detail     VARCHAR(200) NULL,
  work_id    BIGINT UNSIGNED NULL,
  tries      INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ri (feed_id, guid_hash), INDEX idx_ri_status (status, feed_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
