# Reglas permanentes de NEXORA (everydayos)

## Prioridad máxima: optimización y funcionamiento
El rendimiento y el funcionamiento están por encima de cualquier cambio visual o de función pedido.
Ningún cambio puede deshacer una optimización existente ni romper una función. Si un pedido choca con esto,
se detiene el cambio, se explica el conflicto y se propone una alternativa que conserve ambas cosas.

Antes de entregar CUALQUIER cambio:
1. `npm test` debe terminar con 0 `FAIL`. Incluye `test/perf-guard.test.js` (guardia de optimización):
   sin CDNs, CSS compilado al día, presupuestos de peso, consultas SQL por página, sin bcrypt síncrono,
   sin secretos en vistas, consultas sin LIMIT que no pueden aumentar.
2. Si añadiste clases de Tailwind nuevas: `npm run build:css` y subir `public/css/tw.css`.
3. Una consulta nueva por petición solo si es imprescindible; toda lista nueva va paginada o con LIMIT.
4. Nada de `SELECT *` sin LIMIT en tablas que crecen; nada de trabajo pesado o síncrono en el camino de una petición.
5. Nada de scripts o estilos de CDNs en las vistas; recursos propios con `?v=<assetV>` y caché larga.
6. Ajustes: las vistas solo reciben `getPublicSettings()`; las credenciales se leen con `getAllSettings()` en la ruta que las necesita.
7. `npm run e2e` (recorre las 28 pantallas en escritorio y móvil y crea/elimina un registro en 9 módulos: errores de JS, desbordes, botón de ayuda fijo, campana) debe terminar en `ok` en todo cambio visual.
8. Verificar en el navegador real (capturas de escritorio y móvil, sin desbordes ni errores de JS) antes de decir que quedó listo.

## Estilo (pedido por el dueño)
- Sin emojis (solo íconos de línea). Paleta semántica: azul ingresos/avance, violeta gastos, verde ahorro/hechas, ámbar atención, rojo vencido.
- Gráficas de varios colores. Sin líneas de color a los lados/arriba de tarjetas ni contornos al pasar el mouse: el hover cambia el color de fondo.
- Botones que se vean como botones. Espaciado compacto. Móvil ordenado. Esquinas poco redondeadas (~6 px).
- Sin textos de relleno que generen espacio. Responder en español.

## Despliegue
`cd /var/www/watchtower/repo/everydayos && git fetch origin <rama> && git merge --ff-only FETCH_HEAD && npm install --omit=dev && pm2 restart nexora nexora-admin`
