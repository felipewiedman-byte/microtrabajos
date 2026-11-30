// Mapa del directorio (lista + mapa): pines de los negocios con ubicación marcada. Externo (no en línea)
// porque la política de seguridad del sitio bloquea los scripts en línea.
(function () {
  var el = document.getElementById('dirMap'); if (!el || !window.L) return;
  var pins = JSON.parse(el.dataset.pins);
  var map = L.map(el).setView([pins[0].lat, pins[0].lng], pins.length > 1 ? 12 : 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">OpenStreetMap</a>' }).addTo(map);
  // Pin propio por negocio (con su color de marca), en vez del icono por defecto de Leaflet, que depende de
  // una imagen externa que la política de seguridad del sitio no permite cargar.
  function pinIcon(color) {
    return L.divIcon({
      className: 'dir-map-marker',
      html: '<svg width="30" height="30" viewBox="0 0 24 24" fill="' + (color || '#0f766e') + '" stroke="#fff" stroke-width="1"><path d="M12 0C7.6 0 4 3.6 4 8c0 5.4 7 15.5 7.3 15.9.2.3.6.4.9.1.1 0 .1-.1.1-.1C12.6 23.5 20 13.4 20 8c0-4.4-3.6-8-8-8zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6z"/></svg>',
      iconSize: [30, 30], iconAnchor: [15, 30],
    });
  }
  var group = [];
  pins.forEach(function (p) {
    var m = L.marker([p.lat, p.lng], { icon: pinIcon(p.color) }).addTo(map).bindPopup('<b>' + p.name.replace(/</g, '&lt;') + '</b><br><a href="' + p.url + '" target="_blank" rel="noopener">Ver página</a>');
    group.push(m);
  });
  if (group.length > 1) map.fitBounds(L.featureGroup(group).getBounds().pad(0.2));
})();
