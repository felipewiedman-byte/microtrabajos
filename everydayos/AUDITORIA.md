# Auditoría técnica NEXORA (app de usuarios + panel admin)

Método: lectura del código (server.js, lib/, admin/, views/, public/), medición real de consultas SQL por página con una base de datos local, pruebas automáticas y barrido de 25 páginas en móvil. Estado: **[ARREGLADO]** en esta entrega, **[PENDIENTE]** requiere decisión o trabajo mayor.

## CRÍTICO

1. **[ARREGLADO] Claves y tokens enviados a todas las vistas.** `res.locals.siteSettings` contenía TODOS los ajustes (token de Mercado Pago, secreto de PayPal, contraseña SMTP, llave privada VAPID, claves R2, token de Telegram) en cada petición. Ahora las vistas solo reciben una lista blanca (marca, SEO, logos, llave pública push). Los pagos leen las credenciales aparte.
2. **[ARREGLADO] bcrypt síncrono (`hashSync`/`compareSync`).** Cada login, registro o cambio de clave congelaba todo el servidor ~100 ms; varios a la vez = app colgada. Ahora es asíncrono (usuarios, perfil y admin).
3. **[ARREGLADO] Fijación de sesión.** El login conservaba el identificador de sesión previo. Ahora se regenera al iniciar sesión (usuario y admin).
4. **[ARREGLADO] Tailwind y Chart.js desde CDN en cada página.** `cdn.tailwindcss.com` (no apto para producción) compilaba CSS en el navegador en cada visita y bloqueaba el render; Chart.js venía de un CDN sin verificación de integridad (riesgo de cadena de suministro). Ahora: `public/css/tw.css` (39 KB, 7 KB con gzip) y `public/vendor/chart.umd.js`, con caché de 30 días.
5. **[PENDIENTE] Credenciales guardadas en texto plano en la tabla `site_settings`.** Quien lea la base ve todas. Recomendado: cifrar en reposo con una llave del `.env` (AES-256-GCM).
6. **[PENDIENTE usuario] Claves ya expuestas:** rotar contraseña de aplicación de Gmail, llave R2 y contraseña de MySQL; borrar la copia de seguridad filtrada; servir el admin por HTTPS y poner `COOKIE_SECURE=1`, `TRUST_PROXY=1` si hay proxy (sin eso el límite de intentos agrupa a todos por la IP del proxy).

## ALTO (rendimiento / base de datos)

7. **[ARREGLADO] 3 consultas por petición solo de infraestructura.** Antes: sesión (SELECT) + sesión (UPDATE en cada petición) + ajustes completos. Ahora: la renovación de sesión se limita a una vez cada 10 min y los ajustes se cachean 15 s. En Tareas, de 5 a 3 consultas por visita (medido).
8. **[ARREGLADO] Faltaban índices compuestos** (`user_id + fecha/estado`) en tareas, eventos, transacciones, salud, citas, módulos, documentos, cursos, recetas y pedidos. Se crean solos al arrancar (idempotente; si uno falla solo avisa).
9. **[ARREGLADO] `tx_date LIKE '2026-12%'`** en el Dashboard impedía usar el índice de fecha; ahora usa rango de fechas.
10. **[ARREGLADO] El Dashboard cargaba TODO el historial de transacciones** (`SELECT *`) en cada visita. Ahora trae una ventana de 13 meses (lo que realmente usa: 6 meses de gráfica, mes actual/anterior, recientes); si hay menos de 20 movimientos recientes completa con los últimos 20 (mismo resultado).
11. **[ARREGLADO] El planificador (cada minuto) podía solaparse** si un trabajo tardaba más de 60 s (SMTP lento) y duplicar correos/avisos. Ahora cada trabajo corre de a uno.
12. **[ARREGLADO] Sin compresión.** La app se sirve directo por el puerto 3100. Se activa gzip si el paquete `compression` está instalado (requiere `npm install`; sin él la app funciona igual).
13. **[PENDIENTE] Listados sin paginar:** Tareas, Calendario, Finanzas, Citas, Documentos, Cursos, Recetas y módulos hacen `SELECT * ... ` de todas las filas del usuario. Con años de uso crecerán sin límite. Requiere paginación o filtro por rango en cada pantalla (cambia la interfaz, por eso no se tocó sin acordarlo).
14. **[PENDIENTE] El Dashboard aún carga todas las tareas, eventos y hábitos** para calcular totales; mejorable con consultas de conteo.

## MEDIO

15. **[ARREGLADO] Fuga de memoria** en el límite de mensajes de Telegram (el mapa de chats crecía sin límite).
16. **[ARREGLADO] `guide.js` se leía del disco en cada petición**; ahora una vez.
17. **[ARREGLADO] Recursos estáticos sin caché larga ni versión;** ahora `?v=<arranque>` + 30 días (se renuevan solos en cada despliegue).
18. **[ARREGLADO] Enumeración de cuentas por tiempo de respuesta** en el login (ahora compara contra un hash falso si el correo no existe).
19. **[ARREGLADO] Código repetido:** cuatro bucles idénticos de migración de columnas unificados; scripts `tailwind.config` en línea (muertos tras quitar el CDN) eliminados; `app.log` sacado de git.
20. **[PENDIENTE] Registro revela si un correo ya existe** ("Ya existe una cuenta con ese correo"). Es un compromiso de usabilidad; la alternativa es confirmar por correo.
21. **[PENDIENTE] Sin Content-Security-Policy.** Las vistas usan scripts y estilos en línea; una CSP estricta exige mover ese código a archivos.
22. **[PENDIENTE] El token CSRF viaja en la URL de los formularios con archivos** (necesario porque el cuerpo aún no está leído al validar); queda en registros de acceso.
23. **[PENDIENTE] Contraseña mínima de 6 caracteres** y sin bloqueo por cuenta (solo 10 intentos/15 min por IP, en memoria: se reinicia con pm2).
24. **[PENDIENTE] `server.js` tiene ~1800 líneas** con las rutas mezcladas. Conviene separarlo en routers por módulo; es refactor mecánico pero grande.
25. **[PENDIENTE] Tipografía Inter desde Google Fonts** (bloquea render y envía la IP a un tercero). Alternativa: alojarla en `public/fonts`.
26. **[PENDIENTE] 5 `catch {}` vacíos** (errores tragados sin registro) y HTML pesado en Mi espacio (~53 KB de plantilla).

## BAJO / observaciones

- Código muerto: el análisis automático no encontró funciones sin referencias; solo `telegram.stop` exportada sin uso.
- Duplicación: cabeceras de `landing/login/register` comparten bloques; baja prioridad.
- `node-cron` figuraba como dependencia sin usarse (el planificador usa `setInterval`); dejarla o quitarla es seguro.
- `npm audit`: 0 vulnerabilidades.

## Cómo mantener el CSS

Tras añadir clases de Tailwind nuevas en vistas o JS: `npm install && npm run build:css` y subir `public/css/tw.css`. Sin reconstruir, las clases nuevas no existirán.

## Despliegue

```
cd /var/www/watchtower/repo/everydayos && git fetch origin claude/gifted-keller-xm2ovw && git merge --ff-only FETCH_HEAD && npm install --omit=dev && pm2 restart nexora nexora-admin
```
(`npm install` activa la compresión; los índices se crean en el primer arranque.)
