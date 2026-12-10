/* Editor liviano de documentos y hojas. Guarda solo datos (no HTML) y exporta con escritos-export.js, que se carga al pulsar "Exportar". */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var root = $('#es'); if (!root) return;
  var kind = root.dataset.kind, id = root.dataset.id, data = JSON.parse($('#es-data').textContent);
  var tokenMeta = document.querySelector('meta[name="csrf-token"]'), token = tokenMeta ? tokenMeta.content : '';
  var titleEl = $('#es-title'), status = $('#es-status'), dirty = false, timer = null, saving = false;
  var say = function (t, bad) { status.textContent = t; status.style.color = bad ? '#b91c1c' : ''; };
  var kb = function (n) { return n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB'; };

  // ---------- Documento ----------
  var ed = $('#es-ed');
  function addRuns(parent, runs) {
    (runs || []).forEach(function (r) {
      var n = document.createDocumentFragment(); r.x.split('\n').forEach(function (line, i) { if (i) n.appendChild(document.createElement('br')); n.appendChild(document.createTextNode(line)); });
      ['b', 'i', 'u'].forEach(function (t) { if (r[t]) { var w = document.createElement(t); w.appendChild(n); n = w; } });
      parent.appendChild(n);
    });
  }
  function buildDoc() {
    data.blocks.forEach(function (b) {
      var el;
      if (b.t === 'ul' || b.t === 'ol') { el = document.createElement(b.t); b.items.forEach(function (it) { var li = document.createElement('li'); addRuns(li, it); el.appendChild(li); }); }
      else if (b.t === 'table') { el = document.createElement('table'); b.rows.forEach(function (r) { var tr = el.appendChild(document.createElement('tr')); r.forEach(function (c) { tr.appendChild(document.createElement('td')).textContent = c; }); }); }
      else { el = document.createElement(b.t); addRuns(el, b.c); }
      if (!el.firstChild && el.tagName === 'P') el.appendChild(document.createElement('br'));
      ed.appendChild(el);
    });
    if (!ed.firstChild) ed.innerHTML = '<p><br></p>';
  }
  function runsOf(node, st, out) {
    node.childNodes.forEach(function (n) {
      if (n.nodeType === 3) { if (n.nodeValue) push(out, n.nodeValue, st); }
      else if (n.nodeType === 1) {
        if (n.tagName === 'BR') { push(out, '\n', st); return; }
        var s = { b: st.b, i: st.i, u: st.u }, t = n.tagName;
        if (t === 'B' || t === 'STRONG') s.b = 1; if (t === 'I' || t === 'EM') s.i = 1; if (t === 'U') s.u = 1;
        var fw = n.style && n.style.fontWeight; if (fw === 'bold' || +fw >= 600) s.b = 1;
        if (n.style && n.style.fontStyle === 'italic') s.i = 1;
        runsOf(n, s, out);
      }
    });
    return out;
  }
  function push(out, x, st) { var l = out[out.length - 1]; if (l && !!l.b === !!st.b && !!l.i === !!st.i && !!l.u === !!st.u) l.x += x; else { var r = { x: x }; if (st.b) r.b = 1; if (st.i) r.i = 1; if (st.u) r.u = 1; out.push(r); } }
  var trimEnd = function (runs) { var l = runs[runs.length - 1]; if (l) { l.x = l.x.replace(/\n+$/, ''); if (!l.x) runs.pop(); } return runs; };
  function readDoc() {
    var blocks = [];
    (function collect(box) {
      box.childNodes.forEach(function (n) {
        if (n.nodeType === 3) { if (n.nodeValue.trim()) blocks.push({ t: 'p', c: [{ x: n.nodeValue }] }); return; }
        if (n.nodeType !== 1) return; var t = n.tagName;
        if (t === 'H1' || t === 'H2') blocks.push({ t: t.toLowerCase(), c: trimEnd(runsOf(n, {}, [])) });
        else if (t === 'UL' || t === 'OL') blocks.push({ t: t.toLowerCase(), items: [].map.call(n.querySelectorAll('li'), function (li) { return trimEnd(runsOf(li, {}, [])); }) });
        else if (t === 'TABLE') blocks.push({ t: 'table', rows: [].map.call(n.querySelectorAll('tr'), function (tr) { return [].map.call(tr.children, function (c) { return c.textContent; }); }) });
        else if (n.querySelector('table,ul,ol,h1,h2')) collect(n); // el navegador a veces envuelve bloques en un div/p
        else blocks.push({ t: 'p', c: trimEnd(runsOf(n, {}, [])) });
      });
    })(ed);
    return { v: 1, blocks: blocks };
  }
  function cmd(c, v) { ed.focus(); document.execCommand(c, false, v || null); mark(); }
  function insertTable() {
    var a = (prompt('Filas x columnas', '3x3') || '').match(/^\s*(\d{1,2})\s*[xX×]\s*(\d{1,2})\s*$/); if (!a) return;
    var r = Math.min(+a[1], 30), c = Math.min(+a[2], 10), h = '<table>';
    for (var i = 0; i < r; i++) { h += '<tr>'; for (var j = 0; j < c; j++) h += '<td><br></td>'; h += '</tr>'; }
    cmd('insertHTML', h + '</table><p><br></p>');
  }

  // ---------- Hoja ----------
  var grid = $('#es-grid'), cells = [], R = 0, C = 0, minR = 20, minC = 8, Calc = window.EsCalc;
  function norm() {
    cells = (data.cells || []).map(function (r) { return r.slice(); });
    R = Math.min(Math.max(cells.length, minR), 200); C = Math.min(Math.max(minC, cells.reduce(function (m, r) { return Math.max(m, r.length); }, 0)), 26);
    for (var r = 0; r < R; r++) { cells[r] = cells[r] || []; for (var c = 0; c < C; c++) if (cells[r][c] == null) cells[r][c] = ''; }
  }
  function show(inp, r, c) { var raw = cells[r][c]; if (raw.charAt(0) === '=') { var v = Calc.evaluate(cells, r, c); inp.value = v == null ? '' : v; inp.classList.toggle('es-err', typeof v === 'string' && v.charAt(0) === '#'); } else { inp.value = raw; inp.classList.remove('es-err'); } }
  function refresh(skip) { grid.querySelectorAll('input').forEach(function (inp) { if (inp === skip) return; var r = +inp.dataset.r, c = +inp.dataset.c; if (cells[r][c].charAt(0) === '=') show(inp, r, c); }); }
  function buildGrid() {
    norm(); var h = '<table><thead><tr><th></th>';
    for (var c = 0; c < C; c++) h += '<th>' + Calc.colL(c) + '</th>'; h += '</tr></thead><tbody>';
    for (var r = 0; r < R; r++) { h += '<tr><th>' + (r + 1) + '</th>'; for (c = 0; c < C; c++) h += '<td><input data-r="' + r + '" data-c="' + c + '" autocomplete="off" spellcheck="false"></td>'; h += '</tr>'; }
    grid.innerHTML = h + '</tbody></table>';
    grid.querySelectorAll('input').forEach(function (inp) { show(inp, +inp.dataset.r, +inp.dataset.c); });
  }
  grid && grid.addEventListener('focusin', function (e) { var i = e.target; if (i.tagName === 'INPUT') i.value = cells[+i.dataset.r][+i.dataset.c]; });
  grid && grid.addEventListener('focusout', function (e) { var i = e.target; if (i.tagName === 'INPUT') show(i, +i.dataset.r, +i.dataset.c); });
  grid && grid.addEventListener('input', function (e) { var i = e.target; cells[+i.dataset.r][+i.dataset.c] = i.value.slice(0, 500); refresh(i); mark(); });
  grid && grid.addEventListener('keydown', function (e) {
    var i = e.target; if (i.tagName !== 'INPUT' || e.key !== 'Enter') return; e.preventDefault();
    var n = grid.querySelector('input[data-r="' + (+i.dataset.r + (e.shiftKey ? -1 : 1)) + '"][data-c="' + i.dataset.c + '"]'); if (n) n.focus();
  });
  function readSheet() { return { v: 1, cells: cells.map(function (r) { var x = r.slice(); while (x.length && x[x.length - 1] === '') x.pop(); return x; }) }; }
  function addRow() { if (R >= 200) return say('Máximo 200 filas', true); minR = R + 5; data = readSheet(); buildGrid(); mark(); }
  function addCol() { if (C >= 26) return say('Máximo 26 columnas (A–Z)', true); minC = C + 1; data = readSheet(); buildGrid(); mark(); }

  // ---------- Guardar / exportar ----------
  function current() { return kind === 'sheet' ? readSheet() : readDoc(); }
  function mark() { dirty = true; say('Sin guardar…'); clearTimeout(timer); timer = setTimeout(save, 1500); }
  function save() {
    if (saving) { timer = setTimeout(save, 800); return; } clearTimeout(timer); saving = true; say('Guardando…');
    return fetch('/documentos/e/' + id + '/guardar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ title: titleEl.value, data: current() }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) { saving = false; if (x.ok) { dirty = false; say('Guardado · ' + kb(x.j.bytes)); } else say(x.j.error || 'No se pudo guardar', true); })
      .catch(function () { saving = false; say('Sin conexión: no se guardó', true); });
  }
  function load(src) { return new Promise(function (ok, no) { if (document.querySelector('script[data-es="' + src + '"]')) return ok(); var s = document.createElement('script'); s.src = '/lazy/' + src + '?v=' + root.dataset.v; s.dataset.es = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  function exportAs(fmt) {
    if (fmt === 'pdf') { var t = document.title; document.title = titleEl.value || 'Documento'; window.print(); document.title = t; return; }
    say('Preparando…');
    load('escritos-export.js').then(function () {
      var d = current(), E = window.EsExport, name = titleEl.value;
      if (fmt === 'docx') E.download(name, 'docx', E.docx(name, d));
      else if (fmt === 'xlsx') E.download(name, 'xlsx', E.xlsx(name, d, window.EsCalc));
      else if (fmt === 'csv') E.download(name, 'csv', E.enc(E.csv(d, window.EsCalc)));
      else E.download(name, 'txt', E.enc(E.text(d)));
      say(dirty ? 'Sin guardar…' : 'Exportado');
    }).catch(function () { say('No se pudo exportar', true); });
  }

  if (kind === 'sheet') buildGrid(); else buildDoc();
  if (ed) {
    ed.addEventListener('input', mark);
    ed.addEventListener('paste', function (e) { e.preventDefault(); var t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t.slice(0, 20000)); });
  }
  titleEl.addEventListener('input', mark);
  document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cmd]'); if (!b) return; var c = b.dataset.cmd;
    if (c === 'save') save(); else if (c === 'table') insertTable(); else if (c === 'row') addRow(); else if (c === 'col') addCol();
    else if (c.indexOf('x:') === 0) exportAs(c.slice(2));
    else if (c === 'h1' || c === 'h2' || c === 'p') cmd('formatBlock', c);
    else cmd(c);
  });
  say('Listo');
})();
