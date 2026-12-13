-- Precios finales (sin IVA): calculados desde los costos (cobro, almacenamiento R2 y parte del servidor) dejando ~65% de ganancia por cliente.
UPDATE plans SET price=16990, price_usd=4.25 WHERE id='creador';
UPDATE plans SET price=29990, price_usd=7.5  WHERE id='pro';
UPDATE plans SET price=79990, price_usd=20   WHERE id='estudio';
