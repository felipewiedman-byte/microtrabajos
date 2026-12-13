# Auditoría de Autoría — informe de cambios y verificación

Estado inicial: etiqueta git local `auditoria-inicio` (commit `da9640c`). Rama de trabajo: `claude/vibrant-tesla-dlak8o`.
Alcance: solo `microtrabajos/autoria`. No se tocaron `wiedmanrecords` ni `streamradio`.

## Cambios (todos con prueba automática)
| Área | Hallazgo | Corrección | Prueba |
|---|---|---|---|
| Sesiones | Al entrar se reutilizaba el id de sesión (fijación de sesión) | `setUser` renueva la sesión y emite un token CSRF nuevo | test/seguridad.js (1, 2) |
| Permisos | Un usuario bloqueado o al que se le quitaba admin conservaba el acceso hasta que caducara su sesión (hasta 30 días) | Estado vivo de la cuenta con caché de 30 s; el panel de admin invalida la caché al guardar | test/seguridad.js (3, 4) |
| CSRF | Comparación de token no constante | `timingSafeEqual` | test/seguridad.js |
| Webhook MP | Sin límite de peticiones (cada aviso dispara consultas al proveedor) | Límite 120/min por IP | test/seguridad.js (5) |
| Cabeceras | Faltaban `X-Content-Type-Options` y `Permissions-Policy` | Añadidas | test/seguridad.js (6) |
| Estabilidad | Sin manejo global de errores asíncronos | `unhandledRejection` se registra; `uncaughtException` registra y reinicia (pm2) | revisión de código |
| Memoria | El mapa de intentos de login guardaba una entrada vacía por cada IP | Se elimina al vaciarse | revisión de código |
| Rendimiento | La auditoría del libro cargaba todos los registros en memoria | Verificación por tandas de 5.000 (`verifyChain(rows, from)`) | test/e2e.js, test/chain.js |
| Aviso | Con `NODE_ENV=production` sin `SESSION_SECRET` se avisa en el log | Aviso | revisión de código |

## Verificado sin cambios necesarios
- Pagos: se consulta siempre al proveedor (no se confía en el navegador ni en el cuerpo del aviso); activación + marcado de pago en una transacción; idempotente; monto y moneda comprobados; referencia propia `AUT-<id>`; recuperación automática; no se puede bajar de plan con uno vigente. Cubierto por test/pagos.js y test/planes.js (aprobado, rechazado, duplicado, concurrente, monto manipulado, moneda errada, proveedor caído, base caída a mitad, pago de otro sitio, orden de otro usuario, renovación y mejora).
- IDOR: otra cuenta recibe 403/404 en 10 rutas de una obra ajena; sin sesión redirige (test/seguridad.js).
- SQL: todas las consultas usan parámetros; las plantillas con `${}` solo insertan fragmentos fijos.
- XSS: los `<%-` revisados imprimen solo contenido fijo/propio (iconos, etiquetas); el dato de usuario sale con `<%=`.
- Secretos: ninguno en el repositorio; `.env` ignorado.
- Código muerto: ningún archivo de `lib/`, vistas ni `public/` sin referencia. `request` y `request-promise` NO son sobrantes: apuntan a copias locales (`vendor/`) que `opentimestamps` necesita (se probó quitarlas y se revirtió).
- Recorrido en navegador real (Chromium): 30 URLs × 3 resoluciones (375, 820 y 1366 px) = 90 cargas, sin errores de consola, sin peticiones fallidas, sin desborde horizontal, sin enlaces internos rotos. Únicos códigos ≥400: `/no-existe` (404 esperado) y `/registrar-lote` (403 por plan, esperado).

## NO verificado (requiere acceso real)
- Cobros reales de Mercado Pago/PayPal y el aviso real firmado del proveedor (se probó con proveedores simulados).
- Entrega de correos (SMTP simulado), R2 real, SoundCloud real, detección acústica con música real.
- Producción: no accesible desde este entorno.

## Recomendaciones pendientes (no aplicadas a propósito)
- Cabecera `Content-Security-Policy`: hay scripts inline en varias vistas; exige trabajo y pruebas visuales aparte.
- Validar la firma `x-signature` del webhook de Mercado Pago: hoy es seguro porque se consulta al proveedor, la firma sería una capa extra.
- Cambiar la contraseña no cierra otras sesiones abiertas de esa cuenta.
- Cada visitante nuevo crea una fila de sesión (también bots); se limpian cada hora.
- 4 vulnerabilidades conocidas de dependencias (2 bajas, 2 moderadas), sin cambios; no usar `npm audit fix --force`.
- Mejoras de consumo solo por análisis de código (no medidas): no se midieron CPU/RAM/costos reales; no se inventan cifras.

## Pruebas
`npm test`: 10 grupos, todos "TODO OK" (chain, e2e, nuevo, pagos, planes, ots, rss, huella, huella web, bitácora, seguridad).

## Integridad
`MANIFEST.sha256` lista ruta, tamaño y SHA-256 de cada archivo versionado de `autoria/` (excepto sí mismo y este informe) y la fecha de generación. El hash prueba integridad, no funcionamiento.
