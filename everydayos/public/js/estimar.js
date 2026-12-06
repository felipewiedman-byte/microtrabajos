// Vista previa de calorías mientras se escribe (consulta /api/estimar, con espera para no saturar).
(function () {
  var box = document.querySelector('[data-estimar]');
  if (!box) return;
  var tipo = box.getAttribute('data-estimar');
  var q = box.querySelector('[data-est-q]'), min = box.querySelector('[data-est-min]'), out = box.querySelector('[data-est-out]'), kc = box.querySelector('[data-est-kcal]');
  var t, last = '';
  function run() {
    var key = q.value + '|' + (min ? min.value : '');
    if (key === last || q.value.trim().length < 3) return;
    last = key;
    fetch('/api/estimar?tipo=' + tipo + '&q=' + encodeURIComponent(q.value) + (min ? '&min=' + encodeURIComponent(min.value) : ''), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (!d.kcal) { out.textContent = tipo === 'actividad' ? 'Indica la duración para calcular las calorías.' : 'No reconozco ese alimento: escribe las kcal si las sabes.'; return; }
        out.textContent = '≈ ' + d.kcal + ' kcal' + (d.defaultWeight ? ' (con 70 kg; agrega tu peso en Perfil para afinar)' : '');
        if (kc) kc.placeholder = d.kcal + ' kcal (auto)';
      }).catch(function () {});
  }
  function later() { clearTimeout(t); t = setTimeout(run, 350); }
  q.addEventListener('input', later); if (min) min.addEventListener('input', later);
})();
