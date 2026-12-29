import type { AppData } from '@/lib/types';

/**
 * Publie mes séances aux amis dès qu'elles sont validées, sans ouvrir l'onglet Amis.
 * Réseau coupé : on réessaie, et la demande est retenue sur le téléphone pour la prochaine ouverture.
 */
export interface AutoPublishDeps {
  /** null = pas de compte sur ce téléphone : rien à publier. */
  getService: () => { signedIn: () => Promise<boolean>; publish: (data: AppData, removed: string[]) => Promise<void> } | null;
  /** null = rien en attente ; sinon les séances supprimées qui restent à retirer (liste souvent vide). */
  readPending: () => string[] | null;
  writePending: (removed: string[] | null) => void;
  /** Le profil en ligne date d'une version qui n'envoyait pas tout (programme, muscles, charges) : à renvoyer une fois. */
  outdated?: () => boolean;
  markSent?: () => void;
}
/** Une correction peut arriver en plusieurs fois (légende tapée) : on attend la fin. Une nouvelle séance part tout de suite. */
export const EDIT_DELAY_MS = 1500;
/** À l'ouverture : on laisse d'abord le compte mettre le téléphone à jour. */
export const OUTDATED_DELAY_MS = 5000;
export const PUBLISH_RETRY_MS = [3_000, 10_000, 30_000, 60_000];

const ids = (d: AppData) => new Set([...d.sessions, ...(d.cardioSessions ?? [])].map((s) => s.id));

export function createAutoPublish(deps: AutoPublishDeps) {
  let latest: AppData | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false, again = false, waiting = false, stopped = false, failures = 0;
  const removed = new Set<string>();

  const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
  const schedule = (ms: number) => { clear(); if (!stopped) timer = setTimeout(() => { timer = null; void run(); }, ms); };

  async function run() {
    if (stopped || !latest) return;
    if (running) { again = true; return; }
    running = true; again = false;
    const gone = [...removed];
    const sent = latest;
    try {
      const service = deps.getService();
      if (service) {
        // Compte gardé mais pas joignable (jeton à renouveler sans réseau) : on réessaiera.
        if (!(await service.signedIn())) throw new Error('not signed in');
        await service.publish(sent, gone);
        deps.markSent?.();
      }
      gone.forEach((id) => removed.delete(id));
      failures = 0; waiting = false;
      // Un changement arrivé pendant l'envoi reste en attente : il n'est pas encore parti.
      if (latest === sent && !removed.size) deps.writePending(null);
    } catch {
      waiting = true;
      if (!again && !timer) schedule(PUBLISH_RETRY_MS[Math.min(failures, PUBLISH_RETRY_MS.length - 1)]);
      failures += 1;
    } finally {
      running = false;
      if (again) schedule(0);
    }
  }

  return {
    /** À appeler à chaque changement des données. Le premier appel sert de point de départ. */
    notify(data: AppData, isDemo = false) {
      if (isDemo) { latest = null; clear(); return; }
      const before = latest;
      latest = data;
      if (!before) {
        const left = deps.readPending();
        if (left) { left.forEach((id) => removed.add(id)); schedule(0); }
        else if (data.sessions.length && deps.outdated?.()) schedule(OUTDATED_DELAY_MS);
        return;
      }
      // Le programme, le poids et le genre changent aussi ce que voient mes amis.
      const SHOWN = ['sessions', 'cardioSessions', 'workoutTypes', 'programs', 'activeProgramId', 'bodyWeightLogs', 'gender', 'plannedSessions', 'hidePlanned'] as const;
      if (SHOWN.every((k) => before[k] === data[k])) return;
      const was = ids(before), now = ids(data);
      // Seules les séances supprimées une à une (voir `remove`) sont retirées chez mes amis. Des séances qui
      // disparaissent autrement (app réinitialisée, sauvegarde importée) n'effacent rien, ni leurs commentaires.
      now.forEach((id) => removed.delete(id));
      deps.writePending([...removed]);
      failures = 0;
      schedule([...now].some((id) => !was.has(id)) ? 0 : EDIT_DELAY_MS);
    },
    /** Séance que je viens de supprimer moi-même. À appeler avant le changement des données. */
    remove(id: string) { if (latest) removed.add(id); },
    /** Réseau revenu ou app de nouveau au premier plan. */
    retryNow() { if (waiting && !running) { failures = 0; schedule(0); } },
    stop() { stopped = true; clear(); },
  };
}
