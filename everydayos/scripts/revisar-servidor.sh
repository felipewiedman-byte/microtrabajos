#!/usr/bin/env bash
# Revisión del servidor: quién consume CPU/RAM/disco y limpieza de copias de seguridad viejas.
#
#   scripts/revisar-servidor.sh             SOLO MIRA: informe + lista de copias que sobrarían (no borra nada)
#   scripts/revisar-servidor.sh --limpiar   además BORRA las copias viejas y deja la más reciente de cada tipo
#
# Carpetas de copias revisadas (cámbialas con BACKUP_DIRS="/ruta1 /ruta2"):
BACKUP_DIRS="${BACKUP_DIRS:-/root/backups_nexora /root/backups /var/backups/nexora}"
# Solo se consideran archivos que parecen copias de seguridad.
PATRON='.*\.(sql|sql\.gz|db|enc|tar|tar\.gz|tgz|zip|bak)$'
LIMPIAR=0; [ "${1:-}" = "--limpiar" ] && LIMPIAR=1

t() { printf '\n\033[1;36m== %s ==\033[0m\n' "$1"; }

t "SISTEMA"
uptime; echo
free -h
echo; df -h / /var /root 2>/dev/null | awk '!s[$0]++'

t "QUIÉN CONSUME MÁS (agrupado por programa)"
echo "Programa                 CPU%   RAM%   RAM(MB)  Procesos"
ps -eo comm,pcpu,pmem,rss --no-headers | awk '{c[$1]+=$2; m[$1]+=$3; r[$1]+=$4; n[$1]++} END{for(k in c) printf "%-22s %6.1f %6.1f %8.0f %8d\n", k, c[k], m[k], r[k]/1024, n[k]}' | sort -k3 -nr | head -12

t "TOP 10 PROCESOS POR RAM"
ps -eo pid,pcpu,pmem,rss,etime,args --sort=-rss --no-headers | head -10 | awk '{printf "%7s  cpu %5s%%  ram %5s%%  %6.0f MB  %s  ", $1,$2,$3,$4/1024,$5; for(i=6;i<=NF&&i<=9;i++) printf "%s ", $i; print ""}'

t "STREAMING / MEDIOS (si existen)"
ps -eo pid,pcpu,pmem,rss,args --no-headers | grep -Ei 'ffmpeg|icecast|liquidsoap|mediamtx|rtmp|nginx: worker|ezstream|obs|hls' | grep -v grep | awk '{printf "pid %s cpu %s%% ram %s%% %.0f MB  ", $1,$2,$3,$4/1024; for(i=5;i<=NF&&i<=8;i++) printf "%s ", $i; print ""}' | head -10
echo "(vacío = no hay procesos de streaming corriendo)"

t "NEXORA (pm2)"
if command -v pm2 >/dev/null 2>&1; then
  pm2 jlist 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{JSON.parse(s).forEach(p=>console.log(p.name.padEnd(22),(p.pm2_env.status||"").padEnd(8),"cpu",String(p.monit.cpu).padStart(3)+"%","ram",String(Math.round(p.monit.memory/1048576)).padStart(5)+" MB","reinicios",p.pm2_env.restart_time))}catch(e){console.log("pm2 sin datos")}})'
else echo "pm2 no está instalado"; fi

t "MYSQL"
if command -v mysql >/dev/null 2>&1; then
  mysql -N -e "SELECT table_schema, ROUND(SUM(data_length+index_length)/1048576,1) AS MB FROM information_schema.tables GROUP BY table_schema ORDER BY MB DESC LIMIT 8;" 2>/dev/null | awk '{printf "  %-24s %8s MB\n",$1,$2}'
  mysql -N -e "SHOW GLOBAL STATUS WHERE Variable_name IN ('Threads_connected','Threads_running','Slow_queries','Uptime');" 2>/dev/null | awk '{printf "  %-20s %s\n",$1,$2}'
  echo "  (si no sale nada: ejecuta como root con acceso a MySQL, o usa --defaults-file)"
else echo "cliente mysql no encontrado"; fi

t "DISCO: carpetas más pesadas"
du -xh --max-depth=2 /var /root /home /opt /srv /tmp 2>/dev/null | sort -rh | head -14
echo; echo "Logs:"; du -sh /var/log /root/.pm2/logs /var/log/journal 2>/dev/null

t "PUERTOS ABIERTOS"
(ss -tlnp 2>/dev/null || netstat -tlnp 2>/dev/null) | awk 'NR==1 || /LISTEN/' | awk '{print $4"\t"$NF}' | sort -u | head -20

t "COPIAS DE SEGURIDAD"
BORRAR=()
for d in $BACKUP_DIRS; do
  [ -d "$d" ] || continue
  echo "Carpeta: $d  ($(du -sh "$d" 2>/dev/null | cut -f1))"
  # Agrupa por nombre sin la fecha (p. ej. everydayos_20261201_031500.sql.gz -> "everydayos"); conserva el más nuevo de cada grupo.
  while IFS= read -r grupo; do
    mapfile -t arch < <(find "$d" -maxdepth 1 -type f -regextype posix-extended -regex "$PATRON" -printf '%T@ %p\n' | sort -rn | awk '{ $1=""; sub(/^ /,""); print }' | while read -r f; do b=$(basename "$f"); g=$(echo "$b" | sed -E 's/[-_.]?[0-9]{4}[-_]?[0-9]{2}[-_]?[0-9]{2}.*$//'); [ "$g" = "$grupo" ] && echo "$f"; done)
    [ "${#arch[@]}" -eq 0 ] && continue
    echo "  Tipo '$grupo': conservo -> $(basename "${arch[0]}")  ($(du -h "${arch[0]}" | cut -f1))"
    for f in "${arch[@]:1}"; do echo "     sobra: $(basename "$f")  ($(du -h "$f" | cut -f1))"; BORRAR+=("$f"); done
  done < <(find "$d" -maxdepth 1 -type f -regextype posix-extended -regex "$PATRON" -printf '%f\n' | sed -E 's/[-_.]?[0-9]{4}[-_]?[0-9]{2}[-_]?[0-9]{2}.*$//' | sort -u)
done
if [ "${#BORRAR[@]}" -eq 0 ]; then echo "No hay copias viejas que borrar."
elif [ "$LIMPIAR" -eq 1 ]; then
  echo; echo "Borrando ${#BORRAR[@]} copia(s) vieja(s)…"
  for f in "${BORRAR[@]}"; do rm -f -- "$f" && echo "  borrada: $f"; done
  echo "Listo. Quedó solo la más reciente de cada tipo."
else
  echo; echo ">> Sobran ${#BORRAR[@]} copia(s). No se borró nada. Para borrarlas: $0 --limpiar"
fi
echo "Copias en R2 (nube): se limpian solas con scripts/upload-backup.js; manual: node scripts/clean-r2-backups.js"
echo; echo "Revisión terminada."
