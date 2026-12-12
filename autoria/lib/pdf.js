const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { TYPES } = require('./labels');
const r2 = require('./r2');

// Logo subido en el admin (PNG o JPG; otros formatos caen al nombre del sitio)
async function loadLogo(S) {
  const m = /^media:([0-9a-f]{32}\.(png|jpe?g))$/.exec(S.logo || ''); if (!m) return null;
  try { const o = await r2.getObject('site/' + m[1]); const ch = []; for await (const c of o.Body) ch.push(c); return Buffer.concat(ch); } catch { return null; }
}

// Certificado A4 en streaming: no se guarda ningún archivo
async function certificatePdf(res, { r, coauthors, license, integrity, url, S }) {
  const qr = await QRCode.toBuffer(url, { margin: 1, width: 240 });
  const logo = await loadLogo(S);
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: 'Certificado ' + r.code, Author: S.site_name } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="certificado-${r.code}.pdf"`);
  doc.pipe(res);
  const AC = /^#[0-9a-fA-F]{6}$/.test(S.accent || '') ? S.accent : '#1db954'; const INK = '#111111'; const W = 595;
  doc.rect(0, 0, W, 842).fill('#fbfaf6');
  // Marco y esquinas
  // marca de agua: cubos isométricos translúcidos (como el banner)
  const cube = (cx, cy, z, o) => {
    const k = .866 * z;
    doc.save().fillOpacity(o * .5).strokeOpacity(o * 1.6).lineWidth(.8);
    doc.polygon([cx, cy - z], [cx + k, cy - z / 2], [cx, cy], [cx - k, cy - z / 2]).fillAndStroke(AC, AC);
    doc.polygon([cx - k, cy - z / 2], [cx, cy], [cx, cy + z], [cx - k, cy + z / 2]).fillOpacity(o * .25).fillAndStroke(AC, AC);
    doc.polygon([cx + k, cy - z / 2], [cx, cy], [cx, cy + z], [cx + k, cy + z / 2]).fillOpacity(o * .75).fillAndStroke(AC, AC);
    doc.restore();
  };
  [[430, 250, 46, .16], [500, 330, 34, .12], [380, 340, 40, .14], [440, 430, 52, .18], [520, 480, 36, .12], [150, 560, 40, .12], [230, 610, 48, .15], [110, 680, 34, .1], [330, 640, 38, .12], [200, 150, 30, .1], [90, 330, 36, .1], [480, 600, 44, .14]].forEach(c => cube(...c));
  doc.rect(18, 18, 559, 806).lineWidth(2).stroke(INK); doc.rect(25, 25, 545, 792).lineWidth(.8).stroke(AC);
  doc.polygon([18, 18], [152, 18], [18, 152]).fill(AC); doc.polygon([18, 18], [136, 18], [18, 136]).fill(INK);
  doc.polygon([577, 824], [443, 824], [577, 690]).fill(AC); doc.polygon([577, 824], [459, 824], [577, 706]).fill(INK);
  // Logo o nombre
  let y = 52;
  if (logo) { try { doc.image(logo, W / 2 - 110, y, { fit: [220, 62], align: 'center', valign: 'center' }); y += 70; } catch { y = textLogo(); } } else y = textLogo();
  function textLogo() { doc.font('Times-Bold').fontSize(26).fillColor(INK).text(S.site_name, 0, 62, { width: W, align: 'center' }); return 100; }
  doc.font('Helvetica-Bold').fontSize(8).fillColor(INK).text('REGISTRO DE OBRAS', 0, y + 2, { width: W, align: 'center', characterSpacing: 3.4 });
  doc.font('Times-Bold').fontSize(27).fillColor(INK).text('CERTIFICADO DE REGISTRO', 0, y + 34, { width: W, align: 'center', characterSpacing: .6 });
  doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text('DE AUTORÍA', 0, y + 70, { width: W, align: 'center', characterSpacing: 5 });
  doc.rect(W / 2 - 150, y + 75, 80, 1.6).fill(AC); doc.rect(W / 2 + 70, y + 75, 80, 1.6).fill(AC);
  doc.font('Times-Roman').fontSize(11).fillColor('#333333').text('Se certifica que la obra descrita a continuación fue registrada en nuestro libro encadenado, con constancia de su autoría, de su fecha y de la integridad de su contenido.', 100, y + 96, { width: 395, align: 'center', lineGap: 2 });
  // Tabla de datos
  y += 140;
  const rows = [['Autor / Titular', r.author], ['Obra registrada', r.title, 'big'], ['Tipo de obra', (TYPES[r.type] || TYPES.otro)[0]]];
  if (coauthors.length) rows.push(['Coautores', coauthors.map((c) => `${c.name}${c.role ? ' (' + c.role + ')' : ''} — ${Number(c.percent)}%`).join('\n')]);
  rows.push(['Fecha de registro', new Date(r.registered_at).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'],
    ['Archivo', `${r.filename} · ${Number(r.size_bytes).toLocaleString('es-CO')} bytes`], ['Huella (SHA-256)', r.file_hash, 'mono'], ['ID de registro', r.code, 'bold'], ['Sello externo', r.anchor_text || 'Pendiente']);
  if (r.ai_text) rows.push(['Uso de IA', r.ai_text]); if (license) rows.push(['Licencia', license]);
  rows.push(['Integridad', integrity && integrity.ok ? 'Registro íntegro' : 'Registro alterado', 'bold']);
  for (const [k, v, st] of rows) {
    const f = st === 'mono' ? 'Courier' : st === 'big' || st === 'bold' ? 'Times-Bold' : 'Times-Roman'; const fs = st === 'mono' ? 8.2 : st === 'big' ? 13 : 11;
    doc.font(f).fontSize(fs); const h = doc.heightOfString(String(v), { width: 270 });
    doc.font('Times-Bold').fontSize(11).fillColor(INK).text(k, 92, y, { width: 118 });
    doc.font('Times-Bold').fontSize(11).fillColor(AC).text('|', 214, y);
    doc.font(f).fontSize(fs).fillColor(st === 'mono' ? '#333333' : INK).text(String(v), 228, y + (st === 'big' ? -1 : 0), { width: 270 });
    y += Math.max(h, 13) + 6;
  }
  // Verificación
  doc.rect(110, y + 2, 375, .8).fill(INK);
  const qy = y + 14; doc.roundedRect(W / 2 - 45, qy, 90, 90, 6).lineWidth(1.6).stroke(INK); doc.image(qr, W / 2 - 39, qy + 6, { width: 78 });
  doc.roundedRect(W / 2 - 62, qy + 98, 124, 17, 3).fill(INK); doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#ffffff').text('VERIFICAR REGISTRO', 0, qy + 103, { width: W, align: 'center', characterSpacing: .6 });
  doc.font('Times-Roman').fontSize(9).fillColor('#222222').text(url.replace(/^https?:\/\//, ''), 0, qy + 120, { width: W, align: 'center' });
  // Escudo con candado (sin círculos) y bloques inferiores
  const by = Math.min(qy + 142, 735); const ex = W / 2 - 24, ey = by - 4;
  doc.path(`M${ex + 24} ${ey} L${ex + 48} ${ey + 10} L${ex + 48} ${ey + 29} C${ex + 48} ${ey + 43} ${ex + 36} ${ey + 53} ${ex + 24} ${ey + 57} C${ex + 12} ${ey + 53} ${ex} ${ey + 43} ${ex} ${ey + 29} L${ex} ${ey + 10} Z`).fill(AC);
  doc.roundedRect(ex + 15, ey + 27, 18, 14, 2.5).fill('#ffffff');
  doc.path(`M${ex + 18.5} ${ey + 27} L${ex + 18.5} ${ey + 22.5} C${ex + 18.5} ${ey + 13} ${ex + 29.5} ${ey + 13} ${ex + 29.5} ${ey + 22.5} L${ex + 29.5} ${ey + 27}`).lineWidth(2.6).stroke('#ffffff');
  doc.circle(ex + 24, ey + 33, 1.8).fill(INK);
  doc.rect(92, by + 26, 150, .8).fill(INK); doc.rect(353, by + 26, 150, .8).fill(INK);
  doc.font('Times-Bold').fontSize(10.5).fillColor(INK).text('Sello de integridad', 92, by + 31, { width: 150, align: 'center' });
  doc.font('Courier').fontSize(7).fillColor('#555555').text(`${r.entry_hash.slice(0, 16)}…${r.entry_hash.slice(-8)}`, 92, by + 44, { width: 150, align: 'center' });
  doc.font('Times-Bold').fontSize(10.5).fillColor(INK).text('Fecha de emisión', 353, by + 31, { width: 150, align: 'center' });
  doc.font('Times-Roman').fontSize(10).fillColor('#222222').text(new Date(r.registered_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }), 353, by + 44, { width: 150, align: 'center' });
  doc.font('Times-Italic').fontSize(8.2).fillColor('#444444').text(S.legal_notice || '', 90, by + 66, { width: 370, align: 'center', lineGap: 1 });
  doc.end();
}
module.exports = { certificatePdf };
