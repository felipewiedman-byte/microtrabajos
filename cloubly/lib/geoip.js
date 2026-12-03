// Ubicación aproximada (ciudad, país) de una IP al momento del registro: evidencia si hay que reportar abuso.
// Nunca bloquea el registro: si el servicio falla, tarda o no responde, la cuenta se crea igual, sin ubicación.
async function lookup(rawIp) {
  if (!rawIp || !/^[\d.:a-f]+$/i.test(rawIp) || /^(127\.|10\.|192\.168\.|::1$|x$)/.test(rawIp)) return '';
  try {
    const r = await fetch(`https://ipapi.co/${encodeURIComponent(rawIp)}/json/`, { signal: AbortSignal.timeout(3000) });
    if (!r.ok) return '';
    const j = await r.json();
    if (j.error) return '';
    return [j.city, j.region, j.country_name].filter(Boolean).join(', ').slice(0, 120);
  } catch { return ''; }
}
module.exports = { lookup };
