# Auditoría profesional NEXORA (app de usuarios + panel admin)

Rama auditada: `claude/gifted-keller-xm2ovw` (commit `c5a3d33`, 06-dic-2026).
Método: lectura completa de `server.js`, `admin/server.js`, `lib/`, scripts, vistas clave y pruebas, más **pruebas reales** contra MariaDB 10.11 local (app arrancada, usuario real, 40 000 filas sembradas, peticiones concurrentes).
Leyenda: **[PROBADO]** = reproducido en ejecución. **[CÓDIGO]** = visto en el código, no ejecutado (requiere cuenta real de Mercado Pago, etc.). `npm test`: 0 FAIL, pero la guardia de consultas SQL se omite sin MySQL y no cubre nada de lo de abajo.

---

## 1. CRÍTICO (dinero, datos, seguridad)

**C1. Fraude de pago en Mercado Pago: se puede marcar pagada cualquier orden con un pago ajeno o barato** [CÓDIGO] — `server.js:1692-1712`
`/checkout/retorno/mercadopago` toma `payment_id` y `external_reference` de la URL y marca la orden como pagada si ese pago está `approved`, pero **nunca comprueba que el pago pertenezca a esa orden, ni el monto, ni la moneda**. Un usuario compra algo de $1 000, copia su `payment_id` y llama `…?payment_id=<ese>&external_reference=<id de una orden de $500 000 suya>`: recibe el producto caro. El mismo `payment_id` sirve para N órdenes. Además `payment_id` va sin validar dentro de la URL de la API (`lib/payments.js:26`, riesgo de `../`).
Corrección: exigir `payment.external_reference === String(order.id)`, `transaction_amount >= amount`, `currency_id` igual, `payment_id` numérico, y que ese `provider_ref` no esté ya usado en otra orden.

**C2. Cobro sin entrega: la orden se marca "pagado" antes de dar el producto y no hay transacción** [CÓDIGO] — `server.js:1704-1706, 1729-1731, 1749-1751`, `lib/store.js:111-121`
Orden: `UPDATE orders → pagado`, luego `grantPurchase` (INSERT IGNORE purchases) y luego `unlockProductContent` (decenas de INSERT). Si algo falla en medio (caída, timeout, SQL), el cliente ya pagó, la orden queda `pagado`, y los reintentos (retorno o webhook) ven `pagado` / `affectedRows = 0` y **no reintentan nunca**. El admin no tiene ningún botón para reparar eso.
Corrección: una transacción (`BEGIN … COMMIT`) que cubra orden + compra + contenido, o un campo `delivered_at` y un reconciliador.

**C3. Borrar un producto en el admin borra las compras y las ventas de los clientes** [CÓDIGO] — `admin/server.js:298`, `lib/db.js` (FK `ON DELETE CASCADE` en `orders` y `purchases`)
`DELETE FROM products` elimina en cascada todas las órdenes (se pierde el historial de ingresos del dashboard) y las compras (el cliente que pagó pierde el acceso). Sin confirmación en el servidor ni borrado lógico.
Corrección: archivar (`status='archivado'`) en vez de borrar, y FK `RESTRICT`.

**C4. `/setup` del admin permite crear el primer administrador a cualquiera** [CÓDIGO] — `admin/server.js:66-77`
Mientras no exista un admin, quien llegue primero al puerto 3101 se queda con todo el panel (incluye claves de pago, SMTP, R2). Además hay carrera: dos POST simultáneos crean dos admins.
Corrección: token de instalación en `.env` (`ADMIN_SETUP_TOKEN`) o crear el admin por script de línea de comandos y desactivar la ruta.

**C5. Una sesión nueva en la BD por cada visita anónima (bots incluidos)** [PROBADO: 10 visitas sin cookie = 10 filas] — `lib/security.js:23`, `server.js:69`
El middleware CSRF escribe `req.session.csrfToken` en **todas** las peticiones, así `saveUninitialized:false` no sirve de nada. Cada bot, escáner (`/wp-login.php`…) o chequeo de salud hace un INSERT en `sessions` que vive 30 días. Es amplificación de escritura en BD y crecimiento sin límite, y un vector de denegación de servicio barato.
Corrección: generar el token solo cuando se renderiza un formulario/vista o ya hay sesión, o vivir con cookie de sesión solo para rutas autenticadas/login/register; TTL corto (1 h) para sesiones sin `userId`.

**C6. Credenciales en texto plano en BD y dentro del HTML del admin** — `admin/views/ajustes.ejs:86,105,120,151,174`, `lib/settings.js`
Token de Mercado Pago, secreto PayPal, clave privada VAPID, contraseña SMTP y secreto R2 se guardan sin cifrar y además se **vuelven a imprimir** en el HTML de `/ajustes` en cada visita (`<input type=password value="…">`: visibles en el código fuente, autocompletado del navegador, extensiones). Guardar el formulario con un campo vacío **borra** el secreto.
Corrección: cifrar en reposo (AES-256-GCM con clave del `.env`), no pintar el valor (placeholder "••• guardado") y solo sobrescribir si se escribe uno nuevo.

---

## 2. ALTO

**A1. Condiciones de carrera que duplican dinero** [PROBADO]
- `/facturas/:id/pagar` (`server.js:660`): 5 peticiones simultáneas crearon **4 gastos** duplicados en Finanzas (lee `is_paid=0`, inserta el gasto, y recién después marca).
- `/deudas/:id/pagar` (`server.js:582`): 3 pagos simultáneos de 100 000 sobre una deuda de 100 000 registraron **300 000** en `debt_payments` (y gastos si "registrar como gasto"). El `Math.min` usa un saldo leído antes.
- `/tienda/:id/comprar` no valida que el usuario ya tenga el producto: se puede **pagar dos veces** lo mismo (el segundo no entrega nada).
- Lo mismo aplica a `/ahorro/:id/abonar` (retiro mayor al ahorrado) y `/familia/unirse` (tope de miembros).
Corrección: `UPDATE … WHERE is_paid=0` y comprobar `affectedRows` antes de insertar, o transacción con `SELECT … FOR UPDATE`.

**A2. Errores 500 por entradas inválidas (nada se valida en el servidor)** [PROBADO] — ~20 rutas `POST`
Prioridad de tarea inválida, fecha mal escrita, `numberValue` no numérico en Proyectos/módulos, monto enorme en Finanzas (`Out of range value`) devuelven 500 con la plantilla de error. `/tareas`, `/trabajo`, `/:mod`, `/finanzas`, `/calendario`, `/salud/*`, `/estudios/*`, `/nutricion/*`, `/documentos`. Solo Facturas, Ahorro, Deudas y Familia validan (con `lib/*.js`).
Corrección: un validador común (`validDate`, `parseMoney`, listas blancas) aplicado a todas las rutas; es también defensa contra SQL con modo no estricto.

**A3. Notificaciones push del admin no llegan a la app de usuarios** [CÓDIGO] — `lib/notify.js:9,327`, `admin/server.js:126,198`
`configureWebPush()` solo se ejecuta al arrancar el planificador del proceso de usuarios. El admin (otro proceso) la llama sobre **su propia** memoria. Si las llaves VAPID se generan/cambian desde el admin, la app sigue con `vapidReady=false` (o llaves viejas) **hasta reiniciar pm2**, y `processDueReminders` marca igual `sent=1`: los recordatorios se pierden para siempre.
Corrección: releer las llaves en cada ciclo (ya hay caché de 15 s) y no marcar `sent=1` si el envío falló.

**A4. XSS almacenado en buscador y notificaciones** [CÓDIGO] — `views/partials/topbar.ejs:68-71,96-97`
Resultados y avisos se construyen con `innerHTML` sin escapar (`r.title`, `n.text`). Hoy es autoinyección (datos propios), pero el contenido de **productos del admin** se copia a recetas, cursos y tareas del usuario (`lib/store.js`), así que un admin comprometido o un título pegado con HTML ejecuta JS en sesiones de clientes.
Corrección: `textContent`/escape en el cliente, o escapar en `/api/search` y `/api/notifications`.

**A5. Listas sin paginar: páginas de 2 a 6 MB y CPU alto con usuarios activos** [PROBADO con 1 usuario "pesado": 3 000 tareas/eventos, 20 000 movimientos, 10 000 registros]

| Ruta | HTML | Causa |
|---|---|---|
| `/habitos` | 5,8 MB | la lista de ítems sí tiene `LIMIT 150`, pero el resumen por hábito (`GROUP BY name`) genera una fila por nombre distinto (mi siembra usó nombres únicos, caso extremo) |
| `/fitness` y demás `/:mod` | 5,3 MB | `SELECT *` sin LIMIT (`server.js:1795`) |
| `/nutricion` | 5,1 MB | todas las recetas y listas |
| `/calendario` | 3,7 MB | todos los eventos de la vida |
| `/documentos` | 3,4 MB | todos los documentos |
| `/facturas` | 3,3 MB | `SELECT *` sin LIMIT |
| `/tareas` | 2,1 MB | todas las pendientes |
| `/dashboard` | 185 KB | hasta 2 000 tareas + 1 000 eventos + 13 meses de movimientos + 1 200 ítems de calendario incrustados |

Con eso el servidor llegó a **285 MB de RAM**. Está listado como "PENDIENTE" en `AUDITORIA.md` (#13/#14) y es la mayor fuente de RAM/CPU/ancho de banda.
Corrección: paginar por servidor (20-50 por página) o por rango (mes visible), agregados con `COUNT/SUM` en SQL, y que el Dashboard no incruste el calendario completo (ya existe `/api/calendario?mes=`).

**A6. Cada página dispara 3 peticiones y ≥ 10 consultas de "infraestructura"** — `views/partials/topbar.ejs:90`, `public/js/guide.js:344`, `server.js:103-124`
Por cada navegación: página + `/api/notifications` (5 consultas) + `/api/guide` (1) y, en cada una, sesión (1) + usuario (1). Se puede reducir a la mitad: calcular el contador de avisos en la propia vista, cachear `/api/notifications` y `/api/guide` (`Cache-Control: private, max-age=60`) y evitar `getUserById` por petición (guardar nombre/suspensión en la sesión y refrescar cada N minutos).

**A7. Pagos: fallos y funciones que no sirven**
- **PayPal no admite COP** [CÓDIGO] (`lib/payments.js:68`, moneda por defecto del producto): crear la orden devuelve `CURRENCY_NOT_SUPPORTED`, así que PayPal nunca funciona con precios en pesos. Hay que convertir a USD o limitar PayPal a productos en USD.
- Webhook responde **siempre 200** aun si falla la consulta a MP (`server.js:1755-1758`): Mercado Pago no reintenta y la compra queda perdida (agravante de C2). Debe devolver 500 en errores transitorios.
- Sin tiempo máximo en `fetch` hacia MP/PayPal (`lib/payments.js`): un proveedor lento deja colgadas conexiones. Usar `AbortSignal.timeout(10000)`.
- Se crea la orden (`INSERT orders`) **antes** de validar el proveedor o si está configurado [PROBADO: `provider=zzz` dejó una orden basura]; sin límite de órdenes por usuario.
- `baseUrl(req)` usa la cabecera `Host` para las URLs de retorno y del webhook: definir `APP_URL` en `.env`.

**A8. Errores de lógica de fechas** [PROBADO en Node]
- **Mes anterior incorrecto los días 29, 30 y 31** (`d.setMonth(-1)` desborda): el 31-mar "mes anterior" da marzo; el 31-may da mayo. Afecta Finanzas (`server.js:1417-1425`) y Dashboard (`lib/stats.js:17`): comparativas % y la serie de 6 meses salen mal.
- **Hoy en UTC vs. día local**: 27 usos de `new Date().toISOString().slice(0,10)` frente a 40 de `localToday()`. A las 19:00-23:59 en Colombia, "hoy" es mañana: movimientos y registros con la fecha equivocada, `/api/notifications`, racha de hábitos, salud, plan de comidas, estudios. Reemplazar todo por `localToday()`.

**A9. Marcar tarea del hogar como hecha guarda "hecho por" al revés** [PROBADO] — `server.js:416`
Al completar: `done_by = NULL`; al reabrir: `done_by = <usuario>`. En `UPDATE … SET is_done = 1 - is_done, done_by = IF(is_done = 0…)` el segundo valor ya ve el `is_done` nuevo. La lista "hechas" del hogar muestra quién la hizo mal.
Corrección: poner `done_by` antes en el `SET` o calcularlo con `IF(is_done = 0, ?, NULL)` antes de invertir.

**A10. Un plan cerrado no se puede reactivar** [CÓDIGO] — `lib/plans.js:17-24, 155`, `server.js:546-554`
"Cerrar plan" deja el estado `abandonado`; la restricción `UNIQUE (user_id, product_id)` + `INSERT IGNORE` impide recrearlo y la compra ya existe, así que el cliente que pagó **pierde su plan para siempre**. El mensaje de ajustes dice "abandónalo y vuelve a activarlo" (imposible). Añadir "Reiniciar plan" (nuevo `start_date`, borrar `plan_checks`).

**A11. Backups: solo se conserva el último y no incluyen archivos** — `scripts/backup-mysql.sh`, `upload-backup.js`
`KEEP_COUNT=1` local y en R2: si la BD se corrompe un día, el único respaldo bueno se sobrescribe al siguiente. No se respalda `uploads/` (documentos y fotos de usuarios), ni hay prueba de restauración. Recomendado: 7 diarios + 4 semanales + 3 mensuales y `tar` de `uploads/`.

**A12. El borrado de usuario/cuenta deja datos y archivos huérfanos** — `admin/server.js:319`
`DELETE FROM users` no borra `uploads/documents/<id>` ni `uploads/profile/<id>`, y `households`, `household_items` (sin FK) y `household_invites` quedan huérfanos. No hay confirmación en servidor. Hay que limpiar archivos y tablas del hogar.

---

## 3. MEDIO

**M1. Limitador de intentos mal diseñado** — `lib/security.js:56`. Cuenta **todos** los intentos (también los exitosos) por IP: 10 inicios de sesión en 15 min desde una oficina o la IP del proxy (si falta `TRUST_PROXY`) bloquean a todos, y 10 intentos fallidos de un atacante bloquean a la víctima de su misma IP. Es en memoria (se reinicia con pm2). Aplicar por IP+correo, contar solo fallos, y limitar también `/perfil/clave`, `/api/search`, `/tienda/*/comprar`.

**M2. Filtración de errores internos** — `server.js:147,158` (`err.message` de la BD en login/registro), `admin/server.js:337` (`'Error interno: ' + err.message`, además sin escapar). Mostrar mensaje genérico y registrar el detalle.

**M3. Admin: handlers `async` sin `try/catch`** — `admin/server.js:51-90` (`/`, `/setup`, `/login`). En Express 4 un rechazo no capturado sin manejador puede **tumbar el proceso del admin** (Node ≥ 15). La app de usuarios tiene un envoltorio que lo evita; el admin no. Añadir el mismo `wrapAsync`, `process.on('unhandledRejection')` y apagado ordenado (SIGTERM) en ambas apps.

**M4. Admin con funciones faltantes/inexactas ("conexión con el admin")**
- Dashboard suma `amount_cents` de **todas las monedas** como un solo total (COP + USD) — `admin/server.js:101`.
- `/usuarios` y `/productos` sin paginar ni buscar; `/ventas` limitado a 200 sin filtros por estado/fecha.
- No se puede **reparar una orden pagada sin entrega**, ni otorgar un producto a mano, ni ver planes activos, ni cambiar contraseña de admin, ni crear más admins, ni ver un registro de auditoría de acciones.
- La columna `users.plan` (siempre `free`) solo se muestra; no gobierna nada: código muerto o función pendiente.
- Cambios de Ajustes (marca, claves de pago, SMTP) tardan hasta 15 s en verse en la app de usuarios (caché por proceso) y la marca aplica `text.split('NEXORA').join(nombre)` sobre **todo el HTML y JSON** de cada respuesta: cuesta CPU en cada petición y reescribe texto de los usuarios que contenga "NEXORA" (`lib/brand.js`).
- `/productos/cargar-planes` dice "borrador" en el comentario pero publica como `activo` (`admin/server.js:166`).
- Producto: el tipo, precio negativo, moneda y `NaN` no se validan (`Math.round(Number(price)*100)`).

**M5. Subida de documentos** — `server.js:1204-1308`. El tipo se acepta por el `mimetype` que declara el cliente; un archivo rechazado por el filtro termina como "¡Documento guardado!" sin archivo (sin aviso); **sin cuota por usuario** (15 MB × ilimitado → disco lleno); `courseId`/`folderId`/`recipeId` de los formularios no se comprueba que pertenezcan al usuario; `fs.existsSync` síncrono en la descarga.

**M6. Contraseñas** — registro mínimo 6, cambio de clave mínimo 8 (`lib/auth.js:21`, `lib/profile.js`); cambiar la clave no cierra las otras sesiones; sin límite máximo (bcrypt corta a 72 bytes) ni intentos limitados en `/perfil/clave`.

**M7. Correo: rendimiento y entrega** — `lib/notify.js:54,93`. Se crea un `nodemailer.createTransport` **nuevo por correo** (handshake TLS cada vez); `sendEmail` y `sendEmailReminder` son casi idénticos (código repetido). Si el SMTP falla, el resumen semanal y los avisos igual se marcan como enviados (`last_digest`, `sent=1`, `reminded_for`) y no se reintentan.

**M8. Planificador con consultas que crecen con el negocio** — `lib/notify.js:176-260`. Cada 10 min recorre **todos** los presupuestos del mes, **todas** las metas y **todas** las deudas, con `LIMIT 500/1000` que descarta en silencio a quien quede fuera (a partir del usuario 501/1001 dejan de llegar avisos). Corre dentro del mismo proceso web y compite con las peticiones; si se lanza pm2 en modo cluster se duplican los correos.

**M9. Carga bloqueante en todas las páginas** — `views/partials/head.ejs:16`. `chart.umd.js` (212 KB) se carga **sin `defer` y en todas las páginas**, incluso las que no tienen gráficas, además de ~160 líneas de JS en línea. Cargarlo solo donde hay gráficas y con `defer`. `push.js` y `sw.js` se sirven con caché de 30 días y sin versión (`server.js:58`): un arreglo no llega hasta un mes después.

**M10. Programación de rutinas compradas** — `lib/schedule.js`. Hasta 8 semanas × N días × 3 INSERT **secuenciales y sin transacción** por compra (≈170 consultas); la fecha se calcula con `toISOString` (UTC); si el día/hora de hoy ya pasó, el recordatorio queda en el pasado y se dispara de inmediato.

---

## 4. BAJO / código basura y mantenimiento

- **Archivo basura en git**: `srv.log` (rastreado); `.gitignore` solo ignora `app.log`.
- **Dependencia sin uso**: `node-cron` (el planificador usa `setInterval`). `public/` de `admin/` no existe (`express.static(admin/public)` apunta al vacío). `MAX_ACTIVE` de `lib/plans.js` se exporta y **no se aplica**: se pueden activar planes sin límite.
- **`server.js` de 1 859 líneas** con ~110 rutas mezcladas; cuatro formatos distintos de `redirect` + `flash` (`familiaBack`, `ahorroBack`, `deudasBack`, `planesBack`) y la misma comprobación "fila del usuario → JOIN → acción" copiada 15 veces en `/nutricion` y `/estudios`. Separar en routers por módulo y extraer `ownedOr404()`/`parseBody()`.
- **Duplicación**: `mondayOf`, `todayKey`, `monthKey`, `nextMonthStart`, `toISOString().slice` repetidos en `server.js`, `stats.js`, `schedule.js`; la función de racha de hábitos está en `server.js` y `stats.js`.
- **Reglas propias incumplidas**: emoji `🎉` en `server.js:595` (CLAUDE.md prohíbe emojis); consultas `SELECT *` sin `LIMIT` (la guardia permite 22 y subir la base no la rompe: bajarla a lo real).
- **Registro de errores**: `catch (e) { … }` mudos en `lib/store.js`/notificaciones y `.catch(() => {})` en limpieza de sesiones; sin niveles de log ni correlación (solo el código de 6 caracteres).
- **VAPID** usa un contacto ficticio `mailto:soporte@nexora.app` (`lib/notify.js:12`); debe ser un correo real.
- **Semilla de planes**: cada lote nuevo exige una bandera nueva en `settings` (`packs_seeded_v3`…) y una lista `NEW_KEYS` a mano en el código; mejor una tabla/columna de versión del catálogo.
- **Pruebas**: no hay pruebas de concurrencia, de pagos (MP/PayPal con mocks), de rutas con entradas inválidas ni del admin; la guardia de consultas SQL se omite sin MySQL (en CI no protege nada).

---

## 5. Lo que verifiqué y está bien

Aislamiento por `user_id` en todas las consultas revisadas (sin IDOR de lectura/borrado entre usuarios), consultas parametrizadas (sin inyección SQL), CSRF en todos los POST, escape EJS correcto (`safeJson` en datos incrustados), bcrypt asíncrono, sesiones regeneradas al iniciar sesión, secretos fuera de las vistas de usuario, contenido de pago oculto a quien no compró, subida de fotos con verificación de bytes, `npm audit` limpio, compresión gzip activa, caché de ajustes, índices compuestos aplicados. El calendario `BETWEEN mes-01 AND mes-31` **sí** funciona en MariaDB (probado con febrero/abril); evitar fiarse de ello en MySQL 8 (usar `< primer día del mes siguiente`, como ya hace Finanzas).

---

## 6. Plan de corrección propuesto (en este orden)

| Fase | Contenido | Riesgo de regresión |
|---|---|---|
| **1. Dinero y datos** | C1, C2, C3, A1 (carreras), A7 (webhook/PayPal/timeouts/orden basura), A9, A10 | Medio: tocar pagos; con pruebas con proveedor simulado |
| **2. Seguridad** | C4, C5, C6, A4, M1, M2, M3, M6 | Bajo-medio |
| **3. Rendimiento** | A5 (paginación), A6 (infraestructura por página), M7, M8, M9, M10, A8 (fechas) | Medio: cambia interfaz de listas (paginación) |
| **4. Validación** | A2 (validador común en todas las rutas) | Bajo |
| **5. Admin** | A3, A11, A12, M4, M5 | Bajo |
| **6. Limpieza** | sección 4 + ampliar pruebas (concurrencia, pagos, admin) | Bajo |

Cada fase se entrega con `npm test` en verde, pruebas nuevas para lo corregido y sin quitar ninguna función existente.

---

## 7. Estado de correcciones

**Fase 1 (dinero y datos) — HECHA, con pruebas (`test/phase1.test.js`, parte de `npm test`; verificada contra MariaDB 10.11):**
C1 (el pago de Mercado Pago/PayPal debe ser de ESA orden, moneda y monto; `payment_id` solo dígitos), C2 (orden + compra + contenido en una transacción, idempotente y con reintento), C3 (producto con ventas se archiva, no se borra), A1 (factura, deuda, ahorro y compra duplicada), A7 (webhook devuelve 500 para que reintente, tiempo máximo de 10 s en proveedores, proveedor validado antes de crear la orden, tope de órdenes pendientes, captura PayPal ya cobrada se trata como completada), A9 ("hecho por" del hogar), A10 (planes cerrados: sección "Planes cerrados" con "Reiniciar plan"), emoji `🎉` retirado.
**Pendiente de decisión dentro de A7:** PayPal no admite COP; hay que elegir entre convertir a USD o limitar PayPal a productos en USD.
**Siguientes fases:** 2 (seguridad), 3 (rendimiento), 4 (validación), 5 (admin), 6 (limpieza).

**Fase 2 (seguridad) — HECHA, con pruebas (`test/phase2.test.js`, parte de `npm test`):**
C4 (`/setup` del admin exige `ADMIN_SETUP_TOKEN`, crea un solo administrador aunque lleguen peticiones simultáneas; alternativa por línea de comandos `scripts/crear-admin.js`), C5 (el token CSRF solo se crea al pintar un formulario o con sesión iniciada: escáneres, 404 y redirecciones ya no crean sesiones; las sesiones sin iniciar caducan en 12 h), C6 (credenciales cifradas AES-256-GCM con `SETTINGS_KEY`, cifrado automático de las ya guardadas en claro, el panel ya no las imprime y un campo vacío las conserva), A4 (buscador y notificaciones escapan todo), M1 (límite solo de intentos fallidos por IP+cuenta, con tope de memoria; también en `/perfil/clave` y `/api/search`), M2 (los errores internos no se muestran; solo los pensados para el usuario), M3 (el admin captura errores async, registra promesas rechazadas y se cierra ordenadamente con SIGTERM), M6 (contraseña de 8 a 72 en usuarios y admins; cambiar la clave cierra las demás sesiones; suspender a un usuario cierra sus sesiones al instante).
**Antes de desplegar:** añadir `SETTINGS_KEY` (`openssl rand -base64 32`) y `ADMIN_SETUP_TOKEN` al `.env`, **guardar `SETTINGS_KEY` en un lugar seguro** (sin ella las credenciales cifradas no se pueden leer) y, si hay proxy, `TRUST_PROXY=1`. Las credenciales que ya estuvieron expuestas siguen debiendo rotarse (ver `AUDITORIA.md` #6).

**Fase 3 (rendimiento y fechas) — HECHA en lo principal, con pruebas (`test/phase3.test.js`, parte de `npm test`):**
- PayPal solo se ofrece para monedas que admite (`paypalSupports`); COP se paga con Mercado Pago.
- `lib/dates.js`: "hoy" en día local (no UTC) y mes anterior sin desbordes (31 de marzo -> febrero); reemplaza `toISOString().slice(0,10)` y `setMonth` en server.js, stats y schedule; día de la semana independiente de la zona horaria.
- Dashboard/Estadísticas: los movimientos ya no se traen completos (13 meses); mes, mes anterior, gráfica de 6 meses, gasto de hoy y top de categorías salen de UNA consulta agregada; columnas acotadas; calendario con ventana (-30 días a +4 meses) y carga bajo demanda de otros meses; `hasDues` sin COUNT extra.
- Listas acotadas: módulos (150 + "ver anteriores"; el gasto calórico de la semana usa su propia consulta), facturas (pendientes + 100 pagadas más recientes).
- `/api/calendario` filtra por `>= inicio AND < mes siguiente` (usa índice, sin "-31").
- Rutinas compradas: un INSERT por evento para sus recordatorios (push+email), sin recordatorios ya pasados.
- Correo: un transporte SMTP reutilizado con pool, `sendEmailReminder` comparte código con `sendEmail`; un recordatorio que falla se reintenta (se descarta a las 2 h).
- `/api/notifications` con `Cache-Control: private, max-age=60`.
- Cierre: `/salud` (solo próximas citas), `/documentos` (LIMIT 200), `/estudios` (8 sesiones + minutos por SQL), `/trabajo` (LIMIT 300 + COUNT), `/nutricion` (recetas 200, listas 30); `getUserById` con caché de 30 s invalidada al editar el perfil (cambios del admin se ven en <= 30 s); planificador de presupuestos/ahorro/deudas por lotes de clave y deudas filtradas en SQL sin `DATE_FORMAT` en el índice.

**Fase 4 (validación de entradas) — HECHA, con pruebas (`test/phase4.test.js`, parte de `npm test`):**
- `lib/validate.js`: `text`, `date` (fecha real, 1900-2100), `time`, `num` (respeta DECIMAL de la columna, acepta coma, rechaza NaN/Infinity/1e9999), `int`, `oneOf`; rechaza campos repetidos/anidados. Un valor inválido lanza `InputError` y el manejador de errores devuelve al usuario a su formulario con el motivo (flash), en vez de la página 500.
- Aplicado a: tareas, calendario, finanzas (movimientos y presupuestos), salud (registros y citas), trabajo, módulos genéricos (`/:mod`), estudios (cursos, sesiones, objetivos, notas, materiales) y nutrición (registro y plan).
- Vincular un curso o receta ajeno/inexistente ya no da error de llave foránea ni permite usar datos de otro usuario (`ownedCourse`, receta del usuario).
- Enlaces de materiales de estudio: solo `http(s)://` (antes un `javascript:` quedaba como enlace).
- La prueba hace un barrido: todas las rutas POST autenticadas reciben campos basura y ninguna responde 500.

**Fase 5 (admin y archivos) — HECHA, con pruebas (`test/phase5.test.js`, parte de `npm test`):**
- A3 (push): las llaves VAPID se releen antes de cada envío (caché de ajustes de 15 s), así que generarlas o cambiarlas en el admin se aplica sin reiniciar; un push sin configurar o con todos los envíos fallidos ya no marca el recordatorio como enviado (se reintenta hasta 2 h). Contacto VAPID configurable con `VAPID_CONTACT`.
- A12 (borrado de cuentas): `lib/account.js` borra la cuenta en una transacción (el hogar pasa al miembro más antiguo o se elimina si queda vacío, con sus items e invitaciones), cierra sus sesiones y borra `uploads/documents/<id>` y `uploads/profile/<id>`. El admin exige escribir el correo exacto de la cuenta (confirmación en el servidor).
- A11 (backups): retención 7 diarios + 4 semanales + 3 mensuales en R2 (base y archivos por separado; `KEEP_COUNT` explícito conserva el comportamiento antiguo), 7 copias locales de la base, y copia semanal cifrada de `uploads/` (domingos o `BACKUP_UPLOADS=1`).
- M4 (admin): ingresos separados por moneda (COP y USD no se suman; las órdenes `manual` no cuentan como venta), `/usuarios` con búsqueda y paginación, `/ventas` con filtros (estado, texto, fechas) y paginación, reparar una orden pagada sin entrega con un clic, otorgar un producto a mano (orden `manual` de $0, rastreable), validación de producto (tipo, precio, moneda, monto), comentario de "cargar planes" corregido y registro de acciones (`/auditoria`: suspender, eliminar, otorgar, reparar, archivar/eliminar productos).
- M5 (subidas): un tipo no permitido ahora avisa (antes quedaba "Documento guardado" sin archivo), se comprueba la firma real del archivo (un texto disfrazado de PDF se rechaza y se borra), cuota de 300 MB por usuario, carpeta del usuario verificada, fecha y enlace validados (solo http/https), descarga sin `existsSync` síncrono.
- Cierre de la fase en la Fase 6: gestión de administradores y contraseña.

**Fase 6 (limpieza) — HECHA, con pruebas (`test/phase6.test.js`, parte de `npm test`):**
- Administradores: `/administradores` (lista, alta, baja y cambio de la propia contraseña). La contraseña exige la actual, aplica la política (8-72) con límite de intentos y cierra las otras sesiones; no se puede eliminar la propia cuenta y las bajas se serializan con bloqueo de filas para no dejar el panel sin administradores.
- Tope de planes activos: al comprar con `MAX_ACTIVE` ocupado, el plan se entrega igual (ya se pagó) pero queda en "Planes cerrados" hasta reiniciarlo (la meta de ahorro nace al iniciar).
- `srv.log` fuera del repositorio y `*.log` ignorado; `node-cron` (sin usar) eliminado de las dependencias.
- `server.js` pasa de ~1950 a ~1170 líneas: nutrición, estudios, documentos, tareas/calendario, finanzas y salud viven en `routes/*.js`, registrados en el mismo punto (el orden de las 124 rutas se verificó idéntico; `/:mod` sigue al final). Las pruebas leen `server.js + routes/` (`test/helpers/server-src.js`).
- Helpers de fechas duplicados (`plans`, `weekly`, `insights`, `nextMonthStart`) reemplazados por `lib/dates.js`.
- **Decisiones que se dejan como están:** `lib/brand.js` solo reescribe el HTML cuando el admin cambió el nombre del sitio (con "NEXORA" no gasta nada); `users.plan` es solo informativo hasta que se defina si gobierna límites.
