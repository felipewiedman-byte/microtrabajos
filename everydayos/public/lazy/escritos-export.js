/* Exportar a Word (.docx), Excel (.xlsx), CSV y texto, sin librerías: .docx y .xlsx son zips de XML; aquí se arma un zip sin comprimir
   (válido y suficiente: el contenido ya es pequeño). Se carga solo al pulsar "Exportar". Sirve en el navegador y en Node (pruebas). */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.EsExport = f(); })(this, function () {
  var enc = function (s) { return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s) : Buffer.from(s, 'utf8'); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); };
  var T = null;
  function crc32(b) {
    if (!T) { T = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } }
    var x = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) x = T[(x ^ b[i]) & 255] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0;
  }
  // files: [{ name, data(string) }] -> Uint8Array (zip, método "stored")
  function zip(files) {
    var parts = [], central = [], off = 0;
    var u16 = function (v) { return [v & 255, (v >>> 8) & 255]; }, u32 = function (v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; };
    files.forEach(function (f) {
      var name = enc(f.name), data = enc(f.data), crc = crc32(data);
      var lh = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(new Uint8Array(lh), name, data);
      central.push([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off)), name);
      off += lh.length + name.length + data.length;
    });
    var cd = [], cdLen = 0;
    central.forEach(function (c, i) { if (i % 2 === 0) { cd.push(new Uint8Array(c)); cdLen += c.length; } else { cd.push(c); cdLen += c.length; } });
    var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdLen), u32(off), u16(0)));
    var all = parts.concat(cd, [end]), len = all.reduce(function (s, p) { return s + p.length; }, 0), out = new Uint8Array(len), o = 0;
    all.forEach(function (p) { out.set(p, o); o += p.length; }); return out;
  }
  var HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  var REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

  function runX(r) { return '<w:r><w:rPr>' + (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '') + (r.u ? '<w:u w:val="single"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + esc(r.x) + '</w:t></w:r>'; }
  function para(runs, o) {
    o = o || {}; var rp = o.sz ? '<w:rPr><w:b/><w:sz w:val="' + o.sz + '"/></w:rPr>' : '';
    var body = o.sz ? runs.map(function (r) { return '<w:r><w:rPr><w:b/><w:sz w:val="' + o.sz + '"/></w:rPr><w:t xml:space="preserve">' + esc(r.x) + '</w:t></w:r>'; }).join('') : runs.map(runX).join('');
    return '<w:p><w:pPr>' + (o.ind ? '<w:ind w:left="' + o.ind + '" w:hanging="260"/>' : '') + '<w:spacing w:after="' + (o.after == null ? 120 : o.after) + '"/></w:pPr>' + (o.pre ? '<w:r><w:t xml:space="preserve">' + esc(o.pre) + '</w:t></w:r>' : '') + body + '</w:p>';
  }
  function table(rows) {
    var b = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (s) { return '<w:' + s + ' w:val="single" w:sz="4" w:color="999999"/>'; }).join('') + '</w:tblBorders>';
    return '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>' + b + '</w:tblPr>' + rows.map(function (r) {
      return '<w:tr>' + r.map(function (c) { return '<w:tc><w:p><w:r><w:t xml:space="preserve">' + esc(c) + '</w:t></w:r></w:p></w:tc>'; }).join('') + '</w:tr>';
    }).join('') + '</w:tbl><w:p/>';
  }
  function docx(title, data) {
    var body = data.blocks.map(function (b) {
      if (b.t === 'h1') return para(b.c, { sz: 36, after: 160 });
      if (b.t === 'h2') return para(b.c, { sz: 28, after: 140 });
      if (b.t === 'ul' || b.t === 'ol') return b.items.map(function (it, i) { return para(it, { ind: 520, after: 60, pre: b.t === 'ul' ? '•  ' : (i + 1) + '.  ' }); }).join('');
      if (b.t === 'table') return table(b.rows);
      return para(b.c);
    }).join('');
    var d = HEAD + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
    return zip([
      { name: '[Content_Types].xml', data: HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
      { name: '_rels/.rels', data: HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: 'word/document.xml', data: d }
    ]);
  }

  function xlsx(title, data, calc) {
    var cells = data.cells, rows = '';
    cells.forEach(function (row, r) {
      var cs = '';
      row.forEach(function (raw, c) {
        if (raw === '') return;
        var ref = calc.colL(c) + (r + 1), s = String(raw).trim();
        if (s.charAt(0) === '=') {
          var v = calc.evaluate(cells, r, c), f = esc(s.slice(1).replace(/;/g, ','));
          cs += typeof v === 'number' ? '<c r="' + ref + '"><f>' + f + '</f><v>' + v + '</v></c>' : '<c r="' + ref + '" t="str"><f>' + f + '</f><v>' + esc(v == null ? '' : v) + '</v></c>';
        } else if (/^-?\d+(?:[.,]\d+)?$/.test(s)) cs += '<c r="' + ref + '"><v>' + s.replace(',', '.') + '</v></c>';
        else cs += '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + esc(raw) + '</t></is></c>';
      });
      rows += '<row r="' + (r + 1) + '">' + cs + '</row>';
    });
    var name = esc(String(title).replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31) || 'Hoja');
    return zip([
      { name: '[Content_Types].xml', data: HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
      { name: '_rels/.rels', data: HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: HEAD + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets><sheet name="' + name + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
      { name: 'xl/worksheets/sheet1.xml', data: HEAD + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + rows + '</sheetData></worksheet>' }
    ]);
  }

  function csv(data, calc) {
    var q = function (v) { v = v == null ? '' : String(v); return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return '﻿' + data.cells.map(function (row, r) { return row.map(function (_, c) { return q(calc.evaluate(data.cells, r, c)); }).join(','); }).join('\r\n');
  }
  function text(data) {
    var runs = function (c) { return c.map(function (r) { return r.x; }).join(''); };
    return data.blocks.map(function (b) {
      if (b.t === 'ul') return b.items.map(function (i) { return '- ' + runs(i); }).join('\n');
      if (b.t === 'ol') return b.items.map(function (i, n) { return (n + 1) + '. ' + runs(i); }).join('\n');
      if (b.t === 'table') return b.rows.map(function (r) { return r.join('\t'); }).join('\n');
      return runs(b.c);
    }).join('\n\n');
  }
  var MIME = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv;charset=utf-8', txt: 'text/plain;charset=utf-8' };
  function download(name, ext, bytes) {
    var a = document.createElement('a'), u = URL.createObjectURL(new Blob([bytes], { type: MIME[ext] }));
    a.href = u; a.download = (String(name).replace(/[\\\/:*?"<>|]+/g, ' ').trim() || 'documento') + '.' + ext; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 1000);
  }
  return { zip: zip, docx: docx, xlsx: xlsx, csv: csv, text: text, download: download, enc: enc };
});
