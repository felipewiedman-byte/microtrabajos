(function () {
  'use strict';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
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
  // Maqueta animada: barras, anillo y tareas que se completan en bucle
  var bars = [].slice.call(document.querySelectorAll('#mBars i')), ticks = [].slice.call(document.querySelectorAll('#mTicks .tk')),
    ring = document.getElementById('mRing'), pct = document.getElementById('mPct');
  function paint(n) {
    ticks.forEach(function (t, i) { t.classList.toggle('on', i < n); });
    var p = Math.round(n / ticks.length * 100); if (ring) ring.style.setProperty('--p', p); if (pct) pct.textContent = p + '%';
  }
  bars.forEach(function (b, i) { setTimeout(function () { b.style.height = b.dataset.h + '%'; }, 250 + i * 90); });
  paint(2);
  if (!reduce) { var k = 2; setInterval(function () { k = k >= ticks.length ? 1 : k + 1; paint(k); }, 2200); }
})();
