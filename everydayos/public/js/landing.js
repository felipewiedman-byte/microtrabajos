(function () {
  'use strict';
  var reduce = false;
  // Entrada progresiva
  var rv = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: 0.12 });
    rv.forEach(function (n) { io.observe(n); });
    setTimeout(function () { rv.forEach(function (n) { n.classList.add('in'); }); }, 3500);
  } else rv.forEach(function (n) { n.classList.add('in'); });
  // Pestañas de módulos (teclado: flechas)
  var tabs = [].slice.call(document.querySelectorAll('.tab'));
  function show(t) {
    tabs.forEach(function (b) { b.setAttribute('aria-selected', String(b === t)); b.tabIndex = b === t ? 0 : -1; });
    document.querySelectorAll('.panel').forEach(function (p) { p.classList.toggle('on', p.id === 'p-' + t.dataset.t); });
  }
  tabs.forEach(function (b, i) {
    b.tabIndex = i ? -1 : 0;
    b.addEventListener('click', function () { show(b); });
    b.addEventListener('keydown', function (e) {
      var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!n) return;
      var t = tabs[(i + n + tabs.length) % tabs.length]; t.focus(); show(t); e.preventDefault();
    });
  });
  // Tablero de ejemplo: contadores y tareas que se completan en bucle
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  document.querySelectorAll('.num').forEach(function (el) {
    var to = +el.dataset.n, pre = el.dataset.pre || '', suf = el.dataset.suf || '', t0 = null;
    function step(ts) { t0 = t0 || ts; var p = Math.min((ts - t0) / 1400, 1), e = 1 - Math.pow(1 - p, 3); el.textContent = pre + fmt(to * e) + suf; if (p < 1) requestAnimationFrame(step); }
    requestAnimationFrame(step);
  });
  var ticks = [].slice.call(document.querySelectorAll('#mTicks .tk'));
  function paint(n) { ticks.forEach(function (t, i) { t.classList.toggle('on', i < n); }); }
  paint(2);
  if (ticks.length) { var k = 2; setInterval(function () { k = k >= ticks.length ? 1 : k + 1; paint(k); }, 2200); }
})();
