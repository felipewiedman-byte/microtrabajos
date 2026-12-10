(function () {
  // Logo: el que ya está en Marca del admin (el servidor lo indica en data-src); si no, /static/img/logo-bienvenida.png
  var l = document.getElementById('logo'), src = l.getAttribute('data-src') || '/static/img/logo-bienvenida.png', im = new Image();
  im.onload = function () {
    l.textContent = ''; im.alt = 'Cloubly';
    im.style.cssText = 'height:38px;width:auto;max-width:220px;display:block' + (l.getAttribute('data-w') === '1' ? ';filter:brightness(0) invert(1)' : '');
    l.appendChild(im);
  };
  im.src = src;
})();
