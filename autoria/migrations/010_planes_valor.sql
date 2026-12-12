-- Planes con diferencias reales de valor:
--  evidencia: certificado PDF sin marca de agua + descarga de sellos (.ots/.tsr) + paquete de evidencia (para presentar a un tercero)
--  captura_mes: capturas de páginas web por mes (0 = no incluye)
--  lote: registro de varios archivos a la vez
ALTER TABLE plans ADD COLUMN evidencia TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN captura_mes INT NOT NULL DEFAULT 0, ADD COLUMN lote TINYINT(1) NOT NULL DEFAULT 0;
-- Cada registro recuerda si se hizo con evidencia completa: lo ya registrado (y lo que pague el usuario) no se degrada si el plan vence
ALTER TABLE registrations ADD COLUMN completa TINYINT(1) NOT NULL DEFAULT 0;
UPDATE registrations SET completa = 1;
UPDATE plans SET registros_mes=3,   storage_mb=0,      max_file_mb=0,   coautores=0, licencias=0, api=0, evidencia=0, captura_mes=0,   lote=0, tagline='Para probar el servicio' WHERE id='gratis';
UPDATE plans SET registros_mes=30,  storage_mb=2048,   max_file_mb=100, coautores=0, licencias=0, api=0, evidencia=1, captura_mes=5,   lote=0, tagline='Evidencia completa para tus obras' WHERE id='creador';
UPDATE plans SET registros_mes=150, storage_mb=20480,  max_file_mb=250, coautores=1, licencias=1, api=0, evidencia=1, captura_mes=30,  lote=1, tagline='Para creadores con catálogo' WHERE id='pro';
UPDATE plans SET registros_mes=600, storage_mb=102400, max_file_mb=500, coautores=1, licencias=1, api=1, evidencia=1, captura_mes=150, lote=1, tagline='Para sellos, productoras y agencias' WHERE id='estudio';
