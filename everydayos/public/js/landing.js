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
  var ai = 0;
  var tabs = [].slice.call(document.querySelectorAll('.tab'));
  function show(t) {
    ai = tabs.indexOf(t);
    tabs.forEach(function (b) { b.setAttribute('aria-selected', String(b === t)); b.tabIndex = b === t ? 0 : -1; });
    document.querySelectorAll('.panel').forEach(function (p) { p.classList.toggle('on', p.id === 'p-' + t.dataset.t); });
  }
  var auto = true, sec = document.getElementById('modulos'), vis = false;
  if ('IntersectionObserver' in window && sec) new IntersectionObserver(function (e) { vis = e[0].isIntersecting; }).observe(sec);
  setInterval(function () { if (auto && vis && !document.hidden) { ai = (ai + 1) % tabs.length; show(tabs[ai]); } }, 5500);
  tabs.forEach(function (b, i) {
    b.tabIndex = i ? -1 : 0;
    b.addEventListener('click', function () { auto = false; show(b); });
    b.addEventListener('keydown', function (e) {
      var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!n) return;
      auto = false; var t = tabs[(i + n + tabs.length) % tabs.length]; t.focus(); show(t); e.preventDefault();
    });
  });
  // Tablero de ejemplo: contadores y tareas que se completan en bucle
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  document.querySelectorAll('.num').forEach(function (el) {
    var to = +el.dataset.n, pre = el.dataset.pre || '', suf = el.dataset.suf || '', t0 = null;
    function step(ts) { t0 = t0 || ts; var p = Math.min((ts - t0) / 1400, 1), e = 1 - Math.pow(1 - p, 3); el.textContent = pre + fmt(to * e) + suf; if (p < 1) requestAnimationFrame(step); }
    requestAnimationFrame(step);
  });
  // Mi día: se completan tareas y se escribe una captura rápida en bucle
  var cs = [].slice.call(document.querySelectorAll('.tc')), cnt = document.getElementById('sCount');
  function setDone(n) { cs.forEach(function (c, i) { c.classList.toggle('on', i < n); }); if (cnt) cnt.textContent = n + ' de 4 listo' + (n === 1 ? '' : 's'); }
  setDone(1);
  var capT = document.getElementById('capT'), capR = document.getElementById('capR');
  var caps = [['gasté 25 mil en mercado', 'Gasto', 'Mercado', '$ 25.000'], ['me pagaron 1.200.000', 'Ingreso', 'Otros ingresos', '$ 1.200.000'], ['arriendo 800.000 todos los meses', 'Gasto fijo mensual', 'Arriendo', '$ 800.000']];
  if (capT) {
    var ci = 0, ch = 0, done = 1;
    var reduceM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    (function type() {
      var c = caps[ci];
      if (ch === 0) { capR.className = 'cap-r'; capR.innerHTML = ''; }
      if (ch < c[0].length) { capT.textContent = c[0].slice(0, ++ch); setTimeout(type, reduceM ? 0 : 55); return; }
      capR.innerHTML = '<span>' + c[1] + '</span><span>' + c[2] + '</span><span>' + c[3] + '</span> guardado'; capR.className = 'cap-r on';
      done = done >= 4 ? 1 : done + 1; setDone(done);
      setTimeout(function () { ch = 0; ci = (ci + 1) % caps.length; type(); }, 2600);
    })();
  }
})();
