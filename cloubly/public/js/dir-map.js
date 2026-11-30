// Mapa del directorio (lista + mapa): pines de los negocios con ubicación marcada. Externo (no en línea)
// porque la política de seguridad del sitio bloquea los scripts en línea.
(function () {
  var el = document.getElementById('dirMap'); if (!el || !window.L) return;
  var pins = JSON.parse(el.dataset.pins);
  var map = L.map(el).setView([pins[0].lat, pins[0].lng], pins.length > 1 ? 12 : 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">OpenStreetMap</a>' }).addTo(map);
  var group = [];
  pins.forEach(function (p) {
    var m = L.marker([p.lat, p.lng]).addTo(map).bindPopup('<b>' + p.name.replace(/</g, '&lt;') + '</b><br><a href="' + p.url + '" target="_blank" rel="noopener">Ver página</a>');
    group.push(m);
  });
  if (group.length > 1) map.fitBounds(L.featureGroup(group).getBounds().pad(0.2));
})();
