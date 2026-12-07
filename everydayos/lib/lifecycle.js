'use strict';
// Ciclo de vida del proceso: un rechazo sin capturar se registra (no tumba el servicio) y, al recibir
// SIGTERM/SIGINT (pm2 restart), se dejan terminar las peticiones en curso y se cierra el pool de MySQL.
function installProcessGuards(name) {
  process.on('unhandledRejection', (err) => console.error(`[${name}] promesa rechazada sin capturar:`, err && err.stack ? err.stack : err));
}

function shutdownOnSignals(server, name, onClose) {
  let closing = false;
  const stop = (sig) => {
    if (closing) return;
    closing = true;
    console.log(`[${name}] ${sig}: cerrando…`);
    const force = setTimeout(() => process.exit(1), 10000);
    force.unref();
    server.close(async () => {
      try { if (onClose) await onClose(); } catch (e) { console.error(e.message); }
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}
module.exports = { installProcessGuards, shutdownOnSignals };
