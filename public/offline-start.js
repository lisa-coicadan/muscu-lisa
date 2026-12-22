// Ajouté au service worker (voir vite.config.ts) : permet d'ouvrir l'application sans réseau.
// Le réseau passe TOUJOURS d'abord, pour ne jamais rester bloqué sur une ancienne version. La page gardée
// (app-shell.html, copie de index.html de la même construction) ne sert que s'il échoue ou se tait trop longtemps.
const SHELL = '/app-shell.html';
const NETWORK_WAIT_MS = 3000;
const savedShell = () => caches.match(SHELL, { ignoreSearch: true });

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate' || new URL(event.request.url).pathname !== '/') return;
  const network = fetch(event.request);
  network.catch(() => {}); // échec traité plus bas, ou arrivé après l'ouverture de la page gardée
  event.respondWith((async () => {
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(resolve, NETWORK_WAIT_MS); });
    try {
      const response = await Promise.race([network, late]);
      // Une redirection (status 0) est rendue telle quelle au navigateur ; une panne du serveur, non.
      if (response && response.status < 500) return response;
    } catch (e) { /* pas de réseau */ } finally { clearTimeout(timer); }
    return (await savedShell().catch(() => undefined)) || network;
  })());
});
