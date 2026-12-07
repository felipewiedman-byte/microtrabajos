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
KEEP_COUNT="${KEEP_COUNT:-7}"   # backups locales de la base a conservar (una semana de diarios)
UPLOADS_DIR="${UPLOADS_DIR:-$(cd "$(dirname "$0")/.." && pwd)/uploads}"   # documentos y fotos de usuarios
KEEP_UPLOADS="${KEEP_UPLOADS:-4}"   # copias locales de uploads/ (una por semana)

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

# Retención local: solo los KEEP_COUNT más recientes de este script; no toca otros archivos.
ls -1t "$BACKUP_DIR"/${DB_NAME}_[0-9]*_[0-9]*.sql.gz 2>/dev/null | tail -n +$((KEEP_COUNT + 1)) | xargs -r rm -f --
echo "$(date '+%F %T') OK local $out ($(du -h "$out" | cut -f1))"

# Copia fuera del servidor: Cloudflare R2. Se CIFRA con AES-256 antes de subir
# (el bucket de imágenes es público; sin la clave el archivo es ilegible).
# La clave vive solo en el servidor: GUARDA UNA COPIA en tu gestor de claves,
# sin ella no se pueden restaurar los backups de R2. Desactiva con UPLOAD_R2=0.
KEY_FILE="${BACKUP_KEY_FILE:-/root/.nexora-backup.key}"
if [ "${UPLOAD_R2:-1}" = "1" ]; then
  [ -f "$KEY_FILE" ] || { echo "Falta $KEY_FILE. Créala una vez: openssl rand -base64 48 > $KEY_FILE && chmod 600 $KEY_FILE" >&2; exit 1; }
  [ "$(stat -c '%a' "$KEY_FILE")" = "600" ] || { echo "Permisos de $KEY_FILE deben ser 600" >&2; exit 1; }
  enc="$BACKUP_DIR/$(basename "$out" .sql.gz)_$(openssl rand -hex 8).sql.gz.enc"
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$out" -out "$enc" -pass "file:$KEY_FILE"
  chmod 600 "$enc"
  trap 'rm -f "$enc"' EXIT
  node "$(dirname "$0")/upload-backup.js" "$enc"
fi

# Archivos de usuarios (uploads/: documentos, fotos): una copia semanal (domingos) o cuando se pide con BACKUP_UPLOADS=1.
# Antes solo se respaldaba la base de datos y los documentos subidos no tenían copia.
if [ -d "$UPLOADS_DIR" ] && { [ "${BACKUP_UPLOADS:-0}" = "1" ] || [ "$(date +%u)" = "7" ]; }; then
  up="$BACKUP_DIR/${DB_NAME}_uploads_$(date +%Y%m%d_%H%M%S).tar.gz"
  tar -czf "$up.partial" -C "$(dirname "$UPLOADS_DIR")" "$(basename "$UPLOADS_DIR")" && gzip -t "$up.partial" && mv "$up.partial" "$up" && chmod 600 "$up"
  ls -1t "$BACKUP_DIR"/${DB_NAME}_uploads_[0-9]*_[0-9]*.tar.gz 2>/dev/null | tail -n +$((KEEP_UPLOADS + 1)) | xargs -r rm -f --
  echo "$(date '+%F %T') OK uploads $up ($(du -h "$up" | cut -f1))"
  if [ "${UPLOAD_R2:-1}" = "1" ]; then
    encu="$BACKUP_DIR/$(basename "$up" .tar.gz)_$(openssl rand -hex 8).tar.gz.enc"
    openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$up" -out "$encu" -pass "file:$KEY_FILE"
    chmod 600 "$encu"
    trap 'rm -f "$enc" "$encu"' EXIT
    node "$(dirname "$0")/upload-backup.js" "$encu"
  fi
fi

# Restaurar un backup de R2 (descifrar y cargar):
#   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in ARCHIVO.sql.gz.enc -pass file:/root/.nexora-backup.key | gunzip | mysql -u USUARIO -p BASE
