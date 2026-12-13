-- Plan Creador más competitivo (precio sin cambios): registros ilimitados, 4 GB, coautores y RSS (1 feed).
-- Solo se aplica si el plan sigue con los valores originales, para no pisar ajustes hechos desde Administración.
UPDATE plans SET registros_mes=NULL, storage_mb=4096, coautores=1, rss=1, rss_feeds=1, rss_catalogo=20 WHERE id='creador' AND registros_mes=30 AND storage_mb=2048;
