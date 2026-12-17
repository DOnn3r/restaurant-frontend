self.addEventListener('push', (e) => {
  e.waitUntil(self.registration.showNotification('Nouvelle commande en cuisine', {
    body: 'Touchez pour voir les bons.', icon: '/icon-192.png', tag: 'cuisine', renotify: true, vibrate: [200, 100, 200],
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('/kitchen'));
});
