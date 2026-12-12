// Imagen de vista previa (1200x630) del certificado para WhatsApp, Facebook, X, etc.
const sharp = require('sharp');
const { TYPES } = require('./labels');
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
  // El título nunca invade el escudo (queda dentro de 880 px) ni alarga el diseño: baja de tamaño hasta caber en 2-3 líneas
  let fs = 58, tl = [];
  for (const f of [58, 52, 46, 42, 38]) { fs = f; tl = wrap(r.title, Math.floor(880 / (f * .6)), 99); if (tl.length <= 2) break; }
  if (tl.length > 2) tl = wrap(r.title, Math.floor(880 / (fs * .6)), 2);   // siempre máximo 2 líneas
  const tipo = String((TYPES[r.type] || TYPES.otro)[0] || "").replace(/\s*\(.*\)/, "").toUpperCase().slice(0, 24); const pw = Math.round(tipo.length * 15.5 + 36);
  const host = String(process.env.BASE_URL || '').replace(/^https?:\/\//, '').replace(/\/$/, ''); const main = 'www.' + (host.split('.').length > 2 ? host.split('.').slice(1).join('.') : host);
  let ic = await logoBuf(S, 'favicon', [84, 84]); if (!ic) ic = await logoBuf(S, 'cert_logo', [84, 84]);   // tu sello primero, y al lado el escudo
  const sx = 70, tx = ic ? 178 : 70;
  const nm = String(S.site_name || 'Autoría').split(/\s+[-–|]\s+/)[0].trim(); const name = esc(nm.length > 24 ? nm.slice(0, 23).trim() + '…' : nm);
  const cube = (cx, cy, z, o) => { const k = .866 * z; return `<g><polygon points="${cx},${cy - z} ${cx + k},${cy - z / 2} ${cx},${cy} ${cx - k},${cy - z / 2}" fill="${acc}" fill-opacity="${o * .55}" stroke="${acc}" stroke-opacity="${Math.min(1, o * 2.2)}" stroke-width="1.5"/><polygon points="${cx - k},${cy - z / 2} ${cx},${cy} ${cx},${cy + z} ${cx - k},${cy + z / 2}" fill="${acc}" fill-opacity="${o * .2}" stroke="${acc}" stroke-opacity="${Math.min(1, o * 2.2)}" stroke-width="1.5"/><polygon points="${cx + k},${cy - z / 2} ${cx},${cy} ${cx},${cy + z} ${cx + k},${cy + z / 2}" fill="${acc}" fill-opacity="${o * .38}" stroke="${acc}" stroke-opacity="${Math.min(1, o * 2.2)}" stroke-width="1.5"/></g>`; };
  const cubes = [[1110, 330, 80, .22], [860, 340, 95, .2], [1010, 470, 130, .32], [880, 520, 60, .16], [760, 150, 45, .1]].map((c) => cube(...c)).join('');
  const F = 'Inter,Arial,Helvetica,sans-serif';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><radialGradient id="g" cx="82%" cy="35%" r="70%"><stop offset="0" stop-color="${acc}" stop-opacity=".30"/><stop offset=".55" stop-color="${acc}" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><linearGradient id="b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${acc}"/><stop offset="1" stop-color="${acc}" stop-opacity="0"/></linearGradient></defs>
<rect width="1200" height="630" fill="#050505"/><rect width="1200" height="630" fill="url(#g)"/>${cubes}
<rect x="0" y="0" width="1200" height="6" fill="url(#b)"/>
<g transform="translate(985,30) scale(1.45)"><defs><linearGradient id="s1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5dff9a"/><stop offset=".55" stop-color="#1ed760"/><stop offset="1" stop-color="#0c6b33"/></linearGradient><linearGradient id="s2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f3a22"/><stop offset="1" stop-color="#06180d"/></linearGradient><linearGradient id="s3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#b9f5d0"/></linearGradient></defs><path d="M60 5 L109 23 V69 C109 101 89 123 60 136 C31 123 11 101 11 69 V23 Z" fill="url(#s1)" stroke="#a6ffc7" stroke-width="1.6"/><path d="M60 15 L99 29.5 V68 C99 94 83 112 60 123 C37 112 21 94 21 68 V29.5 Z" fill="url(#s2)" stroke="#1ed760" stroke-width="1.4"/><path d="M46 62 V52 a14 14 0 0 1 28 0 V62" fill="none" stroke="#e8fff1" stroke-width="6.5" stroke-linecap="round"/><rect x="37" y="60" width="46" height="36" rx="5" fill="url(#s3)"/><circle cx="60" cy="75.5" r="5.2" fill="#08331a"/><rect x="57.7" y="77" width="4.6" height="11" rx="2.3" fill="#08331a"/></g>
<text x="${tx}" y="60" font-family="${F}" font-size="26" font-weight="700" fill="${acc}" letter-spacing="4">OBRA REGISTRADA</text>
<text x="${tx}" y="95" font-family="${F}" font-size="23" fill="#9a9a9a">Certificado de registro · ${esc(fecha)}</text>
${tipo ? `<rect x="70" y="179" width="${pw}" height="34" rx="6" fill="${acc}" fill-opacity=".16" stroke="${acc}" stroke-opacity=".6" stroke-width="1.5"/><text x="${70 + pw / 2}" y="203" text-anchor="middle" font-family="${F}" font-size="19" font-weight="700" fill="${acc}" letter-spacing="2.5">${esc(tipo)}</text>` : ''}
${tl.map((l, i) => `<text x="70" y="${292 + i * 64}" font-family="${F}" font-size="${fs}" font-weight="800" fill="#fff">${esc(l)}</text>`).join('')}
<rect x="70" y="407" width="90" height="5" rx="2.5" fill="${acc}"/>
<text x="70" y="492" font-family="${F}" font-size="36" font-weight="700" fill="#fff">${esc(wrap(r.author, 40, 1)[0])}</text>${r.author_role ? `<text x="70" y="535" font-family="${F}" font-size="24" font-weight="600" fill="${acc}" letter-spacing="1">${esc(String(r.author_role).slice(0, 60).toUpperCase())}</text>` : ''}
<rect x="0" y="574" width="1200" height="56" fill="#000" fill-opacity=".72"/><rect x="0" y="626" width="1200" height="4" fill="${acc}"/><rect x="14" y="131" width="960" height="1.5" fill="url(#b)" fill-opacity=".8"/>
<text x="70" y="610" font-family="${F}" font-size="22" fill="#aaa">Código <tspan font-family="Courier New,monospace" font-weight="700" fill="#fff">${esc(r.code)}</tspan></text>
<text x="1130" y="610" text-anchor="end" font-family="${F}" font-size="22" fill="#fff" fill-opacity=".85">${esc(main)} <tspan fill="${acc}">·</tspan> <tspan fill="${acc}">${esc(host)}</tspan></text></svg>`;
  let img = sharp(Buffer.from(svg));
  const comp = [];
  if (ic) { const mi = await sharp(ic).metadata(); comp.push({ input: ic, left: 70 + Math.round((84 - mi.width) / 2), top: 24 + Math.round((84 - mi.height) / 2) }); }
  if (comp.length) img = img.composite(comp);
  return img.png({ compressionLevel: 9 }).toBuffer();
}
module.exports = { certImage };
