/* Service worker : reçoit les notifications push et les affiche, même application fermée.
   Aucune mise en cache : l'application reste toujours à jour. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Le serveur envoie un push sans contenu : le message est écrit ici.
self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification("Ô'Délice", {
      body: 'Nouvelle commande ou modification en cuisine',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'kitchen',
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: '/kitchen' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          if ('navigate' in client) client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
