// Mapa del directorio (lista + mapa): pines de los negocios con ubicación marcada. Externo (no en línea)
// porque la política de seguridad del sitio bloquea los scripts en línea.
(function () {
  var el = document.getElementById('dirMap'); if (!el || !window.L) return;
  var pins = JSON.parse(el.dataset.pins);
  var map = L.map(el).setView([pins[0].lat, pins[0].lng], pins.length > 1 ? 12 : 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">OpenStreetMap</a>' }).addTo(map);
  // Pin propio por negocio: su logo (o su inicial) en un círculo con su color de marca, con una colita que
  // señala el punto exacto. Así se distingue cada negocio de un vistazo, sin depender del icono por defecto
  // de Leaflet (una imagen externa que la política de seguridad del sitio no deja cargar).
  function pinIcon(p) {
    var esc = function (s) { return String(s).replace(/</g, '&lt;'); };
    var logoSrc = p.logo && p.logo.indexOf('/m/') === 0
      ? p.logo + '?i=' + encodeURIComponent(p.initial) + '&c=' + encodeURIComponent(p.color || '#0f766e')
      : p.logo;
    var inner = p.logo ? '<img src="' + esc(logoSrc) + '" alt="">' : '<span>' + esc(p.initial) + '</span>';
    return L.divIcon({
      className: 'dir-map-marker',
      html: '<div class="dir-map-marker-badge" style="background:' + esc(p.color || '#0f766e') + '">' + inner + '</div><i style="border-top-color:' + esc(p.color || '#0f766e') + '"></i>',
      iconSize: [40, 48], iconAnchor: [20, 48], popupAnchor: [0, -46],
    });
  }
  var group = [];
  pins.forEach(function (p) {
    var m = L.marker([p.lat, p.lng], { icon: pinIcon(p) }).addTo(map).bindPopup('<b>' + p.name.replace(/</g, '&lt;') + '</b><br><a href="' + p.url + '" target="_blank" rel="noopener">Ver página</a>');
    // Leaflet le pone a todo icono propio su clase .leaflet-div-icon, que trae de fábrica un fondo blanco y un
    // borde; se anula también desde aquí (no solo en la hoja de estilos) para que nunca tape el círculo de dentro.
    var elNode = m.getElement();
    if (elNode) { elNode.style.background = 'transparent'; elNode.style.border = '0'; }
    // Si la imagen del logo falla, se cambia por la inicial (sin usar atributos en línea como onerror, que la
    // política de seguridad del sitio también bloquea).
    if (p.logo) {
      var img = elNode && elNode.querySelector('img');
      if (img) {
        var swap = function () { if (img.parentNode) img.replaceWith(Object.assign(document.createElement('span'), { textContent: p.initial })); };
        img.addEventListener('error', swap);
        if (img.complete && img.naturalWidth === 0) swap();
      }
    }
    group.push(m);
  });
  if (group.length > 1) map.fitBounds(L.featureGroup(group).getBounds().pad(0.2));
})();
