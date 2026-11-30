// Caché pequeña con vencimiento corto para respuestas públicas baratas de repetir pero costosas de calcular (agenda y demos).
const m = new Map(); const MAX = 2000;
function get(key) { const e = m.get(key); if (!e) return undefined; if (e.t < Date.now()) { m.delete(key); return undefined; } return e.v; }
function set(key, v, ttlMs) { if (m.size >= MAX) { const now = Date.now(); for (const [k, e] of m) if (e.t < now) m.delete(k); while (m.size >= MAX) m.delete(m.keys().next().value); } m.set(key, { v, t: Date.now() + ttlMs }); return v; }
const bustPrefix = (prefix) => { for (const k of m.keys()) if (k.startsWith(prefix)) m.delete(k); };
module.exports = { get, set, bustPrefix, size: () => m.size, clear: () => m.clear() };
