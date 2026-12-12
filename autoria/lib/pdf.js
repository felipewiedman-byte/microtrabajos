const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { TYPES } = require('./labels');
const r2 = require('./r2');

// Logo subido en el admin (PNG o JPG; otros formatos caen al nombre del sitio)
async function loadMedia(v) {
  const m = /^media:([0-9a-f]{32}\.(png|jpe?g))$/.exec(v || ''); if (!m) return null;
  try { const o = await r2.getObject('site/' + m[1]); const ch = []; for await (const c of o.Body) ch.push(c); return Buffer.concat(ch); } catch { return null; }
}

const loadLogo = (S) => loadMedia(S.cert_logo || S.logo);

// Certificado A4 en streaming: no se guarda ningún archivo
async function certificatePdf(res, { r, coauthors, license, integrity, url, S, full = true }) {
  const qr = await QRCode.toBuffer(url, { margin: 1, width: 240 });
  const logo = await loadLogo(S); const bgImg = await loadMedia(S.cert_bg);
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: 'Certificado ' + r.code, Author: S.site_name } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="certificado-${r.code}.pdf"`);
  doc.pipe(res);
  const AC = /^#[0-9a-fA-F]{6}$/.test(S.accent || '') ? S.accent : '#1db954'; const INK = '#111111'; const W = 595;
  doc.rect(0, 0, W, 842).fill('#fbfaf6');
  // Marco y esquinas
  let custom = false;
  if (bgImg) { try { doc.image(bgImg, 0, 0, { width: W, height: 842 }); custom = true; } catch { custom = false; } }
  if (!custom) {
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
  }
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
  const rows = [['Autor / Titular', r.author + (r.author_role ? ' · ' + r.author_role : '')], ['Obra registrada', r.title, 'big'], ['Tipo de obra', (TYPES[r.type] || TYPES.otro)[0]]];
  for (const x of require('./rights').rows(r)) rows.push([x[0], x[1]]);
  if (coauthors.length) rows.push(['Coautores', coauthors.map((c) => `${c.name}${c.role ? ' (' + c.role + ')' : ''} — ${Number(c.percent)}%`).join('\n')]);
  rows.push(['Fecha de registro', new Date(r.registered_at).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'],
    ['Archivo', `${r.filename} · ${Number(r.size_bytes).toLocaleString('es-CO')} bytes`], ['Huella (SHA-256)', r.file_hash, 'mono'], ['ID de registro', r.code, 'bold'], ['Sello externo', r.anchor_text || 'Pendiente']);
  rows.push(['Sello de tiempo', r.has_tsr ? `Autoridad externa RFC 3161 (${r.tsa_name}) · ${new Date(r.tsa_time).toISOString().replace('T', ' ').slice(0, 19)} UTC` : 'En proceso']);
  if (r.sig) rows.push(['Firma digital', `Firmado por el servicio (Ed25519) · llave ${r.sig_kid.slice(0, 8)}`]);
  if (r.decl_ver) rows.push(['Declaración', 'El titular declaró ser autor o contar con autorización al registrar.']);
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
  const by = Math.min(qy + 160, 735); const ex = W / 2 - 24, ey = by - 4;
  { // emblema igual al de la web: escudo degradado + escudo oscuro + candado claro
    const sc = .55, ox = W / 2 - 60 * sc, oy = by - 8;
    doc.save().translate(ox, oy).scale(sc);
    const g1 = doc.linearGradient(0, 5, 0, 136); g1.stop(0, '#5dff9a').stop(.55, '#1ed760').stop(1, '#0c6b33');
    doc.path('M60 5 L109 23 V69 C109 101 89 123 60 136 C31 123 11 101 11 69 V23 Z').lineWidth(1.6).fillAndStroke(g1, '#a6ffc7');
    const g2 = doc.linearGradient(0, 15, 0, 123); g2.stop(0, '#0f3a22').stop(1, '#06180d');
    doc.path('M60 15 L99 29.5 V68 C99 94 83 112 60 123 C37 112 21 94 21 68 V29.5 Z').lineWidth(1.4).fillAndStroke(g2, '#1ed760');
    const g3 = doc.linearGradient(0, 45, 0, 96); g3.stop(0, '#ffffff').stop(1, '#b9f5d0');
    doc.path('M46 62 V52 a14 14 0 0 1 28 0 V62').lineWidth(6.5).lineCap('round').stroke('#e8fff1');
    doc.roundedRect(37, 60, 46, 36, 5).fill(g3);
    doc.circle(60, 75.5, 5.2).fill('#08331a'); doc.roundedRect(57.7, 77, 4.6, 11, 2.3).fill('#08331a');
    doc.restore();
  }
  doc.rect(92, by + 26, 150, .8).fill(INK); doc.rect(353, by + 26, 150, .8).fill(INK);
  doc.font('Times-Bold').fontSize(10.5).fillColor(INK).text('Sello de integridad', 92, by + 31, { width: 150, align: 'center' });
  doc.font('Courier').fontSize(7).fillColor('#555555').text(`${r.entry_hash.slice(0, 16)}…${r.entry_hash.slice(-8)}`, 92, by + 44, { width: 150, align: 'center' });
  doc.font('Times-Bold').fontSize(10.5).fillColor(INK).text('Fecha de emisión', 353, by + 31, { width: 150, align: 'center' });
  doc.font('Times-Roman').fontSize(10).fillColor('#222222').text(new Date(r.registered_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }), 353, by + 44, { width: 150, align: 'center' });
  doc.font('Times-Italic').fontSize(8.2).fillColor('#444444').text(S.legal_notice || '', 90, by + 80, { width: 370, align: 'center', lineGap: 1 });
  if (!full) {   // plan gratuito: marca de agua y aviso (los registros hechos con plan de pago salen siempre limpios)
    doc.save().rotate(-35, { origin: [W / 2, 421] }).font('Helvetica-Bold').fontSize(64).fillColor('#000000').fillOpacity(0.07).text('PLAN GRATUITO', 0, 385, { width: W, align: 'center' }).restore();
    doc.font('Helvetica').fontSize(7.5).fillColor('#666666').text('Certificado del plan gratuito: sin descarga de sellos externos ni paquete de evidencia. El titular puede obtener la versión completa con un plan de pago.', 125, 750, { width: W - 250, align: 'center' });
  }
  doc.end();
}
module.exports = { certificatePdf };
