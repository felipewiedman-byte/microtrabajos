// Acciones de la interfaz sin código en línea (así la política CSP puede bloquear scripts ajenos)
document.addEventListener('click', function (e) {
  var t = e.target.closest ? e.target.closest('[data-print],[data-copytext],[data-swap],[data-noop]') : null; if (!t) return;
  if (t.hasAttribute('data-noop')) { e.preventDefault(); return; }
  if (t.hasAttribute('data-print')) { window.print(); return; }
  if (t.hasAttribute('data-copytext')) { if (navigator.clipboard) navigator.clipboard.writeText(t.getAttribute('data-copytext')); t.textContent = '¡Copiado!'; return; }
  var ids = t.getAttribute('data-swap').split(','); var a = document.getElementById(ids[0]); var b = document.getElementById(ids[1]);
  if (a) a.style.display = 'none'; if (b) b.style.display = 'block';
});
document.addEventListener('submit', function (e) {
  var f = e.target; var msg = f.getAttribute && f.getAttribute('data-busy'); if (!msg) return;
  var b = f.querySelector('button'); if (b) { b.disabled = true; b.textContent = msg; }
});
