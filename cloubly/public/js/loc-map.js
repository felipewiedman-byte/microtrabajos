// Mapa de ubicación (Mi negocio): el dueño arrastra el pin a su ubicación exacta. Externo (no en línea)
// porque la política de seguridad del sitio bloquea los scripts en línea.
(function () {
  var el = document.getElementById('locMap'); if (!el || !window.L) return;
  var latIn = document.getElementById('locLat'), lngIn = document.getElementById('locLng');
  var hasPin = el.dataset.lat && el.dataset.lng;
  var start = hasPin ? [Number(el.dataset.lat), Number(el.dataset.lng)] : [4.6097, -74.0817]; // sin pin: centra en Bogotá, el dueño navega a su ciudad
  var map = L.map(el).setView(start, hasPin ? 15 : 5);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  var marker = L.marker(start, { draggable: true }).addTo(map);
  function sync(ll) { latIn.value = ll.lat.toFixed(6); lngIn.value = ll.lng.toFixed(6); }
  if (hasPin) sync(marker.getLatLng());
  marker.on('dragend', function () { sync(marker.getLatLng()); });
  map.on('click', function (e) { marker.setLatLng(e.latlng); sync(e.latlng); });
})();
