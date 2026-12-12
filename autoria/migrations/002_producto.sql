-- Planes, ajustes editables, pagos, colecciones, coautores
CREATE TABLE plans (
  id            VARCHAR(20) PRIMARY KEY,
  name          VARCHAR(60) NOT NULL,
  tagline       VARCHAR(200) NULL,
  price         INT UNSIGNED NOT NULL DEFAULT 0,          -- COP por 30 días
  price_usd     DECIMAL(8,2) NOT NULL DEFAULT 0,          -- PayPal no admite COP
  registros_mes INT UNSIGNED NULL,                        -- NULL = ilimitados
  storage_mb    INT UNSIGNED NOT NULL DEFAULT 0,          -- 0 = sin copias en la nube
  max_file_mb   INT UNSIGNED NOT NULL DEFAULT 0,
  coautores     TINYINT(1) NOT NULL DEFAULT 0,
  licencias     TINYINT(1) NOT NULL DEFAULT 0,
  api           TINYINT(1) NOT NULL DEFAULT 0,
  highlight     TINYINT(1) NOT NULL DEFAULT 0,
  active        TINYINT(1) NOT NULL DEFAULT 1,
  sort          INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO plans (id,name,tagline,price,price_usd,registros_mes,storage_mb,max_file_mb,coautores,licencias,api,highlight,sort) VALUES
('gratis','Gratis','Para probar y registrar lo esencial',0,0,5,0,0,0,0,0,0,1),
('creador','Creador','Para artistas y diseñadores independientes',19900,5,50,5120,500,1,1,0,1,2),
('pro','Pro','Para sellos, productores y agencias',49900,12,300,51200,2048,1,1,1,0,3),
('estudio','Estudio','Para catálogos grandes',129900,32,NULL,512000,2048,1,1,1,0,4);

ALTER TABLE users
  ADD COLUMN plan_id    VARCHAR(20) NOT NULL DEFAULT 'gratis',
  ADD COLUMN plan_until DATETIME NULL,
  ADD COLUMN is_admin   TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN disabled   TINYINT(1) NOT NULL DEFAULT 0,
  ADD CONSTRAINT fk_user_plan FOREIGN KEY (plan_id) REFERENCES plans(id);

CREATE TABLE settings (
  k VARCHAR(60) PRIMARY KEY,
  v MEDIUMTEXT NULL,
  is_secret TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE payments (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      BIGINT UNSIGNED NOT NULL,
  plan_id      VARCHAR(20) NOT NULL,
  provider     ENUM('mercadopago','paypal') NOT NULL,
  provider_ref VARCHAR(120) NULL,
  status       ENUM('pendiente','aprobado','rechazado') NOT NULL DEFAULT 'pendiente',
  amount       DECIMAL(12,2) NOT NULL,
  currency     CHAR(3) NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at      DATETIME NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (plan_id) REFERENCES plans(id),
  INDEX (provider, provider_ref)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE collections (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE coauthors (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(60) NULL,
  percent DECIMAL(5,2) NOT NULL,
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  INDEX (work_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE works
  ADD COLUMN tags VARCHAR(255) NULL,
  ADD COLUMN collection_id BIGINT UNSIGNED NULL,
  ADD CONSTRAINT fk_work_col FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE SET NULL,
  MODIFY type ENUM('musica','letra','libro','texto','imagen','logo','foto','diseno','video','guion','software','otro') NOT NULL DEFAULT 'otro';

ALTER TABLE licenses ADD UNIQUE KEY uq_license_work (work_id);
