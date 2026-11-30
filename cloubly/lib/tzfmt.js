// Un formateador de fechas por zona horaria: crear uno cuesta ~10 veces más que usarlo, y la agenda lo pide decenas de veces por petición.
const cache = new Map();
function get(tz, withSeconds) {
  const k = (withSeconds ? 's|' : 'm|') + tz;
  if (cache.has(k)) return cache.get(k);
  let f = null;
  try { f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', ...(withSeconds ? { second: '2-digit' } : {}), hourCycle: 'h23' }); } catch { f = null; } // zona inválida: se recuerda como null
  if (cache.size > 300) cache.clear();
  cache.set(k, f); return f;
}
module.exports = { get, size: () => cache.size };
