# Autoría

Registro de obras con sello de tiempo, libro encadenado de hashes y certificado público verificable. Node 22 + Express + MySQL 8.

## Puesta en marcha
```bash
cd autoria
DB_PASSWORD='una-clave-larga' ./scripts/crear-bd.sh   # crea la base "autoria", el usuario y las tablas
cp .env.example .env      # pon la misma clave en DB_PASSWORD, más SESSION_SECRET y las claves de R2
npm install
npm start                 # http://localhost:3100
```
Si en tu servidor no entras a MySQL con `mysql -u root`, usa `MYSQL_ADMIN="mysql -u tu_admin -p"` delante del comando.

## Actualizar una instalación existente
```bash
cd /var/www/autoria-repo && git pull && cd autoria
echo "SECRETS_KEY=$(openssl rand -hex 32)" >> .env      # solo la primera vez; no la cambies luego
npm install --omit=dev && npm run migrate && pm2 restart autoria --update-env
```
Crea tu cuenta en `/crear-cuenta` y conviértela en administradora: `node scripts/hacer-admin.js tu@correo.com`. Después entra a `/admin`.

## Administración (`/admin`)
Resumen, usuarios (plan, días de regalo, bloqueo, admin, clave), planes y precios (COP y USD), ajustes (nombre, logo, color, textos, SEO, claves de Mercado Pago y PayPal cifradas), pagos y auditoría del libro de registros.

## Almacenamiento: todo en Cloudflare R2 (nada en el disco del servidor)
1. En Cloudflare crea un bucket **privado** (p. ej. `autoria-obras`) y un token de API de R2 con permiso de lectura/escritura sobre ese bucket. Pon `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y `R2_BUCKET` en `.env`.
2. Configura CORS del bucket para que el navegador pueda subir directo:
```json
[{"AllowedOrigins":["https://TU-DOMINIO"],"AllowedMethods":["PUT"],"AllowedHeaders":["*"],"MaxAgeSeconds":3600}]
```
3. Flujo: el navegador pide una URL firmada (15 min) → sube el archivo directo a R2 → el servidor lee el objeto en streaming, comprueba que su SHA-256 coincide con la huella y recién entonces registra. Si no coincide, borra el objeto.
4. Las descargas solo las puede pedir el dueño (URL firmada de 5 min). MySQL guarda únicamente la huella, los metadatos y la clave del objeto.

## Cómo funciona
- La huella SHA-256 se calcula en el navegador por trozos (hash-wasm); el archivo no se sube. Guardar copia es opcional (va a R2) y el servidor recalcula la huella para comprobar que coincide.
- Cada registro encadena `entry_hash = SHA256(prev|file_hash|user|fecha_utc)`. Alterar cualquier fila rompe la cadena y el certificado lo muestra.
- `anchor_status/anchor_ref` están listos para anclar el último hash en OpenTimestamps o una TSA eIDAS (siguiente fase).
- `GET /api/verificar/:sha256` devuelve si un hash está registrado.

## Pendiente (fases siguientes)
Anclaje externo, licencias y pagos, detección de similitud, 2FA, PDF servidor, términos legales.
