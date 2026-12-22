import type { AppData } from '../types';
import type { SyncResult } from './engine';
import { hasContent } from './plan';

// Envoi automatique après chaque modification des données (séance validée, séance corrigée, réglages…).
// Règles : l'enregistrement local passe TOUJOURS d'abord et n'attend jamais le réseau ; un seul envoi à la
// fois ; sans réseau on attend (sans rien tenter) puis on repart tout seul ; l'envoi est idempotent
// (le moteur n'envoie que ce qui a changé, clé = compte + id de séance) donc réessayer ne crée jamais de doublon.

export type AutoSyncState =
  | 'off'        // pas de compte actif, mode démo, ou téléphone vide : rien à faire, rien à afficher
  | 'idle'       // à jour, rien de nouveau à envoyer
  | 'syncing'    // envoi en cours
  | 'saved'      // vient d'être sauvegardé et vérifié
  | 'waiting'    // pas de réseau ou envoi refusé : les données sont gardées sur le téléphone, on réessaie
  | 'signed-out' // ce téléphone sauvegardait dans un compte et n'y est plus connecté : plus rien ne part
  | 'attention'; // garde-fou : des séances manquent sur le téléphone, la copie en ligne n'a pas été modifiée

export interface AutoSyncService {
  getSession(): Promise<{ userId: string } | null>;
  sync(data: AppData, opts?: { isDemo?: boolean }): Promise<SyncResult>;
}

export interface AutoSyncDeps {
  /** null = comptes indisponibles ou aucune session mémorisée (on ne charge alors rien). */
  getService: () => Promise<AutoSyncService | null>;
  isOnline?: () => boolean;
  /** Ce téléphone sauvegardait-il déjà dans un compte ? */
  wasConnected?: () => boolean;
  /** Une connexion est-elle encore gardée sur le téléphone (même si on ne peut pas la renouveler pour l'instant) ? */
  hasStoredSession?: () => boolean;
  onState?: (s: AutoSyncState) => void;
  debounceMs?: number;
  /** Délais successifs entre deux réessais après un échec ; le dernier se répète. */
  retryDelaysMs?: number[];
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
}

export const AUTO_SYNC_DEBOUNCE_MS = 4000;
export const AUTO_SYNC_RETRY_MS = [30_000, 60_000, 300_000];

export function createAutoSync(deps: AutoSyncDeps) {
  const debounceMs = deps.debounceMs ?? AUTO_SYNC_DEBOUNCE_MS;
  const retries = deps.retryDelaysMs?.length ? deps.retryDelaysMs : AUTO_SYNC_RETRY_MS;
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  const isOnline = deps.isOnline ?? (() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));

  let latest: AppData | null = null;
  let demo = false;
  let timer: unknown = null;
  let running = false;
  let dirty = false;
  let failures = 0;
  let stopped = false;
  let state: AutoSyncState = 'off';

  const set = (s: AutoSyncState) => { if (s !== state) { state = s; try { deps.onState?.(s); } catch { /* l'affichage ne gêne jamais l'envoi */ } } };
  const clear = () => { if (timer !== null) { clearTimer(timer); timer = null; } };
  const schedule = (ms: number) => { clear(); if (!stopped) timer = setTimer(() => { timer = null; void run(); }, ms); };

  async function run(): Promise<void> {
    if (stopped) return;
    if (running) { dirty = true; return; }
    const data = latest;
    if (!data || demo) { set('off'); return; }
    // Téléphone vide : jamais d'envoi automatique (un téléphone neuf ne doit rien pouvoir changer en ligne).
    if (!hasContent(data)) { set('off'); return; }
    running = true; dirty = false;
    try {
      const service = await deps.getService();
      const lost = (): AutoSyncState => (deps.wasConnected?.() ? 'signed-out' : 'off');
      if (!service) { set(lost()); return; }
      // Hors ligne d'abord : un jeton périmé ne peut pas être renouvelé sans réseau, ce n'est pas une déconnexion.
      if (!isOnline()) { set('waiting'); return; } // on attend l'événement « en ligne » (retryNow)
      const session = await service.getSession();
      if (!session) {
        if (deps.hasStoredSession?.()) { set('waiting'); schedule(retries[Math.min(failures, retries.length - 1)]); failures += 1; return; }
        set(lost());
        return;
      }
      const before = state;
      set('syncing');
      const r = await service.sync(data, { isDemo: false });
      // Le compte peut avoir plus de séances que ce téléphone (ajoutées sur un autre appareil) : tout est bien parti.
      const v = r.verification;
      if (r.status === 'ok' && v && v.remote.sessions >= v.local.sessions && v.remote.cardio >= v.local.cardio) {
        failures = 0;
        const sentSomething = r.sent.sessions + r.sent.cardio + r.deleted.sessions + r.deleted.cardio > 0 || r.sent.settings;
        set(sentSomething || before === 'waiting' || before === 'attention' ? 'saved' : 'idle');
      } else if (r.status === 'blocked-guard') {
        failures = 0;
        set('attention'); // pas de boucle de réessais : on retente à la prochaine modification
      } else if (r.status === 'skipped-demo') {
        set('off');
      } else {
        set('waiting');
        schedule(retries[Math.min(failures, retries.length - 1)]);
        failures += 1;
      }
    } catch {
      set('waiting');
      schedule(retries[Math.min(failures, retries.length - 1)]);
      failures += 1;
    } finally {
      running = false;
      // Des changements sont arrivés pendant l'envoi : un nouveau passage les enverra.
      if (dirty && !stopped) schedule(debounceMs);
    }
  }

  return {
    /** À appeler à chaque changement des données (et au démarrage, pour rattraper un envoi resté en attente). */
    notify(data: AppData, opts: { isDemo?: boolean } = {}) {
      latest = data; demo = !!opts.isDemo;
      if (demo) { clear(); set('off'); return; }
      if (running) { dirty = true; return; }
      failures = 0;
      schedule(debounceMs);
    },
    /** Réseau revenu, appli de nouveau au premier plan : on retente sans attendre. */
    retryNow() {
      if (stopped || !latest || demo) return;
      if (state === 'waiting' || state === 'signed-out') { failures = 0; schedule(0); }
    },
    stop() { stopped = true; clear(); },
    getState: () => state,
  };
}
