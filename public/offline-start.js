// Ajouté au service worker (voir vite.config.ts) : permet d'ouvrir l'application sans réseau.
// Le réseau passe TOUJOURS d'abord, pour ne jamais rester bloqué sur une ancienne version. La page gardée
// (app-shell.html, copie de index.html de la même construction) ne sert que s'il échoue ou se tait trop longtemps.
const SHELL = '/app-shell.html';
const NETWORK_WAIT_MS = 3000;
// Une page de la version précédente peut être en train de s'ouvrir pendant qu'une nouvelle version s'installe.
// 1. L'installation attend que cette page ait fini (plus que NETWORK_WAIT_MS) avant de prendre la main.
// 2. Les fichiers de la version précédente sont gardés une version de plus : sans eux, sa page resterait vide.
const TAKEOVER_WAIT_MS = 5000;
const PREVIOUS = 'fichiers-version-precedente';

const savedShell = () => caches.match(SHELL, { ignoreSearch: true });
const isAsset = (url) => url.origin === self.location.origin && url.pathname.startsWith('/assets/');

async function keepPreviousFiles() {
  const old = [];
  for (const name of await caches.keys()) {
    if (!name.includes('precache')) continue;
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      if (isAsset(new URL(request.url))) old.push([request, await cache.match(request)]);
    }
  }
  await caches.delete(PREVIOUS);
  const previous = await caches.open(PREVIOUS);
  await Promise.all(old.map(([request, response]) => response && previous.put(request, response)));
}

self.addEventListener('install', (event) => {
  if (!self.registration.active) return; // première installation : rien à protéger
  event.waitUntil(Promise.all([
    keepPreviousFiles().catch(() => {}), // téléphone plein : la mise à jour doit passer quand même
    new Promise((resolve) => setTimeout(resolve, TAKEOVER_WAIT_MS)),
  ]));
});

// La page entière doit arriver dans le délai, pas seulement le début de la réponse.
async function fromNetwork(request) {
  const response = await fetch(request);
  if (response.status) await response.clone().text(); // status 0 : redirection, rendue telle quelle au navigateur
  return response;
}
// 401, 403 et 429 restent affichés : une vérification demandée par l'hébergeur doit pouvoir être passée,
// sinon le téléphone garderait l'ancienne version sans jamais atteindre la nouvelle.
const isBroken = (response) => response.status === 404 || response.status >= 500;

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'GET' && isAsset(url)) {
    event.respondWith(caches.match(event.request).catch(() => undefined).then((saved) => saved || fetch(event.request)));
    return;
  }
  if (event.request.mode !== 'navigate' || url.pathname !== '/') return;
  const network = fromNetwork(event.request);
  // Tant que le réseau n'a pas fini de répondre, cette version reste en place : si la suivante prend la main pendant
  // ce temps, le navigateur peut ne jamais répondre à la page qui s'ouvre, et elle reste blanche (28/12/2026).
  // Un échec est traité plus bas, ou arrive après l'ouverture de la page gardée.
  event.waitUntil(network.catch(() => {}));
  event.respondWith((async () => {
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(resolve, NETWORK_WAIT_MS); });
    try {
      const response = await Promise.race([network, late]);
      if (response && !isBroken(response)) return response;
    } catch (e) { /* pas de réseau */ } finally { clearTimeout(timer); }
    return (await savedShell().catch(() => undefined)) || network;
  })());
});
