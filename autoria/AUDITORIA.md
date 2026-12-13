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
| Sesiones | Cambiar la contraseña no cerraba otras sesiones abiertas | `killSessions` al restablecer la contraseña y al cambiarla el admin | test/seguridad.js (4c, 4d: firma del webhook y cierre de sesiones; 4c prueba la función; la ruta de restablecer solo por revisión de código) |
| Webhook MP | Faltaba verificar la firma `x-signature` | Campo opcional "Clave secreta de Webhooks" en Ajustes (cifrado); firma inválida solo se anota en el log, igual se consulta a Mercado Pago | test/seguridad.js (4d, firmas simuladas; no probado con un aviso real firmado) |
| CSP | Sin política de seguridad de contenido | `Content-Security-Policy` con nonce por respuesta (`script-src 'self' 'nonce-…' 'wasm-unsafe-eval'`, `object-src 'none'`, `frame-ancestors 'self'`); 6 manejadores en línea movidos a `public/ui.js`; `CSP=off` en `.env` la desactiva | test/seguridad.js (7) + recorrido en navegador (90 cargas, 0 violaciones) |
| Bots | Cada visita de un robot creaba una fila de sesión | Robots reconocidos por User-Agent no reciben sesión ni cookie | test/seguridad.js (7) |
| Cobros | Probar Mercado Pago obligaba a cambiar claves en el panel de Mercado Pago y volver a pegarlas | Selector Real/Prueba en Admin → Ajustes → Cobros con claves de prueba aparte (cifradas); las reales no se tocan; en modo prueba sin claves de prueba nunca se usa la clave real | test/modo_mp.js (con Mercado Pago simulado; no probado con las credenciales de prueba reales) |
| Admin · Registros | Filas altísimas: fecha, huella y sellos partidos en varias líneas | Tabla compacta (una línea por fila), títulos a 2 líneas, columnas secundarias ocultas en móvil | capturas PC/móvil revisadas; sin prueba automática (solo estilo) |
| Regresión | Mi cambio de cierre de sesiones al cambiar contraseña desde Admin quedó fuera del `if`: cualquier edición de un usuario le cerraba sus sesiones | Ahora solo si se cambia la contraseña | test/seguridad.js (4c2; comprobado que la prueba falla con el error reintroducido) |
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
- CSP: `style-src` conserva `'unsafe-inline'` (el diseño usa estilos en línea); `img-src`/`connect-src` admiten cualquier HTTPS (R2 y vistas previas). Lo valioso (scripts) sí está restringido.
- Un robot con User-Agent no reconocido sigue creando sesión (se limpian cada hora).
- 4 vulnerabilidades de `npm audit` (2 bajas, 2 moderadas), todas dentro de `opentimestamps` (`elliptic`/`bitcore-lib` y `request`). Revisadas: el código propio no usa `request`; `opentimestamps` solo lo usa para hablar con calendarios de URL fija (el SSRF requiere controlar la URL), y `elliptic` ya está fijado a ^6.6.1. La única corrección que ofrece npm degrada `opentimestamps` a 0.0.0 y rompe el sellado: no aplicada. No usar `npm audit fix --force`.
- Firma `x-signature` de Mercado Pago: en producción (pago de prueba, 12-dic) los avisos reales llegaron con firma que NO coincidió con la clave guardada. Causa sin determinar (clave del modo equivocado o fórmula); el log ahora trae datos de diagnóstico sin la clave. Los pagos no se ven afectados.
- Mejoras de consumo solo por análisis de código (no medidas): no se midieron CPU/RAM/costos reales; no se inventan cifras.

## Pruebas
`npm test`: 10 grupos, todos "TODO OK" (chain, e2e, nuevo, pagos, planes, ots, rss, huella, huella web, bitácora, seguridad).

## Integridad
`MANIFEST.sha256` lista ruta, tamaño y SHA-256 de cada archivo versionado de `autoria/` (excepto sí mismo y este informe) y la fecha de generación. El hash prueba integridad, no funcionamiento.

## Auditoría de regresión (13-dic-2026)
- Revisión línea a línea del diff `auditoria-inicio..HEAD` (29 archivos); sintaxis de todos los .js verificada; 11 grupos de pruebas "TODO OK".
- Recorrido en navegador real: 30 URLs x 3 resoluciones, con la CSP encendida y con `CSP=off`: sin errores de consola ni violaciones de CSP (solo el 403 por plan de /registrar-lote y el 404 esperado de /no-existe).
- Medición local (MariaDB local, 10 conexiones simultáneas, sin red real; NO equivale al servidor de producción): `/` p50 38 ms, p95 50 ms; `/planes` p50 34 ms; `/recursos` p50 19 ms; `/v/<inexistente>` p50 21 ms; ~250 peticiones/s. Consultas a la base por petición: 2 (visitante nuevo), 1 (robot reconocido: se ahorra la escritura de sesión), 1 en `/recursos`.
- Limitación conocida: si el Modo de Mercado Pago queda en "Prueba" más de 3 días, los pagos reales pendientes de ese periodo pueden marcarse "vencido" por la limpieza automática; un aviso posterior del proveedor igualmente los aprobaría (`approve` acepta "vencido").
