#!/usr/bin/env bash
# Backup diario de la base de NEXORA con retención.
# La clave NO va en el comando: se lee de un archivo de opciones de MySQL
# (por defecto /root/.nexora-backup.cnf, permisos 600):
#
#   [client]
#   user=everydayos
#   password=TU_CLAVE
#
# Además sube cada backup a Cloudflare R2 (bucket PRIVADO definido en
# site_settings.r2_backup_bucket, ver scripts/upload-backup.js).
#
# Uso:  scripts/backup-mysql.sh
# Cron (todos los días 03:15):
#   15 3 * * * /var/www/watchtower/repo/everydayos/scripts/backup-mysql.sh >> /var/log/nexora-backup.log 2>&1
set -euo pipefail

DB_NAME="${DB_NAME:-everydayos}"
BACKUP_DIR="${BACKUP_DIR:-/root/backups_nexora}"
DEFAULTS_FILE="${DEFAULTS_FILE:-/root/.nexora-backup.cnf}"
KEEP_DAYS="${KEEP_DAYS:-14}"

[ -f "$DEFAULTS_FILE" ] || { echo "Falta $DEFAULTS_FILE (ver cabecera del script)" >&2; exit 1; }
perm=$(stat -c '%a' "$DEFAULTS_FILE")
[ "$perm" = "600" ] || { echo "Permisos de $DEFAULTS_FILE deben ser 600 (son $perm): chmod 600 $DEFAULTS_FILE" >&2; exit 1; }

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
out="$BACKUP_DIR/${DB_NAME}_$(date +%Y%m%d_%H%M%S).sql.gz"
tmp="$out.partial"

mysqldump --defaults-extra-file="$DEFAULTS_FILE" --single-transaction --routines --events --triggers "$DB_NAME" | gzip -9 > "$tmp"
# Verifica que el gzip es íntegro y no está vacío antes de dar el backup por bueno.
gzip -t "$tmp" && [ "$(stat -c '%s' "$tmp")" -gt 200 ] || { rm -f "$tmp"; echo "Backup inválido" >&2; exit 1; }
mv "$tmp" "$out"
chmod 600 "$out"

find "$BACKUP_DIR" -maxdepth 1 -name "${DB_NAME}_*.sql.gz" -mtime +"$KEEP_DAYS" -delete
echo "$(date '+%F %T') OK local $out ($(du -h "$out" | cut -f1))"

# Copia fuera del servidor: Cloudflare R2 (bucket privado). Si falla, el backup
# local se conserva y el script termina con error para que se note en el log.
# Desactívalo con UPLOAD_R2=0.
if [ "${UPLOAD_R2:-1}" = "1" ]; then
  node "$(dirname "$0")/upload-backup.js" "$out"
fi
