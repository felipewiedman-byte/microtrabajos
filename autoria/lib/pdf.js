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
// Tamaños de papel: carta (por defecto, el de Colombia), oficio y A4. El contenido se ajusta solo para que quepa siempre en UNA hoja.
const PAPEL = { carta: [612, 792], oficio: [612, 936], a4: [595, 842] };
async function certificatePdf(res, { r, coauthors, license, integrity, url, S, full = true, papel = 'carta' }) {
  const qr = await QRCode.toBuffer(url, { margin: 1, width: 240 });
  const logo = await loadLogo(S); const bgImg = await loadMedia(S.cert_bg);
  const [PW, PH] = PAPEL[papel] || PAPEL.carta;
  const doc = new PDFDocument({ size: [PW, PH], margin: 0, info: { Title: 'Certificado ' + r.code, Author: S.site_name } });
  doc.page.margins.bottom = -1e6;   // nunca saltar de hoja por sí solo
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="certificado-${r.code}.pdf"`);
  doc.pipe(res);
  const AC = /^#[0-9a-fA-F]{6}$/.test(S.accent || '') ? S.accent : '#1db954'; const INK = '#111111'; const W = 595;
  doc.rect(0, 0, PW, PH).fill('#fbfaf6');
  // Marco y esquinas
  let custom = false;
  if (bgImg) { try { doc.image(bgImg, 0, 0, { width: PW, height: PH }); custom = true; } catch { custom = false; } }
  if (!custom) {
  // marca de agua: cubos isométricos translúcidos (como el banner)
  const cube = (cx0, cy0, z, o) => {
    const cx = cx0 * PW / 595, cy = cy0 * PH / 842, k = .866 * z;
    doc.save().fillOpacity(o * .5).strokeOpacity(o * 1.6).lineWidth(.8);
    doc.polygon([cx, cy - z], [cx + k, cy - z / 2], [cx, cy], [cx - k, cy - z / 2]).fillAndStroke(AC, AC);
    doc.polygon([cx - k, cy - z / 2], [cx, cy], [cx, cy + z], [cx - k, cy + z / 2]).fillOpacity(o * .25).fillAndStroke(AC, AC);
    doc.polygon([cx + k, cy - z / 2], [cx, cy], [cx, cy + z], [cx + k, cy + z / 2]).fillOpacity(o * .75).fillAndStroke(AC, AC);
    doc.restore();
  };
  [[430, 250, 46, .16], [500, 330, 34, .12], [380, 340, 40, .14], [440, 430, 52, .18], [520, 480, 36, .12], [150, 560, 40, .12], [230, 610, 48, .15], [110, 680, 34, .1], [330, 640, 38, .12], [200, 150, 30, .1], [90, 330, 36, .1], [480, 600, 44, .14]].forEach(c => cube(...c));
  doc.rect(18, 18, PW - 36, PH - 36).lineWidth(2).stroke(INK); doc.rect(25, 25, PW - 50, PH - 50).lineWidth(.8).stroke(AC);
  doc.polygon([18, 18], [152, 18], [18, 152]).fill(AC); doc.polygon([18, 18], [136, 18], [18, 136]).fill(INK);
  doc.polygon([PW - 18, PH - 18], [PW - 152, PH - 18], [PW - 18, PH - 152]).fill(AC); doc.polygon([PW - 18, PH - 18], [PW - 136, PH - 18], [PW - 18, PH - 136]).fill(INK);
  }
  // Todo el contenido va en una función: se mide primero y se escala si hace falta para que quepa en una sola hoja
  const paint = (d) => {
    // Logo o nombre
    let y = 52;
    if (logo) { try { d.image(logo, W / 2 - 110, y, { fit: [220, 62], align: 'center', valign: 'center' }); y += 70; } catch { y = textLogo(); } } else y = textLogo();
    function textLogo() { d.font('Times-Bold').fontSize(26).fillColor(INK).text(S.site_name, 0, 62, { width: W, align: 'center' }); return 100; }
    d.font('Helvetica-Bold').fontSize(8).fillColor(INK).text('REGISTRO DE OBRAS', 0, y + 2, { width: W, align: 'center', characterSpacing: 3.4 });
    d.font('Times-Bold').fontSize(27).fillColor(INK).text('CERTIFICADO DE REGISTRO', 0, y + 34, { width: W, align: 'center', characterSpacing: .6 });
    d.font('Helvetica-Bold').fontSize(10).fillColor(INK).text('DE AUTORÍA', 0, y + 70, { width: W, align: 'center', characterSpacing: 5 });
    d.rect(W / 2 - 150, y + 75, 80, 1.6).fill(AC); d.rect(W / 2 + 70, y + 75, 80, 1.6).fill(AC);
    d.font('Times-Roman').fontSize(11).fillColor('#333333').text('Se certifica que la obra descrita a continuación fue registrada en nuestro libro encadenado, con constancia de su autoría, de su fecha y de la integridad de su contenido.', 100, y + 96, { width: 395, align: 'center', lineGap: 2 });
    // Tabla de datos
    y += 140;
    const rows = [['Autor / Titular', r.author + (r.author_role ? ' · ' + r.author_role : '')], ['Obra registrada', r.title, 'big'], ['Tipo de obra', (TYPES[r.type] || TYPES.otro)[0]]];
    for (const x of require('./rights').grouped(r)) rows.push([x[0], x[1]]);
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
      d.font(f).fontSize(fs); const h = d.heightOfString(String(v), { width: 270 });
      d.font('Times-Bold').fontSize(11).fillColor(INK).text(k, 92, y, { width: 118 });
      d.font('Times-Bold').fontSize(11).fillColor(AC).text('|', 214, y);
      d.font(f).fontSize(fs).fillColor(st === 'mono' ? '#333333' : INK).text(String(v), 228, y + (st === 'big' ? -1 : 0), { width: 270 });
      y += Math.max(h, 13) + 6;
    }
    // Verificación
    d.rect(110, y + 2, 375, .8).fill(INK);
    const qy = y + 14; d.roundedRect(W / 2 - 45, qy, 90, 90, 6).lineWidth(1.6).stroke(INK); d.image(qr, W / 2 - 39, qy + 6, { width: 78 });
    d.roundedRect(W / 2 - 62, qy + 98, 124, 17, 3).fill(INK); d.font('Helvetica-Bold').fontSize(7.5).fillColor('#ffffff').text('VERIFICAR REGISTRO', 0, qy + 103, { width: W, align: 'center', characterSpacing: .6 });
    d.font('Times-Roman').fontSize(9).fillColor('#222222').text(url.replace(/^https?:\/\//, ''), 0, qy + 120, { width: W, align: 'center' });
    // Escudo con candado (sin círculos) y bloques inferiores
    const by = qy + 160; const ex = W / 2 - 24, ey = by - 4;
    { // emblema igual al de la web: escudo degradado + escudo oscuro + candado claro
      const sc = .55, ox = W / 2 - 60 * sc, oy = by - 8;
      d.save().translate(ox, oy).scale(sc);
      const g1 = d.linearGradient(0, 5, 0, 136); g1.stop(0, '#5dff9a').stop(.55, '#1ed760').stop(1, '#0c6b33');
      d.path('M60 5 L109 23 V69 C109 101 89 123 60 136 C31 123 11 101 11 69 V23 Z').lineWidth(1.6).fillAndStroke(g1, '#a6ffc7');
      const g2 = d.linearGradient(0, 15, 0, 123); g2.stop(0, '#0f3a22').stop(1, '#06180d');
      d.path('M60 15 L99 29.5 V68 C99 94 83 112 60 123 C37 112 21 94 21 68 V29.5 Z').lineWidth(1.4).fillAndStroke(g2, '#1ed760');
      const g3 = d.linearGradient(0, 45, 0, 96); g3.stop(0, '#ffffff').stop(1, '#b9f5d0');
      d.path('M46 62 V52 a14 14 0 0 1 28 0 V62').lineWidth(6.5).lineCap('round').stroke('#e8fff1');
      d.roundedRect(37, 60, 46, 36, 5).fill(g3);
      d.circle(60, 75.5, 5.2).fill('#08331a'); d.roundedRect(57.7, 77, 4.6, 11, 2.3).fill('#08331a');
      d.restore();
    }
    d.rect(92, by + 26, 150, .8).fill(INK); d.rect(353, by + 26, 150, .8).fill(INK);
    d.font('Times-Bold').fontSize(10.5).fillColor(INK).text('Sello de integridad', 92, by + 31, { width: 150, align: 'center' });
    d.font('Courier').fontSize(7).fillColor('#555555').text(`${r.entry_hash.slice(0, 16)}…${r.entry_hash.slice(-8)}`, 92, by + 44, { width: 150, align: 'center' });
    d.font('Times-Bold').fontSize(10.5).fillColor(INK).text('Fecha de emisión', 353, by + 31, { width: 150, align: 'center' });
    d.font('Times-Roman').fontSize(10).fillColor('#222222').text(new Date(r.registered_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }), 353, by + 44, { width: 150, align: 'center' });
    d.font('Times-Italic').fontSize(8.2).fillColor('#444444').text(S.legal_notice || '', 90, by + 80, { width: 370, align: 'center', lineGap: 1 });
    return by + 80 + d.heightOfString(S.legal_notice || '', { width: 370, lineGap: 1 });

  };
  const medida = new PDFDocument({ size: [PW, 5000], margin: 0 }); medida.page.margins.bottom = -1e6;
  const fondo = paint(medida);                       // altura natural del contenido
  const tope = 40, base = PH - (full ? 44 : 84);                   // zona útil de la hoja
  const k = Math.min(1, (base - tope) / (fondo - 52 + 12));
  doc.save();
  doc.translate((PW - W) / 2 + W * (1 - k) / 2, 52 * (1 - k) + (k === 1 ? Math.max(0, Math.min(60, (base - fondo) / 2)) : 0)); doc.scale(k);
  paint(doc);
  doc.restore();
  if (!full) {   // plan gratuito: marca de agua y aviso (los registros hechos con plan de pago salen siempre limpios)
    doc.save().rotate(-35, { origin: [PW / 2, PH / 2] }).font('Helvetica-Bold').fontSize(64).fillColor('#000000').fillOpacity(0.07).text('PLAN GRATUITO', 0, PH / 2 - 36, { width: PW, align: 'center' }).restore();
    doc.font('Helvetica').fontSize(7.5).fillColor('#666666').text('Certificado del plan gratuito: sin descarga de sellos externos ni paquete de evidencia. El titular puede obtener la versión completa con un plan de pago.', (PW - (W - 250)) / 2, PH - 72, { width: W - 250, align: 'center' });
  }
  doc.end();
}
module.exports = { certificatePdf };
