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

const INSTALL_TIMEOUT_MS = 20000;

/** Réinstalle le service worker par-dessus l'ancien, sans jamais le désinscrire : l'iPhone oublierait alors
 *  l'abonnement aux notifications et l'app redemanderait de les activer après chaque mise à jour forcée.
 *  L'adresse unique oblige une installation complète, même si la version n'a pas changé. */
async function reinstallWorker(): Promise<boolean> {
  const registration = await navigator.serviceWorker.register(`/sw.js?force=${Date.now()}`, { scope: '/' });
  const worker = registration.installing ?? registration.waiting;
  if (!worker) return false;
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), INSTALL_TIMEOUT_MS);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' || worker.state === 'redundant') { clearTimeout(timer); resolve(worker.state === 'activated'); }
    });
  });
}

// Filet de secours quand l'app semble bloquée sur une ancienne version : efface le cache technique, réinstalle
// le service worker puis recharge, SANS toucher au localStorage (les séances restent intactes).
// Sans réseau, n'efface rien et rend false : l'app ne pourrait plus s'ouvrir avant le retour du réseau.
export async function forceUpdate(): Promise<boolean> {
  if (!(await siteAnswers())) return false;
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
    // Réseau coupé en route : la copie est vide et l'ancien service worker ne la referait pas. On le désinscrit
    // alors, pour une installation complète à la prochaine ouverture (quitte à redemander les notifications).
    if ('serviceWorker' in navigator && !(await reinstallWorker().catch(() => false))) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((r) => r.unregister()));
    }
  } finally {
    window.location.reload();
  }
  return true;
}
