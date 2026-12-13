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

// Foto de perfil: se envía la imagen tal cual y el servidor la recorta y reduce
document.addEventListener('change', function (e) {
  var i = e.target; if (!i.hasAttribute || !i.hasAttribute('data-foto') || !i.files || !i.files[0]) return;
  var f = i.files[0]; var err = document.getElementById('fotoErr'); var show = function (m) { if (err) { err.textContent = m; err.style.display = 'block'; } };
  if (f.size > 3 * 1048576) { show('La imagen pesa más de 3 MB.'); return; }
  var m = document.querySelector('meta[name=csrf]');
  fetch('/cuenta/foto', { method: 'POST', headers: { 'x-csrf': m ? m.content : '', 'content-type': f.type || 'application/octet-stream' }, body: f })
    .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
    .then(function (x) { if (x.ok) location.reload(); else show(x.j.error || 'No se pudo subir la foto.'); })
    .catch(function () { show('No se pudo subir la foto. Revisa tu conexión.'); });
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t && t.getAttribute && t.getAttribute('data-selall')) {
    document.querySelectorAll('input[data-sel="' + t.getAttribute('data-selall') + '"]').forEach(function (c) { c.checked = t.checked; });
  }
});

// Logo del sello (planes con marca): se envía tal cual y el servidor lo reduce
document.addEventListener('change', function (e) {
  var i = e.target; if (!i.hasAttribute || !i.hasAttribute('data-marca') || !i.files || !i.files[0]) return;
  var f = i.files[0]; var err = document.getElementById('marcaErr'); var show = function (m) { if (err) { err.textContent = m; err.style.display = 'block'; } };
  if (f.size > 2 * 1048576) { show('La imagen pesa más de 2 MB.'); return; }
  var m = document.querySelector('meta[name=csrf]');
  fetch('/cuenta/marca', { method: 'POST', headers: { 'x-csrf': m ? m.content : '', 'content-type': f.type || 'application/octet-stream' }, body: f })
    .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
    .then(function (x) { if (x.ok) location.reload(); else show(x.j.error || 'No se pudo subir el logo.'); })
    .catch(function () { show('No se pudo subir el logo. Revisa tu conexión.'); });
});
