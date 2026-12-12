#!/usr/bin/env bash
# Crea la base de datos y el usuario de Autoría en tu MySQL/MariaDB y aplica el esquema.
# Uso:  DB_PASSWORD='una-clave-larga' ./scripts/crear-bd.sh
# Opcionales: DB_NAME (autoria) DB_USER (autoria) MYSQL_ADMIN="mysql -u root" (cómo entrar como administrador)
set -euo pipefail
: "${DB_PASSWORD:?Define DB_PASSWORD con la clave del usuario de la base de datos}"
DB_NAME="${DB_NAME:-autoria}"; DB_USER="${DB_USER:-autoria}"; MYSQL_ADMIN="${MYSQL_ADMIN:-mysql -u root}"
cd "$(dirname "$0")/.."
$MYSQL_ADMIN <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
CREATE USER IF NOT EXISTS '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASSWORD';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost', '$DB_USER'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL
echo "Base '$DB_NAME' creada. Ahora pon la clave en .env y ejecuta: npm run migrate"
: " Pon en .env: DB_NAME=$DB_NAME DB_USER=$DB_USER DB_PASSWORD=<la clave que usaste>"
