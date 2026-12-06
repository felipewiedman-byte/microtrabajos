self.addEventListener('push', function (event) {
  let data = { title: 'NEXORA', body: 'Tienes un recordatorio' };
  try { data = event.data.json(); } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title || 'NEXORA', {
      body: data.body || '',
      icon: '/favicon.ico',
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(clients.openWindow('/dashboard'));
});
