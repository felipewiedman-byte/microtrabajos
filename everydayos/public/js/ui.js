/* NEXORA UI: entrada progresiva, contadores, barras, transición entre páginas. */
(function () {
  'use strict';
  var reduce = false; // movimiento siempre activo: la web debe sentirse viva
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
    return; // navegación nativa: sin retraso ni desvanecido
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
  /* Organizador genérico de listas: [data-organize] con hijos [data-item]
     (data-q = texto buscable, data-chip = categoría, data-group = encabezado, p. ej. el mes).
     Añade buscador, filtros, encabezados por grupo y "Ver más" para que la lista nunca se desborde. */
  function organize() {
    document.querySelectorAll('[data-organize]').forEach(function (box) {
      var items = [].slice.call(box.querySelectorAll(':scope > [data-item]'));
      if (!items.length) return;
      var page = Number(box.getAttribute('data-page')) || 8, shown = page, q = '', chip = '';
      var chips = Array.from(new Set(items.map(function (i) { return i.getAttribute('data-chip') || ''; }).filter(Boolean)));
      var bar = document.createElement('div'); bar.className = 'nx-org-bar flex flex-wrap items-center gap-2 px-1 pt-3 pb-2';
      var id = 'org-' + Math.random().toString(36).slice(2, 7);
      var html = '<label class="sr-only" for="' + id + '">Buscar</label><input id="' + id + '" type="search" placeholder="Buscar…" class="rounded-lg border border-slate-200 px-3 py-1.5 text-[12.5px] w-full sm:w-56 focus:outline-none focus:ring-2 focus:ring-[#246bfd]/30">';
      if (chips.length > 1 && chips.length < 9) html += '<div class="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar">' + ['Todo'].concat(chips).map(function (c, i) { return '<button type="button" data-c="' + (i ? c.replace(/"/g, '&quot;') : '') + '" class="px-2.5 py-1 rounded-full text-[11px] font-bold ' + (i ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-[#246bfd] text-white') + '">' + c.replace(/</g, '&lt;') + '</button>'; }).join('') + '</div>';
      html += '<span class="ml-auto text-[11px] font-semibold text-slate-400" data-n></span>';
      bar.innerHTML = html; box.insertBefore(bar, box.firstChild);
      var more = document.createElement('button'); more.type = 'button'; more.className = 'block mx-auto my-3 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-[12px] font-bold text-slate-600'; box.appendChild(more);
      var none = document.createElement('p'); none.className = 'hidden text-center text-[12.5px] text-slate-500 py-5'; none.textContent = 'Nada coincide con tu búsqueda.'; box.appendChild(none);
      var heads = {};
      items.forEach(function (it) { var g = it.getAttribute('data-group'); if (g && !heads[g]) { var h = document.createElement('p'); h.className = 'nx-org-head text-[10.5px] font-bold uppercase tracking-wider text-slate-400 px-1 pt-3 pb-1 border-0'; h.textContent = g; heads[g] = h; box.insertBefore(h, it); } });
      function apply() {
        var vis = items.filter(function (i) { return (!chip || i.getAttribute('data-chip') === chip) && (!q || (i.getAttribute('data-q') || i.textContent).toLowerCase().indexOf(q) !== -1); });
        items.forEach(function (i) { i.hidden = true; });
        vis.slice(0, shown).forEach(function (i) { i.hidden = false; });
        Object.keys(heads).forEach(function (g) { heads[g].hidden = !vis.slice(0, shown).some(function (i) { return i.getAttribute('data-group') === g; }); });
        var rest = vis.length - Math.min(vis.length, shown);
        more.hidden = rest <= 0; more.textContent = 'Ver ' + Math.min(rest, page) + ' más (' + rest + ' restantes)';
        none.classList.toggle('hidden', !!vis.length); bar.querySelector('[data-n]').textContent = vis.length + ' de ' + items.length;
        if (items.length <= page && !q && !chip && chips.length < 2) { bar.hidden = true; }
      }
      bar.querySelector('input').addEventListener('input', function (e) { q = e.target.value.trim().toLowerCase(); shown = page; apply(); });
      bar.addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (!b) return; chip = b.getAttribute('data-c'); shown = page; bar.querySelectorAll('[data-c]').forEach(function (x) { var on = x === b; x.classList.toggle('bg-[#246bfd]', on); x.classList.toggle('text-white', on); x.classList.toggle('bg-slate-100', !on); x.classList.toggle('text-slate-600', !on); }); apply(); });
      more.addEventListener('click', function () { shown += page; apply(); });
      apply();
    });
  }
  function ripples() {
    document.addEventListener('pointerdown', function (e) {
      var b = e.target.closest && e.target.closest('button, a.tint-tile, a[class*="px-"][class*="rounded"], .nx-ripple');
      if (!b || reduce || b.disabled) return;
      var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height), w = document.createElement('span');
      w.className = 'nx-wave'; w.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
      if (getComputedStyle(b).position === 'static') b.style.position = 'relative'; b.style.overflow = 'hidden'; b.appendChild(w); setTimeout(function () { w.remove(); }, 650);
    });
  }
  function navActive() { var a = document.querySelector('nav a.bg-\\[\\#2457d6\\]'), n = a && a.closest('nav'); if (!n) return; var d = a.getBoundingClientRect().bottom - n.getBoundingClientRect().bottom; if (d > 0) n.scrollTop += d + 8; }

  /* Vida: barra de progreso al navegar, entrada al hacer scroll, gráficas que se redibujan al verse y cifras que cuentan. */
  function life() {
    var bar = document.createElement('div'); bar.id = 'nx-progress'; document.body.appendChild(bar);
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]'); if (!a || a.target || e.defaultPrevented) return;
      var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
      if (u.origin !== location.origin || u.pathname === location.pathname) return;
      bar.style.opacity = '1'; bar.style.width = '70%';
    });
    window.addEventListener('pageshow', function () { bar.style.opacity = '0'; bar.style.width = '0'; });
    if (!('IntersectionObserver' in window)) return;
    // Bloques con animación de entrada que están fuera de pantalla: esperan a que se vean
    var fu = [].slice.call(document.querySelectorAll('.fade-up')).filter(function (el) { return el.getBoundingClientRect().top > innerHeight - 40; });
    var io1 = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.style.animationPlayState = 'running'; io1.unobserve(x.target); } }); }, { threshold: 0.08 });
    fu.forEach(function (el) { el.style.animationPlayState = 'paused'; io1.observe(el); });
    setTimeout(function () { fu.forEach(function (el) { el.style.animationPlayState = 'running'; }); }, 6000);
    // Gráficas fuera de pantalla: se animan al aparecer
    var io2 = new IntersectionObserver(function (en) { en.forEach(function (x) {
      if (!x.isIntersecting) return; io2.unobserve(x.target);
      var ch = window.Chart && Chart.getChart && Chart.getChart(x.target); if (ch && x.target.__late) { ch.reset(); ch.update(); }
    }); }, { threshold: 0.25 });
    window.addEventListener('load', function () { document.querySelectorAll('canvas').forEach(function (c) { if (c.getBoundingClientRect().top > innerHeight) { c.__late = true; io2.observe(c); } }); });
    // Cifras con formato 1.234.567 / $1.234 / 45%: cuentan desde cero al aparecer
    var io3 = new IntersectionObserver(function (en) { en.forEach(function (x) {
      if (!x.isIntersecting) return; io3.unobserve(x.target); var el = x.target, m = el.__cu; if (!m) return;
      var t0 = performance.now(), dur = 900;
      (function step(t) { var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = m.pre + Math.round(m.n * e).toLocaleString('es-CO') + m.suf; if (p < 1) requestAnimationFrame(step); else el.textContent = m.full; })(t0);
    }); }, { threshold: 0.4 });
    document.querySelectorAll('.count-pop').forEach(function (el) {
      if (el.children.length || el.querySelector('[data-count]')) return;
      var full = el.textContent.trim(), m = /^([^\d]*?)(\d{1,3}(?:\.\d{3})*|\d+)(\s?%|\s?d|\s?h)?$/.exec(full);
      if (!m || m[1].length > 3) return;
      el.__cu = { pre: m[1], n: Number(m[2].replace(/\./g, '')), suf: m[3] || '', full: full }; io3.observe(el);
    });
  }
  function boot() { navActive(); ripples(); reveal(); countUp(); bars(); lifts(); transitions(); organize(); life(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('load', navActive); setTimeout(navActive, 400);
})();
