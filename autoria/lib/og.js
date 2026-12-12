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
  const tl = wrap(r.title, 28, 3), fs = tl.length > 2 ? 50 : 60;
  const host = String(process.env.BASE_URL || '').replace(/^https?:\/\//, '').replace(/\/$/, ''); const main = 'www.' + (host.split('.').length > 2 ? host.split('.').slice(1).join('.') : host);
  let ic = await logoBuf(S, 'favicon', [84, 84]); if (!ic) ic = await logoBuf(S, 'cert_logo', [84, 84]);   // tu sello primero, y al lado el escudo
  const sx = ic ? 180 : 70;
  const nm = String(S.site_name || 'Autoría').split(/\s+[-–|]\s+/)[0].trim(); const name = esc(nm.length > 24 ? nm.slice(0, 23).trim() + '…' : nm);
  const cube = (cx, cy, z, o) => { const k = .866 * z; return `<g><polygon points="${cx},${cy - z} ${cx + k},${cy - z / 2} ${cx},${cy} ${cx - k},${cy - z / 2}" fill="${acc}" fill-opacity="${o * .55}" stroke="${acc}" stroke-opacity="${Math.min(1, o * 2.2)}" stroke-width="1.5"/><polygon points="${cx - k},${cy - z / 2} ${cx},${cy} ${cx},${cy + z} ${cx - k},${cy + z / 2}" fill="${acc}" fill-opacity="${o * .2}" stroke="${acc}" stroke-opacity="${Math.min(1, o * 2.2)}" stroke-width="1.5"/><polygon points="${cx + k},${cy - z / 2} ${cx},${cy} ${cx},${cy + z} ${cx + k},${cy + z / 2}" fill="${acc}" fill-opacity="${o * .38}" stroke="${acc}" stroke-opacity="${Math.min(1, o * 2.2)}" stroke-width="1.5"/></g>`; };
  const cubes = [[980, 150, 120, .3], [1110, 300, 80, .22], [860, 330, 95, .2], [1010, 470, 130, .32], [1150, 90, 60, .16], [760, 120, 50, .12], [900, 520, 60, .16]].map((c) => cube(...c)).join('');
  const F = 'Inter,Arial,Helvetica,sans-serif';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><radialGradient id="g" cx="82%" cy="35%" r="70%"><stop offset="0" stop-color="${acc}" stop-opacity=".30"/><stop offset=".55" stop-color="${acc}" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><linearGradient id="b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${acc}"/><stop offset="1" stop-color="${acc}" stop-opacity="0"/></linearGradient></defs>
<rect width="1200" height="630" fill="#050505"/><rect width="1200" height="630" fill="url(#g)"/>${cubes}
<rect x="0" y="0" width="1200" height="6" fill="url(#b)"/>
<g transform="translate(${sx},70)"><rect width="84" height="84" rx="12" fill="${acc}"/><path d="M42 16 L64 24 V44 C64 58 54 67 42 72 C30 67 20 58 20 44 V24 Z" fill="none" stroke="#000" stroke-width="5" stroke-linejoin="round"/><path d="M31 43 L39 51 L54 35" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>
<text x="${sx + 108}" y="105" font-family="${F}" font-size="26" font-weight="700" fill="${acc}" letter-spacing="4">OBRA REGISTRADA</text>
<text x="${sx + 108}" y="140" font-family="${F}" font-size="23" fill="#9a9a9a">Certificado de registro · ${esc(fecha)}</text>
${tl.map((l, i) => `<text x="70" y="${262 + i * (fs + 12)}" font-family="${F}" font-size="${fs}" font-weight="800" fill="#fff">${esc(l)}</text>`).join('')}
<rect x="70" y="${262 + tl.length * (fs + 12) - 10}" width="90" height="5" rx="2.5" fill="${acc}"/>
<text x="70" y="${262 + tl.length * (fs + 12) + 52}" font-family="${F}" font-size="36" font-weight="700" fill="#fff">${esc(wrap(r.author, 40, 1)[0])}</text>${r.author_role ? `<text x="70" y="${262 + tl.length * (fs + 12) + 90}" font-family="${F}" font-size="24" font-weight="600" fill="${acc}" letter-spacing="1">${esc(String(r.author_role).slice(0, 60).toUpperCase())}</text>` : ''}
<rect x="0" y="574" width="1200" height="56" fill="#000" fill-opacity=".72"/><rect x="0" y="574" width="1200" height="1.5" fill="${acc}" fill-opacity=".5"/>
<text x="70" y="610" font-family="${F}" font-size="22" fill="#aaa">Código <tspan font-family="Courier New,monospace" font-weight="700" fill="#fff">${esc(r.code)}</tspan></text>
<text x="1130" y="610" text-anchor="end" font-family="${F}" font-size="22" fill="#fff" fill-opacity=".85">${esc(main)} <tspan fill="${acc}">·</tspan> <tspan fill="${acc}">${esc(host)}</tspan></text></svg>`;
  let img = sharp(Buffer.from(svg));
  const comp = [];
  if (ic) { const mi = await sharp(ic).metadata(); comp.push({ input: ic, left: 70 + Math.round((84 - mi.width) / 2), top: 70 + Math.round((84 - mi.height) / 2) }); }
  if (comp.length) img = img.composite(comp);
  return img.png({ compressionLevel: 9 }).toBuffer();
}
module.exports = { certImage };
