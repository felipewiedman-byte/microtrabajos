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
async function certificatePdf(res, { r, coauthors, license, integrity, proof = [], url, S, full = true, papel = 'carta' }) {
  const qr = await QRCode.toBuffer(url, { margin: 1, width: 240 });
  const logo = await loadLogo(S); let brandLogo = null; if (r.brand) { try { const o = await r2.getObject('brands/' + Number(r.user_id) + '.png'); const ch = []; for await (const c of o.Body) ch.push(c); brandLogo = Buffer.concat(ch); } catch { brandLogo = null; } } const bgImg = await loadMedia(S.cert_bg);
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
  }
  // Todo el contenido va en una función: se mide primero y se escala si hace falta para que quepa en una sola hoja
  const paint = (d, GAP) => {
    const CX = 261;   // CX: centro del encabezado (deja libre la esquina derecha para el QR)
    // QR arriba a la derecha, con su código
    const qx = PW - 138;
    d.roundedRect(qx, 40, 86, 86, 6).lineWidth(1.4).stroke(INK); d.image(qr, qx + 5, 45, { width: 76 });
    d.roundedRect(qx - 2, 129, 90, 14, 3).fill(INK); d.font('Helvetica-Bold').fontSize(6.5).fillColor('#ffffff').text('VERIFICAR REGISTRO', qx - 2, 133.5, { width: 90, align: 'center', characterSpacing: .5 });
    d.font('Courier-Bold').fontSize(8).fillColor(INK).text(r.code, qx - 14, 148, { width: 114, align: 'center' });
    d.font('Times-Roman').fontSize(6.8).fillColor('#444444').text(url.replace(/^https?:\/\//, ''), qx - 14, 160, { width: 114, align: 'center' });
    // Logo o nombre (alineado a la izquierda, como todo lo demás)
    const LX = 62; let y = 44;
    if (logo) { try { d.image(logo, LX, y, { fit: [200, 56], align: 'left', valign: 'center' }); y += 66; } catch { y = textLogo(); } } else y = textLogo();
    if (r.brand) { // marca del sello que emite el registro: a la derecha del logo de la plataforma, sin tocar el resto del diseño
      let bx = LX + 215; try { if (brandLogo) d.image(brandLogo, bx, 44, { fit: [150, 40], align: 'left', valign: 'center' }); } catch {}
      d.font('Helvetica-Bold').fontSize(8).fillColor(INK).text(String(r.brand), bx, brandLogo ? 86 : 58, { width: 170, lineBreak: false, ellipsis: true });
    }
    function textLogo() { d.font('Times-Bold').fontSize(24).fillColor(INK).text(S.site_name, LX, 50, { width: 340 }); return 88; }
    d.font('Helvetica-Bold').fontSize(8).fillColor(INK).text('REGISTRO DE OBRAS', LX, y, { width: 340, characterSpacing: 3.4 });
    d.font('Times-Bold').fontSize(26).fillColor(INK).text('CERTIFICADO DE REGISTRO', LX, y + 16, { width: 380, characterSpacing: .4 });
    d.font('Helvetica-Bold').fontSize(10).fillColor(INK).text('DE AUTORÍA', LX, y + 50, { width: 340, characterSpacing: 5 });
    d.rect(LX, y + 66, 80, 2).fill(AC);
    d.font('Times-Roman').fontSize(10.5).fillColor('#333333').text('Se certifica que la obra descrita a continuación fue registrada en nuestro libro encadenado, con constancia de su autoría, de su fecha y de la integridad de su contenido.', LX, Math.max(y + 82, 178), { width: PW - 124, align: 'left', lineGap: 2 });
    // Datos: dos columnas (etiqueta arriba, valor abajo, letra grande)
    y = Math.max(y + 82, 178) + 44;
    const L0 = 62, CW = (PW - 124 - 18) / 2, R0 = L0 + CW + 18, FW = PW - 124;
    const cell = (x, w, yy, k, v, st) => {
      const f = st === 'mono' ? 'Courier' : st === 'big' || st === 'bold' ? 'Times-Bold' : 'Times-Roman'; const fs = st === 'mono' ? 8.6 : st === 'big' ? 15 : 12;
      d.font('Helvetica-Bold').fontSize(7).fillColor(AC).text(String(k).toUpperCase(), x, yy, { width: w, characterSpacing: .8 });
      d.font(f).fontSize(fs).fillColor(st === 'mono' ? '#333333' : INK).text(String(v), x, yy + 10, { width: w });
      return 10 + d.heightOfString(String(v), { width: w });
    };
    const hh = (k, v, st, w) => { const f = st === 'mono' ? 'Courier' : st === 'big' || st === 'bold' ? 'Times-Bold' : 'Times-Roman'; const fs = st === 'mono' ? 8.6 : st === 'big' ? 15 : 12; d.font(f).fontSize(fs); return 10 + d.heightOfString(String(v), { width: w }); };
    const full1 = (k, v, st) => { const h = cell(L0, FW, y, k, v, st); y += h + GAP; };
    const pair = (a, b) => { if (!b) return full1(a[0], a[1], a[2]); const h = Math.max(hh(a[0], a[1], a[2], CW), hh(b[0], b[1], b[2], CW)); cell(L0, CW, y, ...a); cell(R0, CW, y, ...b); y += h + GAP; };
    const utc = (t) => new Date(t).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
    full1('Obra registrada', r.title, 'big');
    pair(['Autor / Titular', r.author + (r.author_role ? ' · ' + r.author_role : '')], ['Tipo de obra', (TYPES[r.type] || TYPES.otro)[0]]);
    if (r.issuer) full1('Registrado por', r.issuer + (r.brand ? ' · ' + r.brand : ''));
    const gr = require('./rights').grouped(r);
    for (let i = 0; i < gr.length; i += 1) full1(gr[i][0], gr[i][1]);
    if (coauthors.length) full1('Coautores', coauthors.map((c) => `${c.name}${c.role ? ' (' + c.role + ')' : ''} — ${Number(c.percent)}%`).join('   ·   '));
    pair(['Fecha de registro', utc(r.registered_at)], ['ID de registro', r.code, 'bold']);
    full1('Archivo', `${r.filename} · ${Number(r.size_bytes).toLocaleString('es-CO')} bytes`);
    full1('Huella (SHA-256)', r.file_hash, 'mono');
    pair(['Sello externo', r.anchor_text || 'Pendiente'], ['Sello de tiempo', r.has_tsr ? `RFC 3161 (${r.tsa_name}) · ${utc(r.tsa_time)}` : 'En proceso']);
    if (r.sig) full1('Firma digital', `Firmada por el servicio (Ed25519) · llave ${r.sig_kid.slice(0, 8)}`);
    if (r.decl_ver) full1('Declaración', 'El titular declaró ser autor o contar con autorización al registrar.');
    for (const [k, v] of proof) full1(k, v);
    if (r.ai_text) full1('Uso de IA', r.ai_text);
    pair(['Licencia', license || 'Todos los derechos reservados'], ['Integridad', integrity && integrity.ok ? 'Registro íntegro' : 'Registro alterado', 'bold']);
    // Sellos (izquierda) y escudo en la esquina inferior derecha
    y += 4; d.rect(L0, y, FW, .8).fill(INK);
    const by = y + 16;
    { const sc = .62, ox = PW - 62 - 120 * sc + 8, oy = by - 4;
      d.save().translate(ox, oy).scale(sc);
      const g1 = d.linearGradient(0, 5, 0, 136); g1.stop(0, '#5dff9a').stop(.55, '#1ed760').stop(1, '#0c6b33');
      d.path('M60 5 L109 23 V69 C109 101 89 123 60 136 C31 123 11 101 11 69 V23 Z').lineWidth(1.6).fillAndStroke(g1, '#a6ffc7');
      const g2 = d.linearGradient(0, 15, 0, 123); g2.stop(0, '#0f3a22').stop(1, '#06180d');
      d.path('M60 15 L99 29.5 V68 C99 94 83 112 60 123 C37 112 21 94 21 68 V29.5 Z').lineWidth(1.4).fillAndStroke(g2, '#1ed760');
      const g3 = d.linearGradient(0, 45, 0, 96); g3.stop(0, '#ffffff').stop(1, '#b9f5d0');
      d.path('M46 62 V52 a14 14 0 0 1 28 0 V62').lineWidth(6.5).lineCap('round').stroke('#e8fff1');
      d.roundedRect(37, 60, 46, 36, 5).fill(g3);
      d.circle(60, 75.5, 5.2).fill('#08331a'); d.roundedRect(57.7, 77, 4.6, 11, 2.3).fill('#08331a');
      d.restore(); }
    const bw = 160, sx1 = L0, sx2 = L0 + bw + 24;
    d.rect(sx1, by + 36, bw, .8).fill(INK); d.rect(sx2, by + 36, bw, .8).fill(INK);
    d.font('Times-Bold').fontSize(11).fillColor(INK).text('Sello de integridad', sx1, by + 41, { width: bw });
    d.font('Courier').fontSize(7.4).fillColor('#555555').text(`${r.entry_hash.slice(0, 16)}…${r.entry_hash.slice(-8)}`, sx1, by + 55, { width: bw });
    d.font('Times-Bold').fontSize(11).fillColor(INK).text('Fecha de emisión', sx2, by + 41, { width: bw });
    d.font('Times-Roman').fontSize(10.5).fillColor('#222222').text(new Date(r.registered_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }), sx2, by + 55, { width: bw });
    const ln = (S.legal_notice || '') + `${S.legal_notice ? '\n' : ''}Cómo verificar: abre ${url.replace(/^https?:\/\//, '')} o la guía ${url.replace(/^https?:\/\//, '').replace(/\/v\/.*$/, '')}/verificacion-tecnica. Con la huella SHA-256 del archivo y las pruebas .ots (Bitcoin) y .tsr (RFC 3161) se comprueba la fecha sin depender de este sitio.`;
    d.font('Times-Italic').fontSize(8.6).fillColor('#444444').text(ln, L0, by + 98, { width: PW - 124, align: 'left', lineGap: 1 });
    return by + 98 + d.heightOfString(ln, { width: PW - 124, lineGap: 1 });
  };
  const medida = new PDFDocument({ size: [PW, 5000], margin: 0 }); medida.page.margins.bottom = -1e6;
  const tope = 36, base = PH - (full ? 40 : 84);
  let gap = PH > 900 ? 14 : 9, fondo = paint(medida, gap);
  while (fondo > base && gap > 2) { gap -= 1; const m2 = new PDFDocument({ size: [PW, 5000], margin: 0 }); m2.page.margins.bottom = -1e6; fondo = paint(m2, gap); }                       // altura natural del contenido
  const k = Math.min(1, (base - tope) / (fondo - 36 + 8));
  doc.save();
  doc.translate(PW * (1 - k) / 2, 36 * (1 - k) + (k === 1 ? Math.max(0, Math.min(30, (base - fondo) / 2)) : 0)); doc.scale(k);
  paint(doc, gap);
  doc.restore();
  if (!full) {   // plan gratuito: marca de agua y aviso (los registros hechos con plan de pago salen siempre limpios)
    doc.save().rotate(-35, { origin: [PW / 2, PH / 2] }).font('Helvetica-Bold').fontSize(64).fillColor('#000000').fillOpacity(0.07).text('PLAN GRATUITO', 0, PH / 2 - 36, { width: PW, align: 'center' }).restore();
    doc.font('Helvetica').fontSize(7.5).fillColor('#666666').text('Certificado del plan gratuito: sin descarga de sellos externos ni paquete de evidencia. El titular puede obtener la versión completa con un plan de pago.', (PW - (W - 250)) / 2, PH - 72, { width: W - 250, align: 'center' });
  }
  doc.end();
}
module.exports = { certificatePdf };
