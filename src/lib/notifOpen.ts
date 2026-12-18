// Où mène la notification touchée : « session:<auteur>/<séance> », « inbox » ou « requests ».
// Vient du service worker (app déjà ouverte) ou de l'adresse « ?open= » (app fermée).
let pending: string | null = null;
const listeners = new Set<() => void>();

export function openTarget(target: string | null) {
  if (!target) return;
  pending = target;
  listeners.forEach((l) => l());
}
export const peekTarget = () => pending;
export const clearTarget = () => { pending = null; };

/** Appelé tout de suite si une cible attend déjà. */
export function onTarget(listener: () => void) {
  listeners.add(listener);
  if (pending) listener();
  return () => { listeners.delete(listener); };
}

/** Destination déposée par le service worker au toucher ; lue une seule fois. */
export async function readDropped() {
  if (!('caches' in window)) return;
  const cache = await caches.open('notif');
  const hit = await cache.match('/notif-open');
  if (!hit) return;
  await cache.delete('/notif-open');
  openTarget(await hit.text());
}

export function watchNotifications() {
  const check = () => { void readDropped().catch(() => {}); };
  check();
  // Au retour au premier plan, le dépôt peut arriver juste après : on relit un instant plus tard.
  const back = () => { if (document.visibilityState === 'visible') { check(); setTimeout(check, 800); } };
  document.addEventListener('visibilitychange', back);
  window.addEventListener('focus', back);
  const url = new URL(window.location.href);
  openTarget(url.searchParams.get('open'));
  if (url.searchParams.has('open')) {
    url.searchParams.delete('open');
    window.history.replaceState(window.history.state, '', url);
  }
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'open') openTarget(e.data.open); });
}
