(function () {
  // Logo propio: si existe /static/img/logo-bienvenida.png reemplaza al logo por defecto
  var im = new Image();
  im.onload = function () { var l = document.getElementById('logo'); l.textContent = ''; im.alt = 'Cloubly'; im.style.cssText = 'height:38px;width:auto;display:block'; l.appendChild(im); };
  im.src = '/static/img/logo-bienvenida.png';
  // Captura rápida escrita letra por letra
  var t = document.getElementById('capT'); if (!t) return;
  var caps = ['gasté 25 mil en mercado', 'me pagaron 1.200.000', 'arriendo 800.000 todos los meses'], i = 0, n = 0;
  (function type() {
    if (n < caps[i].length) { t.textContent = caps[i].slice(0, ++n); setTimeout(type, 60); return; }
    setTimeout(function () { n = 0; i = (i + 1) % caps.length; type(); }, 2400);
  })();
})();
