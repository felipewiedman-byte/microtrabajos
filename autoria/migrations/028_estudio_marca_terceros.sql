-- Funciones de Estudio: registrar a nombre de artistas, marca del sello en el certificado y reporte exportable.
-- Más ajustes de la escalera de planes (precios sin cambios). Cada ajuste solo se aplica si el valor sigue siendo el original.
ALTER TABLE plans ADD COLUMN terceros TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE plans ADD COLUMN marca TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE plans ADD COLUMN reporte TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN brand_name VARCHAR(120) NULL;
ALTER TABLE users ADD COLUMN brand_v INT NULL;
ALTER TABLE works ADD COLUMN author_name VARCHAR(200) NULL;
ALTER TABLE works ADD COLUMN brand_name VARCHAR(120) NULL;
UPDATE plans SET terceros=1, marca=1, reporte=1 WHERE id='estudio';
UPDATE plans SET reporte=1 WHERE id='pro';
-- El tope de canciones del catálogo anterior por feed se quita en todos los planes con RSS
UPDATE plans SET rss_catalogo=NULL WHERE rss=1;
UPDATE plans SET lote=1 WHERE id='creador';
UPDATE plans SET registros_mes=5 WHERE id='gratis' AND registros_mes=2;
UPDATE plans SET captura_mes=100 WHERE id='estudio' AND captura_mes<100;
UPDATE plans SET max_file_mb=500 WHERE id='estudio' AND max_file_mb<500;
