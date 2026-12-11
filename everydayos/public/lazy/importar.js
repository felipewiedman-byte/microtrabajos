/* Importar extracto del banco: lee el CSV en el navegador, pide la vista previa al servidor y guarda lo confirmado. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var root = $('imp'); if (!root) return;
  var cats = JSON.parse(root.getAttribute('data-cats') || '{}');
  var tk = document.querySelector('meta[name="csrf-token"]'), rows = [];
  var money = function (n) { return '$' + Math.round(n).toLocaleString('es-CO'); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var err = function (m) { var e = $('imp-err'); e.textContent = m || ''; e.hidden = !m; };
  var post = function (url, body) {
    return fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-csrf-token': tk ? tk.content : '' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'Respuesta inesperada del servidor.' }; }); });
  };
  // UTF-8 y, si el banco lo exportó en Windows-1252 (tildes rotas), se vuelve a leer así.
  function readText(file) {
    return file.arrayBuffer().then(function (buf) {
      var t = new TextDecoder('utf-8').decode(buf);
      return t.indexOf('�') > -1 ? new TextDecoder('windows-1252').decode(buf) : t;
    });
  }
  function summary() {
    var on = rows.filter(function (r) { return r.on; }), g = 0, i = 0;
    on.forEach(function (r) { if (r.type === 'gasto') g += r.amount; else i += r.amount; });
    $('imp-sum').textContent = on.length + ' de ' + rows.length + ' marcados · gastos ' + money(g) + ' · ingresos ' + money(i);
    $('imp-save').disabled = !on.length; $('imp-save').textContent = on.length ? 'Importar ' + on.length + ' movimientos' : 'Marca al menos uno';
  }
  function draw() {
    var h = '';
    rows.forEach(function (r, k) {
      var list = cats[r.type] || [];
      h += '<div class="imp-row' + (r.dup ? ' dup' : '') + (r.on ? '' : ' off') + '" data-k="' + k + '"><input type="checkbox" ' + (r.on ? 'checked' : '') + ' aria-label="Importar este movimiento">' +
        '<span class="d">' + esc(r.date) + '</span><span class="t" title="' + esc(r.description) + '">' + esc(r.description || '(sin descripción)') + '</span>' +
        '<span class="a ' + (r.type === 'gasto' ? 'g' : 'i') + '">' + (r.type === 'gasto' ? '-' : '+') + money(r.amount) + '</span>' +
        '<select class="k" aria-label="Categoría">' + list.map(function (c) { return '<option' + (c === r.category ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
        '<select class="s" aria-label="Tipo"><option value="gasto"' + (r.type === 'gasto' ? ' selected' : '') + '>Gasto</option><option value="ingreso"' + (r.type === 'ingreso' ? ' selected' : '') + '>Ingreso</option></select>' +
        (r.dup ? '<span class="tag">Parece que ya lo tienes registrado: desmarcado</span>' : '') + '</div>';
    });
    $('imp-list').innerHTML = h; summary();
  }
  $('imp-file').addEventListener('change', function () {
    var f = this.files && this.files[0]; err('');
    if (!f) return;
    $('imp-name').textContent = f.name;
    if (f.size > 400 * 1024) return err('El archivo es muy grande (máximo 400 KB). Divídelo por meses.');
    readText(f).then(function (text) { return post('/finanzas/importar/vista', { text: text }); }).then(function (r) {
      if (!r.ok) { $('imp-pre').hidden = true; return err(r.error || 'No se pudo leer el archivo.'); }
      cats = r.categories || cats;
      rows = r.rows.map(function (x) { x.on = !x.dup; return x; });
      var n = (r.notes || []).slice(); if (r.skipped) n.push(r.skipped + ' línea(s) del archivo no eran movimientos y se omitieron.');
      $('imp-notes').textContent = n.join(' ');
      $('imp-pre').hidden = false; draw(); $('imp-pre').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function () { err('No se pudo leer el archivo. Intenta de nuevo.'); });
  });
  $('imp-list').addEventListener('change', function (e) {
    var row = e.target.closest('.imp-row'); if (!row) return; var r = rows[+row.getAttribute('data-k')];
    if (e.target.type === 'checkbox') r.on = e.target.checked;
    else if (e.target.classList.contains('k')) r.category = e.target.value;
    else if (e.target.classList.contains('s')) { r.type = e.target.value; r.category = (cats[r.type] || []).slice(-1)[0]; }
    draw();
  });
  $('imp-all').addEventListener('click', function () { rows.forEach(function (r) { r.on = true; }); draw(); });
  $('imp-none').addEventListener('click', function () { rows.forEach(function (r) { r.on = false; }); draw(); });
  $('imp-flip').addEventListener('click', function () { rows.forEach(function (r) { if (r.on) { r.type = r.type === 'gasto' ? 'ingreso' : 'gasto'; r.category = (cats[r.type] || []).slice(-1)[0]; } }); draw(); });
  $('imp-save').addEventListener('click', function () {
    var on = rows.filter(function (r) { return r.on; }); if (!on.length) return;
    var b = this; b.disabled = true; b.textContent = 'Guardando...'; err('');
    post('/finanzas/importar/guardar', { rows: on.map(function (r) { return { date: r.date, type: r.type, amount: r.amount, category: r.category, description: r.description }; }) }).then(function (r) {
      if (r.ok) location.href = '/finanzas?flash=' + encodeURIComponent('Se importaron ' + r.saved + ' movimientos. Ya están en tus gráficas y tu balance.');
      else { err(r.error || 'No se pudo guardar.'); summary(); }
    }).catch(function () { err('No se pudo guardar. Intenta de nuevo.'); summary(); });
  });
})();
