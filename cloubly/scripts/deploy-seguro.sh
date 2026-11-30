#!/bin/bash
# Instalación segura de una versión nueva de Cloubly.
# Uso (desde la carpeta NUEVA, ya con unzip y npm ci):   bash scripts/deploy-seguro.sh
#   1) hace un respaldo de la versión actual,
#   2) prueba la nueva en otro puerto con UNA COPIA de tus datos (sin correos, pagos ni respaldos),
#   3) solo si responde bien, cambia pm2 a la nueva,
#   4) si no responde en 30 s, vuelve solo a la anterior.
# Tu sitio no se toca hasta que la prueba (paso 2) pasa.
set -u
APP="${APP:-vitrina}"
NEW="$(cd "$(dirname "$0")/.." && pwd)"
OLD="$(pm2 show "$APP" 2>/dev/null | grep 'exec cwd' | awk -F'│' '{gsub(/ /,"",$3); print $3}')"
[ -n "$OLD" ] || { echo "✗ No encuentro la app '$APP' en pm2. No hice nada."; exit 1; }
[ "$OLD" != "$NEW" ] || { echo "✗ Esa carpeta ya es la versión activa. Ejecútalo desde la carpeta NUEVA."; exit 1; }
[ -f "$NEW/.env" ] || { cp "$OLD/.env" "$NEW/.env" && chmod 600 "$NEW/.env"; }
get() { grep -E "^$1=" "$NEW/.env" | head -1 | cut -d= -f2- | tr -d '\r"'"'"; }
DATA="$(get DATA_DIR)"; PORT="$(get PORT)"; PORT="${PORT:-3006}"; BASE="$(get BASE_URL)"
[ -f "$DATA/vitrina.db" ] || { echo "✗ No encuentro la base de datos en '$DATA'. No hice nada."; exit 1; }
cd "$NEW" || exit 1
[ -d node_modules ] || npm ci --omit=dev || { echo "✗ Falló npm ci. No hice nada."; exit 1; }

echo "1/4  Respaldo de la base de datos actual…"
BK="${BACKUP_DIR:-/root/backups}"; mkdir -p "$BK"; SNAP="$BK/antes-de-instalar-$(date +%F_%H%M%S).db"
node -e "const {DatabaseSync}=require('node:sqlite');const s=new DatabaseSync(process.argv[1],{readOnly:true});s.exec(\"VACUUM INTO '\"+process.argv[2].replace(/'/g,\"''\")+\"'\");" "$DATA/vitrina.db" "$SNAP" 2>/dev/null && [ -s "$SNAP" ] || { echo "✗ Falló el respaldo: no continúo. Tu sitio sigue igual."; exit 1; }
echo "     ✓ $SNAP"

echo "2/4  Probando la versión nueva con una copia de tus datos (puerto 3099)…"
TMP="$(mktemp -d)"; mkdir -p "$TMP/data/uploads"
# Copia consistente de la base de datos (sin interrumpir el sitio); si falla, copia simple.
node -e "const {DatabaseSync}=require('node:sqlite');const s=new DatabaseSync(process.argv[1],{readOnly:true});s.exec(\"VACUUM INTO '\"+process.argv[2].replace(/'/g,\"''\")+\"'\");" "$DATA/vitrina.db" "$TMP/data/vitrina.db" 2>/dev/null || cp "$DATA"/vitrina.db* "$TMP/data/"
env -i PATH="$PATH" NODE_ENV=production PORT=3099 DATA_DIR="$TMP/data" BASE_URL=http://127.0.0.1:3099 SESSION_SECRET=prueba-prueba-prueba-prueba-prueba-12345 ADMIN_EMAIL=prueba@prueba.test ADMIN_PASSWORD=prueba-prueba-12345 node server.js > "$TMP/test.log" 2>&1 &
TP=$!
ok=0
for i in $(seq 1 25); do sleep 1; [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3099/planes)" = 200 ] && { ok=1; break; }; done
if [ $ok = 1 ]; then for u in / /registro /demo /ingresar; do [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:3099$u")" = 200 ] || { ok=0; echo "   falló $u"; }; done; fi
kill "$TP" 2>/dev/null; wait "$TP" 2>/dev/null
if [ $ok != 1 ]; then echo "✗ La versión nueva NO pasó la prueba. Tu sitio sigue exactamente igual. Detalle:"; tail -25 "$TMP/test.log"; rm -rf "$TMP"; exit 1; fi
rm -rf "$TMP"; echo "     ✓ Pasó la prueba"

echo "3/4  Cambiando a la versión nueva…"
# TRUST_PROXY: manda el valor del .env; una variable vieja exportada en la terminal ya no lo pisa (dotenv nunca sobrescribe el entorno).
TP="$(get TRUST_PROXY)"; if [ -n "$TP" ]; then export TRUST_PROXY="$TP"; else unset TRUST_PROXY; fi
pm2 stop "$APP" >/dev/null 2>&1; pm2 delete "$APP" >/dev/null 2>&1
pm2 start server.js --name "$APP" --max-memory-restart 350M >/dev/null 2>&1
ok=0
for i in $(seq 1 30); do sleep 1; [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/planes")" = 200 ] && { ok=1; break; }; done
if [ $ok != 1 ]; then
  echo "✗ La nueva no respondió en 30 s: vuelvo a la versión anterior."
  pm2 delete "$APP" >/dev/null 2>&1
  ( cd "$OLD" && pm2 start server.js --name "$APP" --max-memory-restart 350M >/dev/null 2>&1 )
  pm2 save >/dev/null 2>&1; sleep 3
  echo "   versión anterior: $(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/planes")"
  pm2 logs "$APP" --lines 20 --nostream 2>/dev/null | tail -20
  exit 1
fi
pm2 save >/dev/null 2>&1

echo "4/4  Verificando el sitio público…"
systemctl reload apache2 >/dev/null 2>&1   # evita que Apache siga marcando la app como caída tras el reinicio
pub="000"; for i in 1 2 3 4 5 6 7 8; do sleep 2; pub="$(curl -s -o /dev/null -w '%{http_code}' "${BASE:-http://127.0.0.1:$PORT}/planes")"; [ "$pub" = 200 ] && break; done
echo "     sitio público: $pub"
echo "✓ Listo. Versión activa: $NEW"
echo "  Para volver atrás: pm2 delete $APP; cd $OLD && pm2 start server.js --name $APP --max-memory-restart 350M && pm2 save"
