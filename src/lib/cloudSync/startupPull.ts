import type { AppData } from '../types';
import { adoptDevicePrefs } from '../devicePrefs';
import { keepChoices, NEVER_REMOVED } from '../keepChoices';
import type { SyncResult } from './engine';
import { fingerprint } from './fingerprint';
import { computePlan, guardTripped, hasContent, settingsData, SETTINGS_EXCLUDED_KEYS } from './plan';
import { settingsBaseOf } from './settingsMerge';
import { countOf } from './cloudData';
import { emptySyncState } from './syncState';
import type { SyncState, SyncStateStore } from './types';

// Étape A du plan §13 : à l'ouverture, le compte remplit le téléphone. C'est le SEUL endroit où le compte
// peut remplacer des données du téléphone sans qu'on le demande : au moindre doute, on ne touche à rien.

export type PullSkip =
  | 'no-session'  // pas de compte connecté
  | 'unsent'      // des changements du téléphone ne sont pas encore partis (ou le garde-fou s'est déclenché)
  | 'read-failed' // compte injoignable ou illisible
  | 'cloud-empty' // rien dans le compte
  | 'would-lose'  // le compte a beaucoup moins que le téléphone : suspect
  | 'identical';  // rien de nouveau

export type PullOutcome =
  | { kind: 'skipped'; reason: PullSkip }
  /** `commit` met de côté une copie du téléphone puis note ce qui vient du compte ; s'il rend false, ne rien appliquer. */
  | { kind: 'update'; data: AppData; commit: () => boolean };

export interface PullDeps {
  local: AppData;
  store: SyncStateStore;
  sync: (data: AppData) => Promise<SyncResult>;
  readLive: () => Promise<AppData | null>;
  /** Garde une copie des données du téléphone avant remplacement ; false = impossible. */
  keepCopy: (local: AppData) => boolean;
  now?: () => Date;
}

const skip = (reason: PullSkip): PullOutcome => ({ kind: 'skipped', reason });

/** Les éléments du compte, dans l'ordre où le téléphone les avait déjà ; les nouveaux à la suite. */
function inLocalOrder<T extends { id: string }>(cloud: T[], local: T[]): T[] {
  const byId = new Map(cloud.map((x) => [x.id, x]));
  const known = local.filter((x) => byId.has(x.id)).map((x) => byId.get(x.id)!);
  const seen = new Set(known.map((x) => x.id));
  return [...known, ...cloud.filter((x) => !seen.has(x.id))];
}

/** Les données du compte, en gardant ce qui reste propre au téléphone (séance en cours, rappel de pesée). */
export function mergeFromCloud(local: AppData, cloud: AppData): AppData {
  const out = {
    ...(cloud as unknown as Record<string, unknown>),
    sessions: inLocalOrder(cloud.sessions ?? [], local.sessions ?? []),
    cardioSessions: inLocalOrder(cloud.cardioSessions ?? [], local.cardioSessions ?? []),
  } as Record<string, unknown>;
  for (const k of SETTINGS_EXCLUDED_KEYS) {
    if (k === 'sessions' || k === 'cardioSessions') continue;
    const v = (local as unknown as Record<string, unknown>)[k];
    if (v === undefined) delete out[k]; else out[k] = v;
  }
  return out as unknown as AppData;
}

const contentFingerprint = (d: AppData) =>
  fingerprint({ settings: settingsData(d), sessions: d.sessions ?? [], cardio: d.cardioSessions ?? [] });

/** L'état d'envoi qui correspond exactement à ces données : rien à renvoyer après les avoir reçues. */
function syncedState(data: AppData, previous: SyncState, nowIso: string): SyncState {
  const plan = computePlan(data, emptySyncState(), nowIso);
  return {
    ...previous,
    sessions: Object.fromEntries(plan.sessionUpserts.map((r) => [r.id, r.fingerprint])),
    cardio: Object.fromEntries(plan.cardioUpserts.map((r) => [r.id, r.fingerprint])),
    settings: fingerprint(settingsData(data)),
    settingsBase: settingsBaseOf(settingsData(data)),
    lastSuccessAt: nowIso,
  };
}

export async function pullFromAccount(deps: PullDeps): Promise<PullOutcome> {
  const { local, store } = deps;
  const now = deps.now ?? (() => new Date());

  // 1. Ce qui attend sur le téléphone part d'abord ; si ça ne part pas, le compte ne remplace rien.
  if (hasContent(local)) {
    const state = store.load();
    const plan = computePlan(local, state, now().toISOString());
    // Mise à jour de l'app : le repère des réglages est noté dès l'ouverture, même sans réseau, avant tout changement.
    if (!plan.settingsUpsert && !state.settingsBase) store.save({ ...state, settingsBase: settingsBaseOf(settingsData(local)) });
    if (plan.guards.length > 0) return skip('unsent');
    const pending = plan.sessionUpserts.length + plan.cardioUpserts.length + plan.deleteSessionIds.length + plan.deleteCardioIds.length > 0 || !!plan.settingsUpsert;
    if (pending) {
      const r = await deps.sync(local);
      if (r.status !== 'ok' || !r.verification) return skip('unsent');
    }
  }

  // Identifiants en double ou absents sur le téléphone : le compte n'en garde qu'un, remplacer perdrait les autres.
  const check = computePlan(local, emptySyncState(), now().toISOString());
  if (check.duplicates.sessions.length + check.duplicates.cardio.length + check.invalid.sessions + check.invalid.cardio > 0) return skip('would-lose');

  // 2. Lecture du compte.
  let cloud: AppData | null;
  try { cloud = await deps.readLive(); } catch { return skip('read-failed'); }
  // Une ligne sans identifiant n'est pas une séance de l'appli : ignorée.
  const valid = <T extends { id?: unknown }>(list: T[] | undefined) => (list ?? []).filter((x) => !!x && typeof x.id === 'string' && x.id.length > 0);
  if (cloud) cloud = { ...cloud, sessions: valid(cloud.sessions), cardioSessions: valid(cloud.cardioSessions) };
  if (!cloud || !hasContent(cloud)) return skip('cloud-empty');

  // 3. Garde-fous : jamais vider les programmes, jamais faire disparaître une grosse part des séances.
  if ((local.workoutTypes?.length ?? 0) > 0 && (cloud.workoutTypes?.length ?? 0) === 0) return skip('would-lose');
  const cloudIds = new Set([...(cloud.sessions ?? []).map((s) => `s:${s.id}`), ...(cloud.cardioSessions ?? []).map((c) => `c:${c.id}`)]);
  const localIds = [...(local.sessions ?? []).map((s) => `s:${s.id}`), ...(local.cardioSessions ?? []).map((c) => `c:${c.id}`)];
  const missing = localIds.filter((id) => !cloudIds.has(id)).length;
  if (guardTripped(missing, localIds.length, countOf(cloud))) return skip('would-lose');

  // Les réglages que le compte n'a plus (exercices classés, icône, épingles…) restent sur le téléphone ; l'état noté est alors celui du
  // compte, pour que le prochain envoi les y remette.
  const fromCloud = mergeFromCloud(local, cloud);
  const merged = adoptDevicePrefs(keepChoices(fromCloud, local, NEVER_REMOVED));
  const kept = merged !== fromCloud;
  const cloudSettings = settingsData(fromCloud);
  if (contentFingerprint(merged) === contentFingerprint(local)) {
    if (kept) store.save({ ...store.load(), settings: fingerprint(cloudSettings), settingsBase: settingsBaseOf(cloudSettings) });
    return skip('identical');
  }

  return {
    kind: 'update',
    data: merged,
    commit: () => {
      if (hasContent(local) && !deps.keepCopy(local)) return false;
      const state = syncedState(merged, store.load(), now().toISOString());
      store.save(kept ? { ...state, settings: fingerprint(cloudSettings), settingsBase: settingsBaseOf(cloudSettings) } : state);
      return true;
    },
  };
}
