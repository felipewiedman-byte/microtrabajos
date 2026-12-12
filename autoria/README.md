# Autoría

Registro de obras con sello de tiempo, libro encadenado de hashes y certificado público verificable. Node 22 + Express + MySQL 8.

## Puesta en marcha
```bash
cd autoria
cp .env.example .env      # rellena DB_* y SESSION_SECRET
mysql -e "CREATE DATABASE autoria CHARACTER SET utf8mb4; CREATE USER 'autoria'@'%' IDENTIFIED BY '...'; GRANT ALL ON autoria.* TO 'autoria'@'%';"
npm install
npm run migrate           # aplica schema.sql
npm start                 # http://localhost:3100
```

## Cómo funciona
- La huella SHA-256 se calcula en el navegador por trozos (hash-wasm); el archivo no se sube. Guardar copia es opcional y el servidor recalcula la huella para comprobar que coincide.
- Cada registro encadena `entry_hash = SHA256(prev|file_hash|user|fecha_utc)`. Alterar cualquier fila rompe la cadena y el certificado lo muestra.
- `anchor_status/anchor_ref` están listos para anclar el último hash en OpenTimestamps o una TSA eIDAS (siguiente fase).
- `GET /api/verificar/:sha256` devuelve si un hash está registrado.

## Pendiente (fases siguientes)
Anclaje externo, licencias y pagos, detección de similitud, 2FA, PDF servidor, términos legales.
