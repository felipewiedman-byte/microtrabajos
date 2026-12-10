(function () {
  // Logos: cada uno viene del servidor (data-src). Si falta o no carga, se queda el logo de respaldo (nube + nombre).
  [['logo', ''], ['logo-life', '']].forEach(function (c) {
    var el = document.getElementById(c[0]); if (!el) return;
    var src = el.getAttribute('data-src') || c[1]; if (!src) return;
    var im = new Image();
    im.onload = function () {
      el.textContent = ''; im.alt = c[0] === 'logo' ? 'Cloubly' : 'Cloubly Life';
      if (el.getAttribute('data-w') === '1') im.style.filter = 'brightness(0) invert(1)';
      el.appendChild(im);
    };
    im.src = src;
  });
})();
