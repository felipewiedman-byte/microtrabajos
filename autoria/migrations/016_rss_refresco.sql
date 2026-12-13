-- RSS: cuándo se leyó el feed por última vez (distinto de last_check, que ahora se actualiza en cada pasada con pendientes)
ALTER TABLE rss_feeds ADD COLUMN last_refresh DATETIME NULL;
UPDATE rss_feeds SET last_refresh = last_check;
