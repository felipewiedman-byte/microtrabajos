// Mapa de ubicación (Mi negocio): el dueño arrastra el pin a su ubicación exacta. Externo (no en línea)
// porque la política de seguridad del sitio bloquea los scripts en línea.
(function () {
  var el = document.getElementById('locMap'); if (!el || !window.L) return;
  var latIn = document.getElementById('locLat'), lngIn = document.getElementById('locLng');
  var hasPin = el.dataset.lat && el.dataset.lng;
  var start = hasPin ? [Number(el.dataset.lat), Number(el.dataset.lng)] : [4.6097, -74.0817]; // sin pin: centra en Bogotá, el dueño navega a su ciudad
  var map = L.map(el).setView(start, hasPin ? 15 : 5);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  // Pin propio (en vez del icono por defecto de Leaflet, que depende de una imagen externa que la política
  // de seguridad del sitio no permite cargar): un SVG con el color de marca del negocio.
  var color = el.dataset.color || '#0f766e';
  var icon = L.divIcon({
    className: 'loc-map-pin',
    html: '<svg width="34" height="34" viewBox="0 0 24 24" fill="' + color + '" stroke="#fff" stroke-width="1"><path d="M12 0C7.6 0 4 3.6 4 8c0 5.4 7 15.5 7.3 15.9.2.3.6.4.9.1.1 0 .1-.1.1-.1C12.6 23.5 20 13.4 20 8c0-4.4-3.6-8-8-8zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6z"/></svg>',
    iconSize: [34, 34], iconAnchor: [17, 34],
  });
  var marker = L.marker(start, { draggable: true, icon: icon }).addTo(map);
  // Leaflet le pone a todo icono propio su clase .leaflet-div-icon, que trae de fábrica un fondo blanco y un
  // borde; se anula también desde aquí (no solo en la hoja de estilos) para que nunca tape el pin de dentro.
  var markerEl = marker.getElement();
  if (markerEl) { markerEl.style.background = 'transparent'; markerEl.style.border = '0'; }
  function sync(ll) { latIn.value = ll.lat.toFixed(6); lngIn.value = ll.lng.toFixed(6); }
  if (hasPin) sync(marker.getLatLng());
  marker.on('dragend', function () { sync(marker.getLatLng()); });
  map.on('click', function (e) { marker.setLatLng(e.latlng); sync(e.latlng); });
})();
