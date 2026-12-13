-- Obras públicas: cada obra decide si su certificado puede aparecer en Google; la cuenta decide cómo nacen las nuevas.
ALTER TABLE works ADD COLUMN is_public TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN pub_default TINYINT(1) NOT NULL DEFAULT 0;
CREATE INDEX idx_works_public ON works (is_public, user_id);
