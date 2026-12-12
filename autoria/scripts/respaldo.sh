#!/bin/bash
# Respaldo diario de Autoría: base de datos comprimida (local + copia cifrada en tu R2) y copia del .env (solo local).
# Uso:  bash scripts/respaldo.sh            (guarda en /var/backups/autoria y conserva los últimos 3 días en este servidor; en R2 solo la última copia)
#       DESTINO=/otra/ruta DIAS=30 bash scripts/respaldo.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DESTINO="${DESTINO:-/var/backups/autoria}"; DIAS="${DIAS:-3}"
[ -f .env ] || { echo "No encuentro .env en $(pwd)"; exit 1; }
set -a; . ./.env; set +a
DUMP="$(command -v mysqldump || command -v mariadb-dump || true)"; [ -n "$DUMP" ] || { echo "Falta mysqldump (apt install mariadb-client)"; exit 1; }
umask 077; mkdir -p "$DESTINO"
F="$(date -u +%Y%m%d-%H%M%S)"
# La clave va en un archivo temporal, no en la línea de comandos (no aparece en 'ps')
CNF="$(mktemp)"; trap 'rm -f "$CNF"' EXIT
printf '[client]\nuser=%s\npassword=%s\nhost=%s\nport=%s\n' "$DB_USER" "$DB_PASSWORD" "${DB_HOST:-127.0.0.1}" "${DB_PORT:-3306}" > "$CNF"
"$DUMP" --defaults-extra-file="$CNF" --single-transaction --routines --default-character-set=utf8mb4 "$DB_NAME" | gzip -9 > "$DESTINO/autoria-$F.sql.gz"
# Comprueba que el archivo se pueda leer y que no esté vacío
gzip -t "$DESTINO/autoria-$F.sql.gz"
[ "$(gzip -dc "$DESTINO/autoria-$F.sql.gz" | head -c 2000 | grep -c 'CREATE TABLE\|MariaDB dump\|MySQL dump')" -ge 1 ] || { echo "El respaldo salió vacío o dañado"; exit 1; }
cp .env "$DESTINO/env-$F.bak"
find "$DESTINO" \( -name 'autoria-*.sql.gz' -o -name 'env-*.bak' \) -mtime +"$DIAS" -delete
# Copia en tu R2 (cifrada). Si falla, el respaldo local queda guardado y el script avisa con código 2.
if [ -n "${R2_BUCKET:-}" ] && [ -n "${R2_ACCESS_KEY_ID:-}" ] && [ "${SIN_R2:-0}" != "1" ]; then
  node scripts/respaldo-r2.js subir "$DESTINO/autoria-$F.sql.gz" || { echo "AVISO: el respaldo local está bien, pero NO se pudo subir a R2"; exit 2; }
fi
echo "OK: $DESTINO/autoria-$F.sql.gz ($(du -h "$DESTINO/autoria-$F.sql.gz" | cut -f1))"
