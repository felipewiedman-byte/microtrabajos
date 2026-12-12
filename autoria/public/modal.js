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
