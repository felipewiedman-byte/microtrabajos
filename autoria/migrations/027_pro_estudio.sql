-- Escalera de planes coherente (precios sin cambios): Pro y Estudio con registros ilimitados, más almacenamiento y RSS que Creador.
-- Cada ajuste solo se aplica si el valor sigue siendo el original, para no pisar cambios hechos desde Administración.
UPDATE plans SET storage_mb=10240 WHERE id='pro' AND storage_mb=20480;
UPDATE plans SET storage_mb=40960 WHERE id='estudio' AND storage_mb=102400;
UPDATE plans SET registros_mes=NULL WHERE id IN ('pro','estudio') AND registros_mes IS NOT NULL;
UPDATE plans SET rss_feeds=3, rss_catalogo=100 WHERE id='pro' AND rss_feeds<=1 AND rss_catalogo=20;
UPDATE plans SET rss_feeds=5, rss_catalogo=NULL WHERE id='estudio' AND rss_feeds=3 AND rss_catalogo=100;
UPDATE plans SET api=1, licencias=1, coautores=1 WHERE id IN ('pro','estudio');
