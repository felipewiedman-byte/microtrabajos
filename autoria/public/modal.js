// Ventana emergente para ver certificados sin salir de la página
(function () {
  var mo = document.createElement('div'); mo.className = 'mo';
  mo.innerHTML = '<div class="mb" role="dialog" aria-modal="true"><div class="mh"><b>Certificado de registro</b><span style="display:flex;gap:8px;align-items:center"><a class="btn g s" id="mfull" href="#">Abrir en página completa</a><button class="x" aria-label="Cerrar">&times;</button></span></div><iframe title="Certificado"></iframe></div>';
  document.body.appendChild(mo);
  var fr = mo.querySelector('iframe'), full = mo.querySelector('#mfull');
  function close() { mo.classList.remove('on'); fr.src = 'about:blank'; document.body.style.overflow = ''; }
  mo.addEventListener('click', function (e) { if (e.target === mo || e.target.closest('.x')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-cert]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); fr.src = a.getAttribute('href') + '?embed=1'; full.href = a.getAttribute('href');
    mo.classList.add('on'); document.body.style.overflow = 'hidden';
  });
})();

// Ventana emergente de acceso (entrar / crear cuenta)
(function () {
  var ao = document.createElement('div'); ao.className = 'mo ao';
  ao.innerHTML = '<div class="ab" role="dialog" aria-modal="true"><button class="x" aria-label="Cerrar">&times;</button><div class="abc"></div></div>';
  document.body.appendChild(ao);
  var box = ao.querySelector('.abc');
  function close() { ao.classList.remove('on'); document.body.style.overflow = ''; }
  function open(href) {
    fetch(href + '?modal=1', { credentials: 'same-origin' }).then(function (r) { if (r.redirected || r.url.indexOf('modal=1') < 0) { location.href = href; throw 0; } return r.text(); }).then(function (h) {
      box.innerHTML = h; ao.classList.add('on'); document.body.style.overflow = 'hidden';
      var f = box.querySelector('input'); if (f) setTimeout(function () { f.focus(); }, 50);
    }).catch(function (e) { if (e !== 0) location.href = href; });
  }
  ao.addEventListener('click', function (e) { if (e.target === ao || e.target.closest('.ao .x')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  // Enviar el formulario de captura desde el popup: si hay error se muestra dentro del popup; si sale bien, se va al registro
  box.addEventListener('submit', function (e) {
    var f = e.target; if (!f.matches || !f.matches('form[action="/capturar"]')) return; e.preventDefault();
    fetch('/capturar?modal=1', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(f)).toString() })
      .then(function (r) { if (r.redirected) { location.href = r.url; throw 0; } return r.text(); })
      .then(function (h) { box.innerHTML = h; }).catch(function (x) { if (x !== 0) location.href = '/capturar'; });
  });
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var h = a.getAttribute('href'); if (h !== '/entrar' && h !== '/crear-cuenta' && h !== '/capturar') return;
    e.preventDefault();
    var sh = document.getElementById('sheet'); if (sh) sh.classList.remove('on');
    open(h);
  });
})();
