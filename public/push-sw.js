// Ajouté au service worker de l'application (voir vite.config.ts).
self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data.json(); } catch (e) { /* message sans texte */ }
  event.waitUntil(self.registration.showNotification(message.title || 'Du nouveau chez tes amis', { body: message.body || '', data: { open: message.open } }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const open = event.notification.data && event.notification.data.open;
  // L'iPhone peut perdre le message ou ignorer l'adresse : la destination est aussi déposée ici,
  // et l'application la relit à l'ouverture et au retour au premier plan.
  const drop = open ? caches.open('notif').then((c) => c.put('/notif-open', new Response(open))).catch(() => {}) : Promise.resolve();
  event.waitUntil(drop.then(() => self.clients.matchAll({ type: 'window' })).then((all) => {
    if (!all.length) return self.clients.openWindow(open ? '/?open=' + encodeURIComponent(open) : '/');
    if (open) all[0].postMessage({ type: 'open', open });
    return all[0].focus();
  }));
});
