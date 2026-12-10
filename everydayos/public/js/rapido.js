// Captura rápida: escribes una frase ("almuerzo 18 mil"), ves cómo se entendió y guardas con un toque.
(function () {
  var box = document.querySelector('[data-rapido]');
  if (!box) return;
  var q = box.querySelector('[data-rp-q]'), out = box.querySelector('[data-rp-out]'), ok = box.querySelector('[data-rp-ok]');
  var cat = box.querySelector('[data-rp-cat]'), sum = box.querySelector('[data-rp-sum]'), msg = box.querySelector('[data-rp-msg]');
  var t, last = '', cur = null, tk = document.querySelector('meta[name="csrf-token"]');
  var money = function (n) { return '$' + Math.round(n).toLocaleString('es-CO'); };
  function fmtDate(iso) { var d = new Date(iso + 'T12:00:00'), h = new Date(); h.setHours(12, 0, 0, 0); var diff = Math.round((h - d) / 864e5); return diff === 0 ? 'hoy' : diff === 1 ? 'ayer' : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }); }
  function hide() { out.classList.add('hidden'); cur = null; }
  function run() {
    var v = q.value.trim();
    if (v === last) return; last = v; msg.textContent = '';
    if (v.length < 3) return hide();
    fetch('/api/rapido?q=' + encodeURIComponent(v), { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
      out.classList.remove('hidden');
      if (!d.ok) { cur = null; sum.textContent = d.error; ok.classList.add('hidden'); cat.classList.add('hidden'); return; }
      cur = d; ok.classList.remove('hidden'); cat.classList.remove('hidden');
      cat.innerHTML = ''; d.categories[d.type].forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; if (c === d.category) o.selected = true; cat.appendChild(o); });
      sum.textContent = (d.type === 'ingreso' ? 'Ingreso ' : 'Gasto ') + money(d.amount) + ' · ' + fmtDate(d.date) + ' · ' + d.description + (d.monthly ? ' · se repetirá cada mes' : '');
    }).catch(function () {});
  }
  function save() {
    if (!cur) return;
    ok.disabled = true;
    fetch('/api/rapido', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-csrf-token': tk ? tk.content : '' }, body: JSON.stringify({ text: q.value, category: cat.value, type: cur.type }) })
      .then(function (r) { return r.json(); }).then(function (d) {
        ok.disabled = false;
        if (!d.ok) { msg.textContent = d.error || 'No se pudo guardar.'; return; }
        msg.textContent = (d.type === 'ingreso' ? 'Ingreso anotado: ' : 'Gasto anotado: ') + money(d.amount) + ' en ' + d.category + '.' + (d.monthly ? ' Se repetirá solo cada mes.' : '');
        q.value = ''; last = ''; hide(); q.focus();
      }).catch(function () { ok.disabled = false; msg.textContent = 'No se pudo guardar. Revisa tu conexión.'; });
  }
  q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(run, 300); });
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (cur) save(); else run(); } });
  ok.addEventListener('click', save);
})();
