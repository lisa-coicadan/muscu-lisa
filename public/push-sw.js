// Ajouté au service worker de l'application (voir vite.config.ts).
self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data.json(); } catch (e) { /* message sans texte */ }
  event.waitUntil(self.registration.showNotification(message.title || 'Du nouveau chez tes amis', { body: message.body || '' }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => (all.length ? all[0].focus() : self.clients.openWindow('/'))));
});
