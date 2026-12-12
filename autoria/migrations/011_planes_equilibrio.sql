-- Equilibrio de planes: cada escalón aporta algo distinto y el gratis queda solo para probar.
-- Solo se cambia lo que sigue con los valores de la migración 010 (si lo editaste en Admin → Planes, se respeta).
UPDATE plans SET registros_mes=2 WHERE id='gratis' AND registros_mes=3;
UPDATE plans SET tagline='Para autores independientes' WHERE id='creador' AND tagline='Evidencia completa para tus obras';
UPDATE plans SET tagline='Para catálogos, coautores y licencias' WHERE id='pro' AND tagline='Para creadores con catálogo';
UPDATE plans SET tagline='Para equipos, sellos y agencias con integración por API' WHERE id='estudio' AND tagline='Para sellos, productoras y agencias';
