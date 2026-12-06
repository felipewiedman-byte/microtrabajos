/* NEXORA UI: entrada progresiva, contadores, barras, transición entre páginas. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function reveal() {
    var sel = '.bg-white.rounded-xl, .bg-white.rounded-2xl, .vivid-card, .tint-tile, .nx-empty, [data-reveal]';
    var els = Array.prototype.filter.call(document.querySelectorAll(sel), function (e) {
      return !e.classList.contains('fade-up') && !e.closest('.fade-up') && !e.closest('#nx-panel') && !e.closest('.nx-bubble') && !e.closest('[id^=nexora-]') && !e.closest('.nx-rv');
    });
    if (reduce || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('nx-in'); io.unobserve(en.target); } });
    }, { threshold: 0.05 });
    els.forEach(function (e, i) { e.style.setProperty('--i', String(Math.min(i, 10))); e.classList.add('nx-rv'); io.observe(e); });
    setTimeout(function () { els.forEach(function (e) { e.classList.add('nx-in'); }); }, 2500); // red de seguridad
  }
  function countUp() {
    document.querySelectorAll('[data-count]').forEach(function (el) {
      var to = Number(el.getAttribute('data-count')) || 0, pre = el.getAttribute('data-prefix') || '';
      if (reduce || !to) { el.textContent = pre + to.toLocaleString('es-CO'); return; }
      var t0 = performance.now(), dur = 900;
      (function step(t) {
        var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = pre + Math.round(to * e).toLocaleString('es-CO');
        if (p < 1) requestAnimationFrame(step);
      })(t0);
    });
  }
  function bars() {
    document.querySelectorAll('[data-bar]').forEach(function (b) {
      var f = b.firstElementChild; if (!f) return;
      var w = b.getAttribute('data-bar') + '%'; f.style.width = reduce ? w : '0%';
      if (!reduce) requestAnimationFrame(function () { requestAnimationFrame(function () { f.style.width = w; }); });
    });
  }
  function lifts() { document.querySelectorAll('a.tint-tile, .vivid-card a, [data-lift]').forEach(function (e) { e.classList.add('nx-lift'); }); }
  function transitions() {
    if (reduce) return;
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.hasAttribute('download')) return;
      var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
      if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search) || /^\/(logout|webhooks)/.test(u.pathname) || a.hasAttribute('data-nx-focus')) return;
      e.preventDefault(); document.body.classList.add('nx-leaving');
      setTimeout(function () { location.href = a.href; }, 140);
    });
    window.addEventListener('pageshow', function () { document.body.classList.remove('nx-leaving'); });
  }
  function boot() { reveal(); countUp(); bars(); lifts(); transitions(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
