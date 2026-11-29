// Red de seguridad del servidor: un error inesperado se registra y el servicio sigue atendiendo; si se repite demasiado
// (5 en un minuto) se reinicia de forma ordenada para que pm2 lo levante limpio. También cierra bien al recibir SIGTERM/SIGINT.
let hits = [];
function install({ log = console.error, exit = process.exit, max = 5, windowMs = 60000 } = {}) {
  const tooMany = () => { const t = Date.now(); hits = hits.filter((x) => t - x < windowMs); hits.push(t); return hits.length >= max; };
  process.on('unhandledRejection', (e) => { log('[Vitrina] Promesa rechazada sin capturar (el servicio sigue):', e && e.stack ? e.stack : e); if (tooMany()) { log('[Vitrina] Demasiados errores seguidos: reinicio ordenado.'); exit(1); } });
  process.on('uncaughtException', (e) => { log('[Vitrina] Error no capturado (el servicio sigue):', e && e.stack ? e.stack : e); if (tooMany()) { log('[Vitrina] Demasiados errores seguidos: reinicio ordenado.'); exit(1); } });
}
// Cierre ordenado: deja de aceptar conexiones, espera las que están en curso (máx. 8 s) y cierra la base de datos.
function shutdown(server, closeDb, { log = console.log, exit = process.exit } = {}) {
  let done = false;
  const go = (sig) => { if (done) return; done = true; log(`[Vitrina] ${sig}: cerrando…`); const t = setTimeout(() => exit(0), 8000); t.unref(); try { server.close(() => { try { closeDb && closeDb(); } catch { /* ya cerrada */ } exit(0); }); } catch { exit(0); } };
  process.on('SIGTERM', () => go('SIGTERM')); process.on('SIGINT', () => go('SIGINT'));
}
module.exports = { install, shutdown, _reset: () => { hits = []; } };
