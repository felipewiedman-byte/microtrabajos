-- Límites del registro desde RSS por plan: cuántos feeds y cuántas canciones del catálogo anterior se importan (NULL = sin tope)
ALTER TABLE plans ADD COLUMN rss_feeds INT NOT NULL DEFAULT 0;
ALTER TABLE plans ADD COLUMN rss_catalogo INT NULL;
UPDATE plans SET rss_feeds=1, rss_catalogo=20 WHERE id='pro';
UPDATE plans SET rss_feeds=3, rss_catalogo=100 WHERE id='estudio';
