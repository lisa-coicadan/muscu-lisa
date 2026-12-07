import type { AppData } from '../types';
import { computePlan } from './plan';
import { createLocalStorageStateStore, syncStateKeyFor } from './syncState';
import type { SyncState } from './types';

// « Mon compte » : n'affiche « Tout est sauvegardé » que si rien, sur ce téléphone, n'attend d'être envoyé.
// Lecture seule et sans réseau : on compare les données à ce que le dernier envoi réussi a noté.
export interface BackupStatus { upToDate: boolean; pendingSessions: number }

export function backupStatusFrom(data: AppData, state: SyncState): BackupStatus {
  const p = computePlan(data, state, '');
  const pendingSessions = p.sessionUpserts.length + p.cardioUpserts.length + p.deleteSessionIds.length + p.deleteCardioIds.length;
  return { pendingSessions, upToDate: pendingSessions === 0 && !p.settingsUpsert && p.guards.length === 0 };
}

export const backupStatus = (data: AppData, userId: string): BackupStatus =>
  backupStatusFrom(data, createLocalStorageStateStore(undefined, syncStateKeyFor(userId)).load());
