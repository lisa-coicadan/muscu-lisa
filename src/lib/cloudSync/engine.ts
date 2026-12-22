import type { AppData } from '../types';
import { fingerprint } from './fingerprint';
import { computePlan, settingsData, type GuardInfo } from './plan';
import { mergeSettings, settingsBaseOf } from './settingsMerge';
import type { CloudTransport, SyncState, SyncStateStore } from './types';

export const DEFAULT_CHUNK_SIZE = 100; // plan §5.4 : paquets de 100 séances

export interface SyncDeps {
  transport: CloudTransport;
  store: SyncStateStore;
  now?: () => Date;
  /** Mode démo : jamais d'envoi (plan §5.1.4). */
  isDemo?: boolean;
  chunkSize?: number;
  /** Seulement après une confirmation explicite : effacer en ligne ce qui n'est plus sur le téléphone. */
  confirmDeletions?: boolean;
  /** Appelé après chaque paquet réussi (barre de progression). `total` = lignes séances + cardio à envoyer. */
  onProgress?: (p: { sent: number; total: number }) => void;
}

export type SyncStatus =
  | 'ok'            // tout est parti
  | 'blocked-guard' // les envois sont faits, mais des suppressions ont été bloquées par le garde-fou : à confirmer
  | 'skipped-demo'  // mode démo : rien envoyé
  | 'error';        // cloud injoignable ou refus : rien n'a changé côté téléphone, on réessaiera

export interface Verification {
  local: { sessions: number; cardio: number };
  remote: { sessions: number; cardio: number };
  /** « 142 séances sur ton téléphone, 142 dans le cloud ✓ » seulement si c'est vrai. */
  match: boolean;
}

export interface SyncResult {
  status: SyncStatus;
  sent: { sessions: number; cardio: number; settings: boolean };
  deleted: { sessions: number; cardio: number };
  guards: GuardInfo[];
  duplicates: { sessions: string[]; cardio: string[] };
  invalid: { sessions: number; cardio: number };
  verification?: Verification;
  settingsOnline?: string;
  error?: string;
}

const emptyResult = (status: SyncStatus): SyncResult => ({
  status,
  sent: { sessions: 0, cardio: 0, settings: false },
  deleted: { sessions: 0, cardio: 0 },
  guards: [],
  duplicates: { sessions: [], cardio: [] },
  invalid: { sessions: 0, cardio: 0 },
});

const chunks = <T,>(list: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

const cloneState = (s: SyncState): SyncState => ({ ...s, sessions: { ...s.sessions }, cardio: { ...s.cardio } });

/**
 * Envoie ce qui a changé. Idempotent (on peut le relancer 10 fois), reprenable (l'état est
 * enregistré après chaque paquet réussi) et sans exception : une panne rend `status: 'error'`.
 * Ne modifie jamais `data`.
 */
export async function runSync(data: AppData, deps: SyncDeps): Promise<SyncResult> {
  if (deps.isDemo) return emptyResult('skipped-demo');

  const { transport, store } = deps;
  const size = Math.max(1, deps.chunkSize ?? DEFAULT_CHUNK_SIZE);
  const now = deps.now ?? (() => new Date());
  const result = emptyResult('ok');

  try {
    const state = cloneState(store.load());
    const nowIso = now().toISOString();
    const plan = computePlan(data, state, nowIso, { confirmDeletions: deps.confirmDeletions });
    // Première fois depuis la mise à jour de l'app : les réglages sont ceux du dernier envoi, on les prend comme repère.
    if (!plan.settingsUpsert && !state.settingsBase) state.settingsBase = settingsBaseOf(settingsData(data));
    result.guards = plan.guards;
    result.duplicates = plan.duplicates;
    result.invalid = plan.invalid;

    const total = plan.sessionUpserts.length + plan.cardioUpserts.length;
    const progress = () => { try { deps.onProgress?.({ sent: result.sent.sessions + result.sent.cardio, total }); } catch { /* l'affichage ne doit jamais gêner l'envoi */ } };
    progress();
    for (const part of chunks(plan.sessionUpserts, size)) {
      await transport.upsertSessions(part);
      for (const row of part) state.sessions[row.id] = row.fingerprint;
      store.save(state);
      result.sent.sessions += part.length;
      progress();
    }
    for (const part of chunks(plan.cardioUpserts, size)) {
      await transport.upsertCardio(part);
      for (const row of part) state.cardio[row.id] = row.fingerprint;
      store.save(state);
      result.sent.cardio += part.length;
      progress();
    }
    if (plan.settingsUpsert) {
      const mine = plan.settingsUpsert.data as Record<string, unknown>;
      const online = (await transport.readSettings?.()) ?? null;
      // Le compte a changé depuis mon dernier envoi (autre appareil) : on n'écrase que ce que j'ai changé ici.
      const merged = online && fingerprint(online) !== state.settings ? mergeSettings(mine, online, state.settingsBase) : mine;
      await transport.upsertSettings({ ...plan.settingsUpsert, data: merged });
      // On retient ce que le TÉLÉPHONE contient : ce qui vient d'ailleurs lui arrivera à la prochaine ouverture.
      state.settings = fingerprint(mine);
      state.settingsBase = settingsBaseOf(mine);
      state.settingsOnline = fingerprint(JSON.parse(JSON.stringify(merged)));
      store.save(state);
      result.sent.settings = true;
    }

    // Suppressions douces (déjà filtrées par le garde-fou dans computePlan).
    for (const part of chunks(plan.deleteSessionIds, size)) {
      await transport.markDeleted('sessions', part, nowIso);
      for (const id of part) delete state.sessions[id];
      store.save(state);
      result.deleted.sessions += part.length;
    }
    for (const part of chunks(plan.deleteCardioIds, size)) {
      await transport.markDeleted('cardio', part, nowIso);
      for (const id of part) delete state.cardio[id];
      store.save(state);
      result.deleted.cardio += part.length;
    }

    result.settingsOnline = state.settingsOnline;
    state.lastSuccessAt = nowIso;
    store.save(state);
    result.status = plan.guards.length > 0 ? 'blocked-guard' : 'ok';

    // Vérification (lecture d'un simple comptage, jamais de données). Un échec ici n'annule pas l'envoi.
    try {
      const remote = await transport.countRemote();
      result.verification = {
        local: plan.localCounts,
        remote,
        match: remote.sessions === plan.localCounts.sessions && remote.cardio === plan.localCounts.cardio,
      };
    } catch { /* pas de vérification : l'écran ne dira pas « sauvegardé ✓ » */ }

    return result;
  } catch (e) {
    result.status = 'error';
    result.error = (e instanceof Error ? e.message : String(e)).slice(0, 200);
    return result;
  }
}

/** Un seul envoi à la fois : un déclencheur pendant un envoi en cours reprend le même résultat. */
export function createSyncRunner(deps: SyncDeps) {
  let inflight: Promise<SyncResult> | null = null;
  return {
    run(data: AppData): Promise<SyncResult> {
      if (inflight) return inflight;
      inflight = runSync(data, deps).finally(() => { inflight = null; });
      return inflight;
    },
    isRunning: () => inflight !== null,
  };
}
