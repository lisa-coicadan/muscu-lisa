// Bibliothèque d'envoi vers le cloud (étape 4 de docs/PLAN-COMPTES-CLOUD.md) — SANS interface.
//
// Règles absolues (plan §5.1), vérifiées par les tests de ce dossier :
//  1. Envoi à sens unique : téléphone → cloud. Rien ici ne lit le cloud pour modifier l'app
//     (sont relus : un COMPTAGE, pour afficher « 142 séances sur ton téléphone, 142 dans le cloud », et les
//     réglages en ligne juste avant de les remplacer, pour ne pas écraser ce qu'un autre appareil a changé).
//  2. Rien ici n'écrit ni ne supprime dans les données de l'app : le code reçoit une COPIE
//     de AppData en lecture et n'écrit que dans sa propre clé (`fitness-tracker-cloud-sync`).
//  3. Mode démo : jamais d'envoi.
//  4. Cloud injoignable : aucune exception, aucun changement local ; on réessaiera.

import type { SettingsBase } from './settingsMerge';

/** Une ligne de la table `sessions` (sans user_id : le transport l'ajoute). */
export interface SessionRow {
  id: string;
  session_date: string | null;
  type_name: string | null;
  program_name: string | null;
  data: unknown;
  fingerprint: string;
  deleted_at: null; // une ligne envoyée est « vivante » ; la suppression douce passe par markDeleted
  updated_at: string;
}

/** Une ligne de la table `cardio_sessions`. */
export interface CardioRow {
  id: string;
  session_date: string | null;
  type_name: string | null;
  data: unknown;
  fingerprint: string;
  deleted_at: null;
  updated_at: string;
}

/** La ligne unique de `app_settings` : tout AppData sauf séances, cardio et état transitoire. */
export interface SettingsRow {
  data: unknown;
  updated_at: string;
}

export type SyncKind = 'sessions' | 'cardio';

/** Ce dont l'envoi a besoin du cloud. Implémentée par restTransport.ts ; remplaçable dans les tests. */
export interface CloudTransport {
  upsertSessions(rows: SessionRow[]): Promise<void>;
  upsertCardio(rows: CardioRow[]): Promise<void>;
  upsertSettings(row: SettingsRow): Promise<void>;
  /** Réglages actuellement en ligne (null = aucun). */
  readSettings?(): Promise<Record<string, unknown> | null>;
  /** Suppression DOUCE : la ligne reste, marquée supprimée. Jamais d'effacement réel. */
  markDeleted(kind: SyncKind, ids: string[], deletedAt: string): Promise<void>;
  /** Comptage des lignes vivantes côté cloud (lecture seule, pour la vérification). */
  countRemote(): Promise<{ sessions: number; cardio: number }>;
}

/** Mémoire de ce qui est déjà parti. Vit dans SA PROPRE clé, jamais dans AppData. */
export interface SyncState {
  version: 1;
  /** id de séance → empreinte de ce qui a été envoyé. */
  sessions: Record<string, string>;
  cardio: Record<string, string>;
  settings?: string;
  /** Réglages du téléphone au dernier envoi, pour savoir ce qui a changé ici et ce qui a changé ailleurs. */
  settingsBase?: SettingsBase;
  /** Empreinte des réglages envoyés, une fois réunis avec ceux d'un autre appareil (vérifiée à la déconnexion). */
  settingsOnline?: string;
  lastSuccessAt?: string;
}

export interface SyncStateStore {
  load(): SyncState;
  save(state: SyncState): void;
}
