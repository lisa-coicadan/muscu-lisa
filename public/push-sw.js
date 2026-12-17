// Ajouté au service worker de l'application (voir vite.config.ts).
self.addEventListener('push', (event) => {
  let body = 'Du nouveau chez tes amis';
  try { body = event.data.json().body || body; } catch (e) { /* message sans texte */ }
  event.waitUntil(self.registration.showNotification('Muscu', { body, icon: '/pwa-192x192.png' }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => (all.length ? all[0].focus() : self.clients.openWindow('/'))));
});
