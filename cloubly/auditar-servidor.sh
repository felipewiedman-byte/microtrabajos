#!/bin/bash
# Auditoría SOLO LECTURA del Cloubly que está corriendo (no cambia nada, no muestra claves).
# Uso:  bash auditar-servidor.sh [carpeta_del_código] [carpeta_de_datos]
APP=${1:-/var/www/cloubly_d51}; DATA=${2:-/var/www/vitrina-app/data}
echo "== 1. Proceso =="; pm2 jlist 2>/dev/null | python3 -c "import sys,json,datetime;[print(p['name'],p['pm2_env']['status'],'reinicios:',p['pm2_env']['restart_time'],'RAM MB:',round(p['monit']['memory']/1048576),'desde',datetime.datetime.fromtimestamp(p['pm2_env']['pm_uptime']/1000)) for p in json.load(sys.stdin) if p['name']=='vitrina']" 2>/dev/null
echo; echo "== 2. Configuración (sin claves) =="; for k in BASE_URL COOKIE_SECURE TRUST_PROXY PORT DATA_DIR; do printf "%s=%s\n" $k "$(grep -E "^$k=" $APP/.env 2>/dev/null | cut -d= -f2-)"; done; node -v
echo; echo "== 3. Pagos y planes =="
node -e "
const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('$DATA/vitrina.db',{readOnly:true});
const q=(s,...p)=>d.prepare(s).all(...p);
const st=Object.fromEntries(q(\"select key,value from settings where key in ('plat_mp_on','plat_pp_on','plat_pp_mode','mp_enabled','trial_days')\").map(r=>[r.key,r.value]));
console.log('ajustes:',JSON.stringify(st));
console.log('claves de cobro guardadas (solo nombre y fecha):',JSON.stringify(q('select k,updated_at from app_secrets').map(r=>({k:r.k,guardada:new Date(r.updated_at).toISOString().slice(0,10)}))));
console.log('pedidos de plan por estado:',JSON.stringify(q('select provider,status,count(*) n from plan_orders group by 1,2')));
console.log('pendientes de más de 1 día (deberían ser 0):',q(\"select count(*) n from plan_orders where status='pending' and created_at<?\",Date.now()-86400000)[0].n);
console.log('pagados SIN plan activo (deberían ser 0):',q(\"select count(*) n from plan_orders o join users u on u.id=o.user_id where o.status='paid' and (u.plan_until is null or u.plan_until<o.paid_at)\")[0].n);
console.log('últimos 5 pagos:',JSON.stringify(q('select id,provider,status,amount,currency,created_at,paid_at from plan_orders order by id desc limit 5').map(r=>({...r,created_at:new Date(r.created_at).toISOString(),paid_at:r.paid_at?new Date(r.paid_at).toISOString():null}))));
console.log('planes activos:',JSON.stringify(q(\"select plan,count(*) n from users where role='owner' group by 1\")));
console.log('pedidos de tiendas con pago pendiente (24 h):',q(\"select count(*) n from orders where pay_status='pending' and created_at>?\",Date.now()-86400000)[0].n);
console.log('integridad:',q('pragma integrity_check')[0].integrity_check,'· tamaño MB:',require('fs').statSync('$DATA/vitrina.db').size/1048576|0);
" 2>&1 | grep -v Warning | grep -v trace-warn
echo; echo "== 3b. ¿Llegan los avisos de Mercado Pago? (debe decir 200) =="; curl -s -o /dev/null -w "webhook: %{http_code}\n" -X POST "$(grep -E '^BASE_URL=' $APP/.env | cut -d= -f2-)/webhooks/mp-plan?data.id=1"
echo; echo "== 4. Errores recientes del registro =="; pm2 logs vitrina --lines 400 --nostream 2>/dev/null | grep -iE "error|falló|webhook|revisión de pago|uncaught|ENOENT|SQLITE" | tail -15
echo; echo "== 5. Respaldos de la base =="; ls -la --time-style=long-iso $DATA/backups 2>/dev/null | tail -3 | awk '{print $6,$7,$5,$8}'
echo; echo "== 6. Huellas del código que corre =="; (cd $APP && sha256sum server.js routes/*.js lib/platpay.js lib/orders.js lib/mp.js lib/pp.js lib/reconcile.js 2>/dev/null)
