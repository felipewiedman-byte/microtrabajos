// Imagen de vista previa (1200x630) del certificado para WhatsApp, Facebook, X, etc.
const sharp = require('sharp');
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function wrap(text, max, lines) {
  const w = String(text).split(/\s+/), out = []; let cur = '';
  for (const x of w) { if ((cur + ' ' + x).trim().length > max) { if (cur) out.push(cur); cur = x; } else cur = (cur + ' ' + x).trim(); }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].slice(0, max - 1).replace(/\s+\S*$/, '') + '…'; }
  return out;
}
async function logoBuf(S, key = 'logo', size = [360, 90]) {
  const m = /^media:([0-9a-f]{32}\.(png|jpe?g|webp))$/.exec(S[key] || ''); if (!m) return null;
  try { const o = await require('./r2').getObject('site/' + m[1]); const ch = []; for await (const c of o.Body) ch.push(c); return await sharp(Buffer.concat(ch)).resize({ width: size[0], height: size[1], fit: 'inside' }).png().toBuffer(); } catch { return null; }
}
async function certImage(S, r) {
  const acc = /^#[0-9a-f]{6}$/i.test(S.accent || '') ? S.accent : '#1ed760';
  const fecha = new Date(r.registered_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const tl = wrap(r.title, 28, 3), fs = tl.length > 2 ? 52 : 62;
  const lg = await logoBuf(S);
  let ic = await logoBuf(S, 'favicon', [84, 84]); if (!ic) ic = await logoBuf(S, 'cert_logo', [84, 84]);   // tu sello primero, y al lado el escudo
  const sx = ic ? 180 : 70;
  const nm = String(S.site_name || 'Autoría').split(/\s+[-–|]\s+/)[0].trim(); const name = esc(nm.length > 24 ? nm.slice(0, 23).trim() + '…' : nm);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#000"/><rect x="0" y="0" width="14" height="630" fill="${acc}"/>
<g transform="translate(${sx},100)"><rect width="84" height="84" rx="12" fill="${acc}"/><path d="M42 16 L64 24 V44 C64 58 54 67 42 72 C30 67 20 58 20 44 V24 Z" fill="none" stroke="#000" stroke-width="5" stroke-linejoin="round"/><path d="M31 43 L39 51 L54 35" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>
<text x="${sx + 110}" y="135" font-family="Inter,Arial,Helvetica,sans-serif" font-size="26" font-weight="700" fill="${acc}" letter-spacing="3">OBRA REGISTRADA</text>
<text x="${sx + 110}" y="172" font-family="Inter,Arial,Helvetica,sans-serif" font-size="24" fill="#9a9a9a">Certificado de registro · ${esc(fecha)}</text>
${tl.map((l, i) => `<text x="70" y="${275 + i * (fs + 10)}" font-family="Inter,Arial,Helvetica,sans-serif" font-size="${fs}" font-weight="700" fill="#fff">${esc(l)}</text>`).join('')}
<text x="70" y="${275 + tl.length * (fs + 10) + 10}" font-family="Inter,Arial,Helvetica,sans-serif" font-size="30" fill="#cfcfcf">de ${esc(wrap(r.author, 44, 1)[0])}</text>
<rect x="0" y="540" width="1200" height="90" fill="#0d0d0d"/>
<text x="70" y="594" font-family="Inter,Arial,Helvetica,sans-serif" font-size="24" fill="#9a9a9a">Código ${esc(r.code)} · Verifica este certificado</text>
${lg ? '' : `<text x="1130" y="596" text-anchor="end" font-family="Inter,Arial,Helvetica,sans-serif" font-size="32" font-weight="700" fill="#fff">${name}</text>`}</svg>`;
  let img = sharp(Buffer.from(svg));
  const comp = [];
  if (lg) { const m = await sharp(lg).metadata(); comp.push({ input: lg, left: 1130 - m.width, top: 585 - Math.round(m.height / 2) }); }
  if (ic) { const mi = await sharp(ic).metadata(); comp.push({ input: ic, left: 70 + Math.round((84 - mi.width) / 2), top: 100 + Math.round((84 - mi.height) / 2) }); }
  if (comp.length) img = img.composite(comp);
  return img.png({ compressionLevel: 9 }).toBuffer();
}
module.exports = { certImage };
