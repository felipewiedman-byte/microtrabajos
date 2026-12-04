# WATCHTOWER

MVP funcional: registro de cuenta, vigilancia real de URLs (precio, título/texto o página
completa), detección automática de cambios y centro de alertas (ALERTIA). Persistencia en
**MySQL/MariaDB**.

## Instalación en tu servidor (Ubuntu/Debian con MySQL o MariaDB ya instalado)

1. Sube y descomprime este zip en la carpeta donde guardas tus webs, por ejemplo:

```bash
mkdir -p /var/www/watchtower
cd /var/www/watchtower
unzip watchtower.zip
```

2. Instala Node.js si no lo tienes (v18 o superior):

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs
node -v
```

3. Crea la base de datos y las tablas (pide tu contraseña de root de MySQL):

```bash
mysql -u root -p < schema.sql
```

Esto crea la base `watchtower` con las tablas `users`, `sources` y `events`. Si prefieres
un usuario de aplicación en vez de usar root, crea uno:

```bash
mysql -u root -p -e "CREATE USER 'watchtower'@'localhost' IDENTIFIED BY 'PON_AQUI_UNA_CLAVE_SEGURA'; GRANT ALL PRIVILEGES ON watchtower.* TO 'watchtower'@'localhost'; FLUSH PRIVILEGES;"
```

4. Configura las variables de entorno:

```bash
cp .env.example .env
nano .env
```

Rellena con tus datos reales:

```
PORT=3000
SESSION_SECRET=genera-un-valor-aleatorio-largo-aqui
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=watchtower
DB_PASSWORD=PON_AQUI_UNA_CLAVE_SEGURA
DB_NAME=watchtower
```

5. Instala dependencias y arranca:

```bash
npm install --omit=dev
npm start
```

Deberías ver: `WATCHTOWER escuchando en http://localhost:3000`

6. Para probarlo rápido sin dominio ni Nginx: abre `http://TU_IP_DEL_SERVIDOR:3000` en el
   navegador (asegúrate de que el puerto 3000 esté abierto en el firewall, o usa un túnel
   SSH: `ssh -L 3000:localhost:3000 root@TU_IP`).

7. Para dejarlo corriendo en segundo plano de forma permanente, usa PM2:

```bash
npm install -g pm2
pm2 start server.js --name watchtower
pm2 save
pm2 startup
```

8. (Opcional) Para servirlo en un dominio real con HTTPS, pon Nginx delante como proxy
   inverso hacia `http://127.0.0.1:3000` y usa Certbot para el certificado SSL.

## Uso

Abre la URL, crea una cuenta en **Crear cuenta gratis**, y añade una fuente en **Mi Radar**
con la URL que quieras vigilar (precio, título o página completa). Un cron interno revisa
cada minuto qué fuentes están vencidas según su frecuencia y las comprueba automáticamente.
También puedes forzar una comprobación inmediata con el botón "Revisar" de cada fila.

## Qué es real aquí

- Autenticación con sesiones y contraseñas con bcrypt, guardada en MySQL.
- El motor de vigilancia hace peticiones HTTP reales a las URLs que añadas, con:
  - protección básica contra SSRF (bloquea localhost / IPs privadas),
  - extracción de precio por regex, extracción de `<title>`, o hash del contenido limpio,
  - detección de cambios comparando contra el último valor guardado,
  - generación de eventos/alertas reales en `Alertia`, persistidos en MySQL.
- Probado de extremo a extremo contra una instancia real de MariaDB: registro → sesión →
  alta de fuente → fetch HTTP real → detección de caída de precio → evento guardado.

## Qué falta para producción (siguientes fases, ver documento maestro)

- Colas (Redis/BullMQ) en vez de un cron simple en el mismo proceso, para escalar a miles
  de fuentes.
- Planes y límites de suscripción reales, pagos.
- Soporte de páginas con JavaScript (Playwright) para sitios dinámicos.
- Multiidioma, notificaciones por correo/Telegram, equipos y permisos.

## Tests

```bash
npm test
```
