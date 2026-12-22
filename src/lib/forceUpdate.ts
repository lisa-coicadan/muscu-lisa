const CHECK_TIMEOUT_MS = 8000;

/** Le site répond-il vraiment ? Paramètre unique : la réponse ne peut pas venir de la copie gardée sur le téléphone. */
async function siteAnswers(): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), CHECK_TIMEOUT_MS);
  try {
    const res = await fetch(`/?swcheck=${Date.now()}`, { cache: 'no-store', signal: abort.signal });
    return res.ok && (await res.text()).includes('name="app-build-id"');
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// Filet de secours quand l'app semble bloquée sur une ancienne version : efface le service worker et son cache
// technique puis recharge, SANS toucher au localStorage (les séances restent intactes).
// Sans réseau, n'efface rien et rend false : l'app ne pourrait plus s'ouvrir avant le retour du réseau.
export async function forceUpdate(): Promise<boolean> {
  if (!(await siteAnswers())) return false;
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } finally {
    window.location.reload();
  }
  return true;
}
