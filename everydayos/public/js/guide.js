/* Guía interactiva de NEXORA: recorrido paso a paso, bienvenida, ayuda contextual,
   avisos, estados vacíos y progreso (se guarda en el servidor y en el navegador). */
(function () {
  'use strict';
  if (window.__nxGuide) return;
  window.__nxGuide = true;
  if (!document.querySelector('aside, #nexora-search-wrap')) return; // login, registro...

  var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LS = 'nx_guide_done';
  var path = location.pathname.replace(/\/+$/, '') || '/';
  var pageKey = path === '/' ? 'dashboard' : path.split('/')[1];
  var csrf = (document.querySelector('meta[name="csrf-token"]') || {}).content || '';
  var kb = null, done = new Set();
  try { JSON.parse(localStorage.getItem(LS) || '[]').forEach(function (k) { done.add(k); }); } catch (e) {}

  /* ---------- utilidades ---------- */
  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(method, url, body) {
    return fetch(url, { method: method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(Array.from(done))); } catch (e) {} }
  function markDone(key) { if (done.has(key)) return; done.add(key); saveLocal(); api('POST', '/api/guide', { key: key }); }
  function loadKB() {
    if (kb) return Promise.resolve(kb);
    return fetch('/api/help', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) { kb = j; return kb; });
  }
  function visible(n) { if (!n) return false; var r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== 'hidden'; }

  /* ---------- notificaciones ---------- */
  window.nxToast = function (msg, type) {
    var box = document.getElementById('nx-toasts');
    if (!box) { box = el('div', { id: 'nx-toasts', 'aria-live': 'polite' }); document.body.appendChild(box); }
    var t = el('div', { class: 'nx-toast ' + (type || '') , role: 'status' }, esc(msg));
    box.appendChild(t);
    setTimeout(function () { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 300); }, 4200);
  };


  /* ---------- confirmaciones (modal) ---------- */
  window.nxConfirm = function (opts) {
    return new Promise(function (resolve) {
      var prev = document.activeElement;
      var shield = el('div', { class: 'nx-shield', style: 'background:rgba(11,31,77,.55);z-index:9600' });
      var box = el('div', { class: 'nx-bubble nx-center', style: 'z-index:9601;width:min(420px,calc(100vw - 28px))', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'nx-c-t', 'aria-describedby': 'nx-c-x' },
        '<h2 class="nx-title" id="nx-c-t" style="padding-right:0">' + esc(opts.title || '¿Seguro?') + '</h2><p class="nx-text" id="nx-c-x">' + esc(opts.text || '') + '</p>' +
        '<div class="nx-actions" style="justify-content:flex-end"><button class="nx-btn nx-ghost" type="button" data-r="0">Cancelar</button>' +
        '<button class="nx-btn nx-primary" type="button" data-r="1" style="' + (opts.danger ? 'background:#e11d48' : '') + '">' + esc(opts.confirmLabel || 'Aceptar') + '</button></div>');
      document.body.appendChild(shield); document.body.appendChild(box);
      function close(v) { document.removeEventListener('keydown', onKey, true); shield.remove(); box.remove(); if (prev && prev.focus) prev.focus(); resolve(v); }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); close(false); }
        else if (e.key === 'Tab') { var f = box.querySelectorAll('button'); if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
      }
      document.addEventListener('keydown', onKey, true);
      shield.addEventListener('click', function () { close(false); });
      box.addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (b) close(b.getAttribute('data-r') === '1'); });
      box.querySelector('[data-r="0"]').focus(); // el foco empieza en "Cancelar": evita borrar sin querer
    });
  };

  /* Eliminar: siempre pide confirmación con un texto claro. */
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || f.__nxOk || !/\/delete$/.test(f.getAttribute('action') || '') && !f.hasAttribute('data-confirm')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var label = (f.querySelector('button') || {}).textContent || '';
    window.nxConfirm({
      title: f.getAttribute('data-confirm-title') || '¿Eliminar esto?',
      text: f.getAttribute('data-confirm') || 'Se eliminará de forma definitiva y no se puede deshacer.',
      confirmLabel: /✕/.test(label) ? 'Sí, eliminar' : 'Sí, ' + (label.trim().toLowerCase() || 'eliminar'), danger: true
    }).then(function (ok) { if (ok) { f.__nxOk = true; if (f.requestSubmit) f.requestSubmit(); else HTMLFormElement.prototype.submit.call(f); } });
  }, true);

  /* Evitar registros duplicados: el botón se bloquea mientras se guarda. */
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (e.defaultPrevented || !f || (f.method || '').toLowerCase() !== 'post' || f.hasAttribute('data-nolock')) return;
    var multipart = /multipart/i.test(f.enctype || '');
    f.querySelectorAll('button[type=submit], button:not([type]), input[type=submit]').forEach(function (b) {
      if (b.tagName === 'BUTTON') { b.setAttribute('data-nx-label', b.innerHTML); b.textContent = multipart ? 'Subiendo…' : 'Guardando…'; }
      b.disabled = true; b.setAttribute('aria-busy', 'true'); b.style.opacity = '.7';
    });
  });
  window.addEventListener('pageshow', function (ev) { // volver atrás: restaurar botones
    if (!ev.persisted) return;
    document.querySelectorAll('[data-nx-label]').forEach(function (b) { b.innerHTML = b.getAttribute('data-nx-label'); b.disabled = false; b.removeAttribute('aria-busy'); b.style.opacity = ''; });
  });

  /* Mensajes de validación en lenguaje cotidiano. */
  document.addEventListener('invalid', function (e) {
    var t = e.target; if (!t || !t.setCustomValidity) return;
    var v = t.validity, msg = '';
    if (v.valueMissing) msg = t.type === 'checkbox' ? 'Marca esta casilla para continuar.' : 'Este dato es necesario para guardar.';
    else if (v.typeMismatch) msg = t.type === 'email' ? 'Escribe un correo válido, por ejemplo nombre@correo.com.' : 'Revisa que esté bien escrito.';
    else if (v.rangeUnderflow) msg = 'El valor es demasiado bajo.';
    else if (v.rangeOverflow) msg = 'El valor es demasiado alto.';
    else if (v.badInput) msg = 'Escribe solo números.';
    else if (v.tooShort) msg = 'Es demasiado corto.';
    if (msg) t.setCustomValidity(msg);
  }, true);
  document.addEventListener('input', function (e) { if (e.target && e.target.setCustomValidity) e.target.setCustomValidity(''); }, true);

  /* Avisos de "guardado": se muestran como notificación elegante. */
  function flashToToasts() {
    document.querySelectorAll('div.mb-4.bg-emerald-50.border-emerald-200, div.mb-4.bg-rose-50.border-rose-200').forEach(function (n) {
      var txt = n.textContent.trim(); if (!txt) return;
      window.nxToast(txt, n.className.indexOf('rose') !== -1 ? 'err' : 'ok'); n.remove();
    });
  }

  /* ---------- localizar elementos de un paso ---------- */
  function mainForm() {
    var pref = document.querySelector('form[data-main]'); if (visible(pref)) return pref;
    var forms = document.querySelectorAll('form[method="post"], form[method="POST"]');
    for (var i = 0; i < forms.length; i++) {
      var a = forms[i].getAttribute('action') || '';
      if (/(delete|toggle|status|favorito|progreso|estado|items|logout|comprar)/.test(a)) continue;
      if (visible(forms[i])) return forms[i];
    }
    return null;
  }
  function card(n) { return n ? (n.closest('.bg-white, [class*="rounded-xl"], [class*="rounded-2xl"]') || n) : null; }
  function resolve(sel) {
    if (!sel) return null;
    var n = null;
    switch (sel) {
      case '@menu': n = [document.querySelector('aside nav'), document.querySelector('nav.fixed')].filter(visible)[0]; break;
      case '@search': n = document.getElementById('nexora-search-wrap'); break;
      case '@notif': n = document.getElementById('nexora-notif-btn'); break;
      case '@help': n = document.getElementById('nx-help-btn'); break;
      case '@form': n = card(mainForm()); break;
      case '@kpis': var v = document.querySelector('.vivid-card, .tint-tile'); n = v && v.parentElement; break;
      case '@chart': n = card(document.querySelector('canvas')); break;
      case '@list':
        n = document.querySelector('.nx-empty') || document.querySelector('[data-tour-list], #t-groups, #ev-groups');
        if (!n) { var d = document.querySelector('form[action$="/delete"], form[action$="/toggle"]'); n = d && (d.closest('.bg-white') || d.parentElement.parentElement); }
        if (!n) { var g = document.querySelector('a[href^="/tienda/"], a[href*="/abrir"], .grid a'); n = g && (g.closest('.grid') || g.parentElement); }
        break;
      default: try { n = document.querySelector(sel); } catch (e) { n = null; }
    }
    return visible(n) ? n : null;
  }

  /* ---------- motor del recorrido ---------- */
  var tour = null;
  function endTour(markKey) {
    if (!tour) return;
    document.removeEventListener('keydown', tour.onKey, true);
    window.removeEventListener('resize', tour.onMove); window.removeEventListener('scroll', tour.onMove, true);
    tour.nodes.forEach(function (n) { n.remove(); });
    var key = tour.key; tour = null;
    if (key) markDone(key);
    var b = document.getElementById('nx-help-btn'); if (b) b.focus();
  }
  function startTour(steps, key) {
    if (tour) endTour();
    if (!steps || !steps.length) return;
    closePanel(true);
    var shield = el('div', { class: 'nx-shield' });
    var spot = el('div', { class: 'nx-spot nx-none' });
    var bubble = el('div', { class: 'nx-bubble', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'nx-t-title', 'aria-describedby': 'nx-t-text' });
    document.body.appendChild(shield); document.body.appendChild(spot); document.body.appendChild(bubble);
    var T = tour = { i: 0, steps: steps, key: key, nodes: [shield, spot, bubble] };

    function place() {
      var s = T.steps[T.i], target = resolve(s.sel);
      if (!target) { spot.classList.add('nx-none'); bubble.classList.add('nx-center'); bubble.style.top = bubble.style.left = ''; return; }
      bubble.classList.remove('nx-center'); spot.classList.remove('nx-none');
      var r = target.getBoundingClientRect(), pad = 8;
      spot.style.top = (r.top - pad) + 'px'; spot.style.left = (r.left - pad) + 'px';
      spot.style.width = (r.width + pad * 2) + 'px'; spot.style.height = (r.height + pad * 2) + 'px';
      var bw = bubble.offsetWidth, bh = bubble.offsetHeight, vw = innerWidth, vh = innerHeight, top, left;
      if (vh - r.bottom - pad > bh + 16) top = r.bottom + pad + 12;               // debajo
      else if (r.top - pad > bh + 16) top = r.top - pad - bh - 12;                // encima
      else top = Math.max(12, vh - bh - 12);                                      // abajo de la pantalla
      left = Math.min(Math.max(12, r.left + r.width / 2 - bw / 2), vw - bw - 12);
      bubble.style.top = top + 'px'; bubble.style.left = left + 'px';
    }
    function render() {
      var s = T.steps[T.i], last = T.i === T.steps.length - 1, dots = '';
      for (var d = 0; d < T.steps.length; d++) dots += '<i class="' + (d === T.i ? 'on' : d < T.i ? 'past' : '') + '"></i>';
      bubble.innerHTML =
        '<button class="nx-x" type="button" aria-label="Salir del recorrido" data-a="exit">&times;</button>' +
        '<div class="nx-step">Paso ' + (T.i + 1) + ' de ' + T.steps.length + '</div>' +
        '<h2 class="nx-title" id="nx-t-title">' + esc(s.title) + '</h2><p class="nx-text" id="nx-t-text">' + esc(s.text) + '</p>' +
        '<div class="nx-dots" aria-hidden="true">' + dots + '</div>' +
        '<div class="nx-actions">' +
          (T.i > 0 ? '<button class="nx-btn nx-ghost" type="button" data-a="back">Volver</button>' : '') +
          '<span class="nx-grow"></span>' +
          (!last ? '<button class="nx-btn nx-link" type="button" data-a="skip" aria-label="Omitir recorrido">Omitir</button>' : '') +
          '<button class="nx-btn nx-primary" type="button" data-a="next">' + (last ? '¡Listo!' : 'Continuar') + '</button>' +
        '</div>';
      var target = resolve(s.sel);
      if (target) target.scrollIntoView({ block: 'center', behavior: RM ? 'auto' : 'smooth' });
      setTimeout(place, RM ? 0 : 320); place();
      var nb = bubble.querySelector('[data-a="next"]'); if (nb) nb.focus({ preventScroll: true });
    }
    bubble.addEventListener('click', function (e) {
      var a = e.target.closest('[data-a]'); if (!a) return; a = a.getAttribute('data-a');
      if (a === 'next') { if (T.i >= T.steps.length - 1) endTour(); else { T.i++; render(); } }
      else if (a === 'back') { T.i--; render(); }
      else endTour(); // omitir / salir: no se vuelve a ofrecer solo (se puede repetir desde la ayuda)
    });
    T.onKey = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); endTour(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (T.i < T.steps.length - 1) { T.i++; render(); } }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (T.i > 0) { T.i--; render(); } }
      else if (e.key === 'Tab') { // mantener el foco dentro del cuadro
        var f = bubble.querySelectorAll('button'); if (!f.length) return;
        var first = f[0], lastB = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastB.focus(); }
        else if (!e.shiftKey && document.activeElement === lastB) { e.preventDefault(); first.focus(); }
      }
    };
    T.onMove = function () { requestAnimationFrame(place); };
    document.addEventListener('keydown', T.onKey, true);
    window.addEventListener('resize', T.onMove); window.addEventListener('scroll', T.onMove, true);
    render();
  }

  /* ---------- bienvenida (primera visita) ---------- */
  function showWelcome() {
    var shield = el('div', { class: 'nx-shield', style: 'background:rgba(11,31,77,.68)' });
    var box = el('div', { class: 'nx-bubble nx-center nx-welcome', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'nx-w-t' },
      '<div class="nx-hero" aria-hidden="true"></div><h2 class="nx-title" id="nx-w-t">¡Bienvenido!</h2>' +
      '<p class="nx-text">Este es tu espacio para organizar tu vida, administrar tus actividades y alcanzar tus objetivos.<br>¿Quieres un recorrido de 1 minuto para conocerlo?</p>' +
      '<div class="nx-actions"><button class="nx-btn nx-ghost" type="button" data-a="later">Ahora no</button><button class="nx-btn nx-primary" type="button" data-a="go">Comenzar recorrido</button></div>');
    document.body.appendChild(shield); document.body.appendChild(box);
    function close() { shield.remove(); box.remove(); document.removeEventListener('keydown', onKey, true); markDone('welcome'); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey, true);
    box.addEventListener('click', function (e) {
      var a = e.target.closest('[data-a]'); if (!a) return;
      var go = a.getAttribute('data-a') === 'go'; close();
      if (go) loadKB().then(function (k) { startTour(k.globalTour, 'tour:global'); });
    });
    box.querySelector('[data-a="go"]').focus();
  }

  /* ---------- invitación al recorrido de la sección ---------- */
  function offerPageTour(page) {
    var o = el('div', { class: 'nx-offer', role: 'region', 'aria-label': 'Ayuda de esta sección' },
      '<p style="font-weight:800;font-size:14.5px;margin:0 0 4px">¿Primera vez en ' + esc(page.label) + '?</p>' +
      '<p style="font-size:13px;color:#64748b;margin:0 0 12px;line-height:1.45">Te explico en pocos pasos cómo usar esta sección.</p>' +
      '<div class="nx-actions" style="margin:0"><button class="nx-btn nx-link" type="button" data-a="no">Ahora no</button><span class="nx-grow"></span><button class="nx-btn nx-primary" type="button" data-a="yes">Mostrarme</button></div>');
    document.body.appendChild(o);
    o.addEventListener('click', function (e) {
      var a = e.target.closest('[data-a]'); if (!a) return;
      o.remove(); markDone('tour:' + pageKey);
      if (a.getAttribute('data-a') === 'yes') startTour(page.steps, 'tour:' + pageKey);
    });
  }

  /* ---------- panel de ayuda contextual ---------- */
  var panel = null;
  function closePanel(silent) {
    if (!panel) return;
    var p = panel; panel = null;
    document.removeEventListener('keydown', p.onKey, true);
    p.back.classList.remove('show'); p.el.classList.remove('show');
    setTimeout(function () { p.back.remove(); p.el.remove(); }, RM ? 0 : 300);
    if (!silent) { var b = document.getElementById('nx-help-btn'); if (b) b.focus(); }
  }
  function openPanel() {
    if (panel) return closePanel();
    loadKB().then(function (k) {
      var page = k.pages[pageKey];
      var tip = k.tips[Math.floor(Date.now() / 864e5) % k.tips.length];
      var html = '<header><button class="nx-x" type="button" aria-label="Cerrar ayuda" data-a="close">&times;</button>' +
        '<p style="font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#8fb0ff">¿Cómo funciona?</p>' +
        '<h2 id="nx-p-t">' + esc(page ? page.label : 'NEXORA') + '</h2><p>' + esc(page ? page.intro : 'Tu espacio para organizar tu vida.') + '</p></header><div class="nx-body">';
      if (page) {
        if (page.does && page.does.length) html += '<h3>Qué puedes hacer aquí</h3><ul>' + page.does.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') + '</ul>';
        if (page.steps && page.steps.length) html += '<button class="nx-btn nx-primary" type="button" data-a="tour" style="width:100%;margin-top:18px">▶ Ver el recorrido de esta sección</button>';
        if (page.tips && page.tips.length) html += '<h3>Consejos</h3><ul>' + page.tips.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') + '</ul>';
        if (page.faq && page.faq.length) html += '<h3>Preguntas frecuentes</h3>' + page.faq.map(function (f) { return '<details><summary>' + esc(f.q) + '</summary><p>' + esc(f.a) + '</p></details>'; }).join('');
      }
      html += '<h3>Consejo del día</h3><div class="nx-tipbox"><b>Sabías que…</b>' + esc(tip) + '</div>' +
        '<h3>Más ayuda</h3><div style="display:grid;gap:8px"><button class="nx-btn nx-ghost" type="button" data-a="global">Ver el recorrido general de NEXORA</button><a class="nx-btn nx-ghost" style="text-decoration:none;text-align:center;display:block;line-height:20px" href="/ayuda">Abrir el Centro de ayuda</a></div></div>';
      var back = el('div', { class: 'nx-back' }), p = el('aside', { class: 'nx-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'nx-p-t' }, html);
      document.body.appendChild(back); document.body.appendChild(p);
      requestAnimationFrame(function () { back.classList.add('show'); p.classList.add('show'); });
      panel = { el: p, back: back, onKey: function (e) { if (e.key === 'Escape') { e.preventDefault(); closePanel(); } } };
      document.addEventListener('keydown', panel.onKey, true);
      back.addEventListener('click', function () { closePanel(); });
      p.addEventListener('click', function (e) {
        var a = e.target.closest('[data-a]'); if (!a) return; a = a.getAttribute('data-a');
        if (a === 'close') closePanel();
        else if (a === 'tour') startTour(page.steps, 'tour:' + pageKey);
        else if (a === 'global') startTour(k.globalTour, 'tour:global');
      });
      p.querySelector('.nx-x').focus();
    });
  }

  /* ---------- botón fijo ---------- */
  function mountButton() {
    // Si la página trae su botón en la barra superior (#nx-help-btn), se usa ese; solo si no hay, se crea uno flotante.
    var ex = document.getElementById('nx-help-btn');
    if (ex) { ex.addEventListener('click', openPanel); return; }
    var b = el('button', { id: 'nx-help-btn', class: 'nx-fab', type: 'button', 'aria-label': 'Abrir ayuda: cómo funciona esta página' }, '<span class="nx-q" aria-hidden="true">?</span>¿Cómo funciona?');
    b.addEventListener('click', openPanel);
    document.body.appendChild(b);
  }

  /* ---------- acciones de estados vacíos: llevar al formulario ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-nx-focus]'); if (!b) return;
    var f = mainForm(); if (!f) return;
    var c = card(f); c.scrollIntoView({ block: 'center', behavior: RM ? 'auto' : 'smooth' });
    c.classList.add('nx-pulse'); setTimeout(function () { c.classList.remove('nx-pulse'); }, 2900);
    var inp = f.querySelector('input:not([type=hidden]):not([type=checkbox]), textarea, select'); if (inp) setTimeout(function () { inp.focus({ preventScroll: true }); }, 350);
  });

  /* ---------- tooltips accesibles ---------- */
  document.querySelectorAll('[data-tip]').forEach(function (n) { if (!n.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT)$/.test(n.tagName)) n.setAttribute('tabindex', '0'); if (!n.getAttribute('aria-label') && !n.textContent.trim()) n.setAttribute('aria-label', n.getAttribute('data-tip')); });

  /* ---------- arranque ---------- */
  // Accesibilidad: da nombre a campos y gráficas que no lo tengan (lectores de pantalla).
  var FIELD_NAMES = { priority: 'Prioridad', type: 'Tipo de movimiento', itemDate: 'Fecha', status: 'Estado', logDate: 'Fecha', mood: 'Estado de ánimo', folderId: 'Carpeta', mealType: 'Tipo de comida', courseId: 'Curso', dueDate: 'Fecha límite', sessionDate: 'Fecha de la sesión' };
  function a11yFix() {
    document.querySelectorAll('input:not([type=hidden]):not([type=submit]),select,textarea').forEach(function (e) {
      if (e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.getAttribute('placeholder') || e.getAttribute('title') || e.closest('label') || (e.id && document.querySelector('label[for="' + e.id + '"]'))) return;
      var l = e.previousElementSibling && e.previousElementSibling.tagName === 'LABEL' ? e.previousElementSibling.textContent.trim() : '';
      var n = l || FIELD_NAMES[e.name]; if (n) e.setAttribute('aria-label', n);
    });
    document.querySelectorAll('canvas:not([aria-label])').forEach(function (c) {
      var box = c.closest('section,article,.rounded-2xl,.vivid-card,div'); var h = box && box.querySelector('h2,h3,h4,p');
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Gráfica: ' + ((h && h.textContent.trim().slice(0, 60)) || 'resumen de tus datos'));
    });
  }
  function boot() {
    a11yFix();
    mountButton();
    flashToToasts();
    fetch('/api/guide', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).catch(function () { return null; }).then(function (srv) {
      if (srv && srv.done) { srv.done.forEach(function (k) { done.add(k); }); saveLocal(); }
      var wantsTour = /[?&]tour=1\b/.test(location.search);
      loadKB().then(function (k) {
        var page = k.pages[pageKey];
        if (page) markDone('visit:' + pageKey);
        if (wantsTour && page && page.steps) { history.replaceState(null, '', location.pathname); return setTimeout(function () { startTour(page.steps, 'tour:' + pageKey); }, 500); }
        if (!done.has('welcome')) return setTimeout(showWelcome, 700);
        if (page && page.steps && page.steps.length && !done.has('tour:' + pageKey) && !done.has('visit-seen:' + pageKey)) {
          markDone('visit-seen:' + pageKey);
          setTimeout(function () { if (!tour && !panel) offerPageTour(page); }, 1400);
        }
      }).catch(function () {});
    });
  }
  window.nxGuide = { start: function (steps, key) { startTour(steps, key); }, help: openPanel };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
