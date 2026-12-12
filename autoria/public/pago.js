// El pago se abre en una ventana aparte para que el usuario no pierda su página.
// La ventana avisa por BroadcastChannel (funciona aunque PayPal/Mercado Pago corten la relación con la ventana original).
(function () {
  var bc = window.BroadcastChannel ? new BroadcastChannel('autoria-pago') : null;
  var q = new URLSearchParams(location.search);
  // --- Ventana de pago: al terminar avisa a la página original y se cierra ---
  if (location.pathname === '/pago/resultado' && q.get('p') === '1') {
    var m = document.querySelector('meta[name="pago-estado"]'); var est = m ? m.content : 'pendiente';
    if (bc) bc.postMessage({ pago: est });
    var volver = function () { window.close(); setTimeout(function () { location.href = '/cuenta'; }, 400); };
    var b = document.querySelector('.card a.btn');
    if (b) { b.textContent = 'Cerrar y volver'; b.removeAttribute('href'); b.style.cursor = 'pointer'; b.onclick = volver; }
    if (est === 'ok') setTimeout(volver, 4000);
    return;
  }
  // --- Página original ---
  function aviso(txt, href, label) {
    var d = document.getElementById('pagoaviso'); if (d) d.remove();
    d = document.createElement('div'); d.id = 'pagoaviso'; d.className = 'tip';
    d.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:50;max-width:92vw;display:flex;gap:12px;align-items:center;background:#0e1f15';
    d.innerHTML = '<span></span>'; d.firstChild.textContent = txt;
    var a = document.createElement('a'); a.className = 'btn s'; a.href = href; a.textContent = label; d.appendChild(a); document.body.appendChild(d);
  }
  if (bc) bc.onmessage = function (e) {
    var p = e.data && e.data.pago; if (!p) return;
    if (p === 'ok') location.href = '/cuenta';
    else if (p === 'pendiente') aviso('Estamos confirmando tu pago.', '/cuenta', 'Ver mi cuenta');
  };
  document.addEventListener('submit', function (e) {
    var f = e.target; if (!f.action || f.action.indexOf('/pagar/') < 0) return;
    var w = 520, h = 740, l = Math.max(0, (screen.width - w) / 2), t = Math.max(0, (screen.height - h) / 2);
    var win = window.open('', 'pago', 'popup=yes,width=' + w + ',height=' + h + ',left=' + l + ',top=' + t);
    f.target = win ? 'pago' : '_blank';      // si el navegador la bloquea, se abre en pestaña nueva
    if (win) { try { win.document.write('<title>Pago</title><body style="background:#000;color:#fff;font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0">Conectando con el medio de pago...</body>'); } catch (x) {} }
  });
})();
