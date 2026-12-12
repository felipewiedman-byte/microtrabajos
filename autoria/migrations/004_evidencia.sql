-- Evidencia adicional: sello de tiempo RFC 3161 (autoridad externa) y declaración de autoría
ALTER TABLE registrations
  ADD COLUMN tsr LONGBLOB NULL,
  ADD COLUMN tsa_name VARCHAR(80) NULL,
  ADD COLUMN tsa_time DATETIME NULL,
  ADD COLUMN tsa_tries INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN decl_ver VARCHAR(20) NULL,
  ADD COLUMN decl_ip VARCHAR(45) NULL,
  ADD COLUMN decl_ua VARCHAR(255) NULL;
