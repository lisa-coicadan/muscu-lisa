import type { AppData, CardioSession, SessionLog } from '../types';
import type { CardioRow, SessionRow, SettingsRow, SyncState } from './types';
import { fingerprint } from './fingerprint';

// Plan §5.3 : tout l'historique + la configuration. PAS envoyé : le brouillon de séance en cours
// et le « plus tard » du rappel de pesée (préférence d'affichage). Les pesées partent (dans les
// réglages) : elles sont nécessaires pour recalculer le tonnage.
export const SETTINGS_EXCLUDED_KEYS = ['sessions', 'cardioSessions', 'draftSession', 'bodyweightReminderSnoozedUntil'] as const;

// Garde-fou « tout est vide » (plan §5.2) : au-delà de ces seuils, AUCUNE suppression n'est propagée.
export const GUARD_MIN_MISSING = 5;
export const GUARD_MIN_RATIO = 0.3;

export interface GuardInfo {
  kind: 'sessions' | 'cardio';
  missing: number;
  previouslySynced: number;
}

export interface SyncPlan {
  sessionUpserts: SessionRow[];
  cardioUpserts: CardioRow[];
  settingsUpsert: SettingsRow | null;
  deleteSessionIds: string[];
  deleteCardioIds: string[];
  /** Un garde-fou a bloqué les suppressions de ce type : on garde la copie et on prévient. */
  guards: GuardInfo[];
  /** ids présents plusieurs fois dans les données : seule la première occurrence part. */
  duplicates: { sessions: string[]; cardio: string[] };
  /** Entrées sans id exploitable : ignorées (jamais envoyées). */
  invalid: { sessions: number; cardio: number };
  /** Nombre d'entrées distinctes valides sur le téléphone. */
  localCounts: { sessions: number; cardio: number };
}

interface Unique<T> { items: T[]; duplicates: string[]; invalid: number }

function uniqueById<T extends { id?: unknown }>(list: T[] | undefined): Unique<T> {
  const seen = new Set<string>();
  const dup = new Set<string>();
  const items: T[] = [];
  let invalid = 0;
  for (const it of list ?? []) {
    if (!it || typeof it.id !== 'string' || it.id.length === 0 || it.id.length > 100) { invalid++; continue; }
    if (seen.has(it.id)) { dup.add(it.id); continue; }
    seen.add(it.id);
    items.push(it);
  }
  return { items, duplicates: [...dup], invalid };
}

export function sessionToRow(s: SessionLog, nowIso: string): SessionRow {
  return {
    id: s.id,
    session_date: s.date ?? null,
    type_name: s.workoutTypeName ?? null,
    program_name: s.programName ?? null,
    data: s,
    fingerprint: fingerprint(s),
    deleted_at: null,
    updated_at: nowIso,
  };
}

export function cardioToRow(c: CardioSession, nowIso: string): CardioRow {
  return {
    id: c.id,
    session_date: c.date ?? null,
    type_name: c.activityType === 'Autre' && c.customActivityLabel ? c.customActivityLabel : c.activityType ?? null,
    data: c,
    fingerprint: fingerprint(c),
    deleted_at: null,
    updated_at: nowIso,
  };
}

export function settingsData(data: AppData): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(data as unknown as Record<string, unknown>) };
  for (const k of SETTINGS_EXCLUDED_KEYS) delete out[k];
  return out;
}

/**
 * Plus de 5 manquantes ET plus de 30 % → suppressions bloquées. Cas particulier : si TOUT a disparu du
 * téléphone (`remaining` = 0) alors qu'il y avait quelque chose, c'est bloqué quel que soit le nombre
 * (plan : « un téléphone vide ne peut jamais vider le cloud »).
 */
export function guardTripped(missing: number, previouslySynced: number, remaining = Number.POSITIVE_INFINITY): boolean {
  if (previouslySynced > 0 && missing > 0 && remaining === 0) return true;
  return missing > GUARD_MIN_MISSING && previouslySynced > 0 && missing / previouslySynced > GUARD_MIN_RATIO;
}

/** Calcule ce qu'il faut envoyer. Fonction pure : ne lit ni n'écrit rien, ne modifie ni `data` ni `state`. */
export function computePlan(data: AppData, state: SyncState, nowIso: string, opts: { confirmDeletions?: boolean } = {}): SyncPlan {
  const sessions = uniqueById<SessionLog>(data.sessions);
  const cardio = uniqueById<CardioSession>(data.cardioSessions);

  const sessionUpserts: SessionRow[] = [];
  for (const s of sessions.items) {
    const row = sessionToRow(s, nowIso);
    if (state.sessions[s.id] !== row.fingerprint) sessionUpserts.push(row);
  }
  const cardioUpserts: CardioRow[] = [];
  for (const c of cardio.items) {
    const row = cardioToRow(c, nowIso);
    if (state.cardio[c.id] !== row.fingerprint) cardioUpserts.push(row);
  }

  const settings = settingsData(data);
  const settingsFp = fingerprint(settings);
  const settingsUpsert: SettingsRow | null = state.settings === settingsFp ? null : { data: settings, updated_at: nowIso };

  const guards: GuardInfo[] = [];
  const pickDeletions = (kind: 'sessions' | 'cardio', present: Set<string>, synced: Record<string, string>): string[] => {
    const gone = Object.keys(synced).filter((id) => !present.has(id));
    const previously = Object.keys(synced).length;
    // La personne a confirmé ses suppressions : le garde-fou se lève, sauf si le téléphone n'a plus rien du tout.
    const confirmed = !!opts.confirmDeletions && sessions.items.length + cardio.items.length > 0;
    if (!confirmed && guardTripped(gone.length, previously, present.size)) {
      guards.push({ kind, missing: gone.length, previouslySynced: previously });
      return [];
    }
    return gone;
  };
  const deleteSessionIds = pickDeletions('sessions', new Set(sessions.items.map((s) => s.id)), state.sessions);
  const deleteCardioIds = pickDeletions('cardio', new Set(cardio.items.map((c) => c.id)), state.cardio);

  return {
    sessionUpserts,
    cardioUpserts,
    settingsUpsert,
    deleteSessionIds,
    deleteCardioIds,
    guards,
    duplicates: { sessions: sessions.duplicates, cardio: cardio.duplicates },
    invalid: { sessions: sessions.invalid, cardio: cardio.invalid },
    localCounts: { sessions: sessions.items.length, cardio: cardio.items.length },
  };
}

/**
 * Écran d'inscription (plan §5.2) : un compte créé sur un téléphone vide ne doit pas partir tel quel.
 * `startFromScratch` = la porte de sortie « Je commence de zéro ».
 */
/** Y a-t-il quelque chose à sauvegarder ? Une séance, ou au moins un programme (la configuration part avec les réglages). */
export function hasContent(data: AppData): boolean {
  return (data.sessions?.length ?? 0) + (data.cardioSessions?.length ?? 0) > 0 || (data.workoutTypes?.length ?? 0) > 0;
}

export function canStartAccount(data: AppData, startFromScratch = false): { allowed: boolean; reason?: 'no-history' } {
  if (hasContent(data) || startFromScratch) return { allowed: true };
  return { allowed: false, reason: 'no-history' };
}
