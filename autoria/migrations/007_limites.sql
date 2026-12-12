-- Límites de copias en la nube más ajustados (el registro por huella no usa espacio ni tiene límite de tamaño).
-- Solo se cambian los planes que siguen con los valores originales: lo que hayas editado en el admin no se toca.
UPDATE plans SET storage_mb=2048,  max_file_mb=100 WHERE id='creador' AND storage_mb=5120   AND max_file_mb=500;
UPDATE plans SET storage_mb=20480, max_file_mb=250 WHERE id='pro'     AND storage_mb=51200  AND max_file_mb=2048;
UPDATE plans SET storage_mb=102400,max_file_mb=500 WHERE id='estudio' AND storage_mb=512000 AND max_file_mb=2048;
