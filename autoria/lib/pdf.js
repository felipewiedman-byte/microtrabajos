const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { TYPES } = require('./labels');

// Certificado A4 en streaming: no se guarda ningún archivo
async function certificatePdf(res, { r, coauthors, license, url, S }) {
  const qr = await QRCode.toBuffer(url, { margin: 1, width: 220 });
  const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: 'Certificado ' + r.code, Author: S.site_name } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="certificado-${r.code}.pdf"`);
  doc.pipe(res);
  const ac = S.accent || '#4f46e5';
  doc.fillColor(ac).fontSize(20).font('Helvetica-Bold').text(S.site_name, { continued: false });
  doc.fillColor('#6b7390').fontSize(9).font('Helvetica').text('Certificado N.º ' + r.code, { align: 'right' });
  doc.moveDown(2.5).fillColor('#6b7390').fontSize(10).text('CERTIFICADO DE REGISTRO', { align: 'center', characterSpacing: 2 });
  doc.moveDown(.5).fillColor('#0f1424').fontSize(26).font('Helvetica-Bold').text(r.title, { align: 'center' });
  doc.moveDown(.2).fontSize(11).font('Helvetica').fillColor('#6b7390').text((TYPES[r.type] || [r.type])[0], { align: 'center' });
  doc.moveDown(2);
  const row = (k, v, mono) => {
    doc.fillColor('#6b7390').font('Helvetica').fontSize(9.5).text(k.toUpperCase(), { characterSpacing: .5 });
    doc.fillColor('#0f1424').font(mono ? 'Courier' : 'Helvetica').fontSize(mono ? 9 : 11.5).text(String(v)).moveDown(.7);
  };
  row('Titular', r.author + (coauthors.length ? ' · Coautores: ' + coauthors.map((c) => `${c.name} (${Number(c.percent)}%)`).join(', ') : ''));
  row('Fecha y hora (UTC)', new Date(r.registered_at).toISOString().replace('T', ' ').slice(0, 19));
  row('Archivo', `${r.filename} · ${Number(r.size_bytes).toLocaleString('es-CO')} bytes`);
  row('Huella SHA-256', r.file_hash, true);
  row('Hash del registro', r.entry_hash, true);
  row('Sello externo', r.anchor_status === 'anclado' ? 'Anclado en cadena pública' + (r.anchor_ref ? ' · ' + r.anchor_ref : '') : 'Pendiente de anclaje');
  if (license) row('Licencia', license);
  const y = doc.y + 14;
  doc.image(qr, 56, y, { width: 110 });
  doc.fillColor('#6b7390').font('Helvetica').fontSize(9)
    .text(`Verifica este certificado en:\n${url}\n\n${S.legal_notice}`, 182, y + 4, { width: 357 });
  doc.end();
}
module.exports = { certificatePdf };
