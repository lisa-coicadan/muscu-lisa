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

export function watchNotifications() {
  const url = new URL(window.location.href);
  openTarget(url.searchParams.get('open'));
  if (url.searchParams.has('open')) {
    url.searchParams.delete('open');
    window.history.replaceState(window.history.state, '', url);
  }
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'open') openTarget(e.data.open); });
}
