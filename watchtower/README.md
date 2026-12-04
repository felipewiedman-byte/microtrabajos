# WATCHTOWER

MVP funcional: registro de cuenta, vigilancia real de URLs (precio, título/texto o página
completa), detección automática de cambios y centro de alertas (ALERTIA).

## Arrancar

```bash
cd watchtower
cp .env.example .env
npm install
npm start
```

Abre http://localhost:3000, crea una cuenta y añade una fuente en **Mi Radar**.

Un cron interno (`node-cron`) revisa cada minuto qué fuentes están "vencidas" según su
frecuencia configurada y las comprueba (fetch real + extracción de precio/texto/hash +
comparación con la última versión guardada). También puedes forzar una comprobación
inmediata con el botón "Revisar" de cada fila.

## Qué es real aquí

- Autenticación con sesiones y contraseñas con bcrypt.
- Persistencia en `data/db.json` (sin dependencias nativas; fácil de migrar a Postgres después).
- El motor de vigilancia hace peticiones HTTP reales a las URLs que añadas, con:
  - protección básica contra SSRF (bloquea localhost / IPs privadas),
  - extracción de precio por regex, extracción de `<title>`, o hash del contenido limpio,
  - detección de cambios comparando contra el último valor guardado,
  - generación de eventos/alertas reales en `Alertia`.

## Qué falta para producción (siguientes fases, ver documento maestro)

- Migrar `data/db.json` a PostgreSQL.
- Colas (Redis/Celery o BullMQ) en vez de un cron simple en el mismo proceso.
- Planes y límites de suscripción reales, pagos.
- Soporte de páginas con JavaScript (Playwright) para sitios dinámicos.
- Multiidioma, notificaciones por correo/Telegram, equipos y permisos.

## Tests

```bash
npm test
```
