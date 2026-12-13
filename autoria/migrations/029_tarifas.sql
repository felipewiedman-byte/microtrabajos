-- Tarifas calculadas desde los costos: cada plan paga su cobro (Mercado Pago 3,29% + $800 + IVA; PayPal 5,4% + US$0,30),
-- su almacenamiento (Cloudflare R2 US$0,015/GB tras 10 GB gratis) y su parte del servidor (US$25/mes), y deja ~60% de ganancia.
-- Ajuste pedido por el dueño: precios y límites de los planes de pago.
UPDATE plans SET price=14990, price_usd=3.75, registros_mes=NULL, storage_mb=5120,  max_file_mb=100, captura_mes=5,   rss=1, rss_feeds=1, rss_catalogo=NULL, lote=1, coautores=1, licencias=0, api=0, reporte=0, terceros=0, marca=0, tagline='Para autores independientes' WHERE id='creador';
UPDATE plans SET price=27990, price_usd=7,    registros_mes=NULL, storage_mb=15360, max_file_mb=250, captura_mes=30,  rss=1, rss_feeds=3, rss_catalogo=NULL, lote=1, coautores=1, licencias=1, api=1, reporte=1, terceros=0, marca=0, tagline='Para catálogos, coautores y licencias' WHERE id='pro';
UPDATE plans SET price=69990, price_usd=17.5, registros_mes=NULL, storage_mb=51200, max_file_mb=500, captura_mes=100, rss=1, rss_feeds=5, rss_catalogo=NULL, lote=1, coautores=1, licencias=1, api=1, reporte=1, terceros=1, marca=1, tagline='Para sellos, managers y agencias que registran obras de sus artistas' WHERE id='estudio';
UPDATE plans SET registros_mes=5 WHERE id='gratis';
