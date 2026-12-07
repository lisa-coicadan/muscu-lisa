import type { AppData, CardioSession, SessionLog } from '../types';
import { fingerprint } from './fingerprint';
import { settingsData } from './plan';

// Lecture du cloud et restauration (plan §9). Aucune écriture ici : ces fonctions sont pures.
// La restauration passe par le même chemin d'écriture que l'import d'un fichier de sauvegarde (voir AccountFlow) ;
// la bibliothèque d'envoi, elle, ne touche jamais aux données du téléphone.

export type CloudSource = { kind: 'live' } | { kind: 'snapshot'; createdAt: string };

export interface CloudSnapshotInfo { createdAt: string }

/** Reconstruit un AppData à partir des lignes du cloud : réglages + séances + cardio, copies fidèles. */
export function rebuildAppData(
  settings: Record<string, unknown> | null,
  sessions: unknown[],
  cardio: unknown[],
): AppData | null {
  if (!settings || typeof settings !== 'object') return null;
  return {
    ...(settings as unknown as AppData),
    sessions: sessions as SessionLog[],
    cardioSessions: cardio as CardioSession[],
  };
}

/** Ce qu'on range dans un instantané : tout AppData sauf ce qui n'est jamais envoyé (brouillon, rappel de pesée). */
export function snapshotOf(data: AppData): Record<string, unknown> {
  return { ...settingsData(data), sessions: data.sessions ?? [], cardioSessions: data.cardioSessions ?? [] };
}

export const countOf = (d: AppData) => (d.sessions?.length ?? 0) + (d.cardioSessions?.length ?? 0);

function latestDate(d: AppData): string | null {
  const dates = [...(d.sessions ?? []), ...(d.cardioSessions ?? [])].map((s) => s.date).filter(Boolean) as string[];
  return dates.length ? dates.sort().at(-1)! : null;
}

export type RestoreBlock = 'cloud-empty' | 'phone-newer';

export interface RestorePlan {
  allowed: boolean;
  reason?: RestoreBlock;
  cloudCount: number;
  localCount: number;
  cloudLatest: string | null;
  localLatest: string | null;
  /** Éléments du téléphone absents du cloud (la restauration les perdrait). */
  localOnly: number;
  /** Éléments présents des deux côtés mais différents (modifiés sur le téléphone depuis la copie). */
  modifiedLocally: number;
  /** Réglages du téléphone différents de ceux du cloud, alors que le téléphone contient des séances. */
  settingsDiffer: boolean;
}

/**
 * Règle de sécurité (plan §9.4, « aucun risque d'écrasement ») : on ne propose de restaurer que si cela ne
 * fait rien perdre au téléphone — tout ce qui s'y trouve est déjà identique dans la copie choisie. Un
 * téléphone vide peut toujours recevoir la copie. Sinon : bloqué, et le message dit quoi faire
 * (« Sauvegarder maintenant », ou télécharger le fichier et l'importer depuis les Réglages en connaissance de cause).
 */
export function planRestore(local: AppData, cloud: AppData): RestorePlan {
  const cloudBy = (list: { id: string }[] = []) => new Map(list.map((x) => [x.id, fingerprint(x)] as const));
  const cs = cloudBy(cloud.sessions), cc = cloudBy(cloud.cardioSessions);
  let localOnly = 0, modified = 0;
  const cmp = (list: { id: string }[] = [], ref: Map<string, string>) => {
    for (const x of list) {
      const fp = ref.get(x.id);
      if (fp === undefined) localOnly++; else if (fp !== fingerprint(x)) modified++;
    }
  };
  cmp(local.sessions, cs);
  cmp(local.cardioSessions, cc);

  const cloudCount = countOf(cloud), localCount = countOf(local);
  const settingsDiffer = fingerprint(settingsData(local)) !== fingerprint(settingsData(cloud));
  const base = { cloudCount, localCount, cloudLatest: latestDate(cloud), localLatest: latestDate(local), localOnly, modifiedLocally: modified, settingsDiffer };

  if (cloudCount === 0) return { ...base, allowed: false, reason: 'cloud-empty' };
  const losesSomething = localOnly > 0 || modified > 0 || (localCount > 0 && settingsDiffer);
  if (losesSomething) return { ...base, allowed: false, reason: 'phone-newer' };
  return { ...base, allowed: true };
}

/** « Récupérer mes séances » : ajoute au téléphone ce que seul le compte a. Rien du téléphone n'est modifié ni retiré. */
export function addMissingFromCloud(local: AppData, cloud: AppData): AppData {
  const added = <T extends { id: string }>(mine: T[] = [], theirs: T[] = []) => {
    const ids = new Set(mine.map((x) => x.id));
    return [...mine, ...theirs.filter((x) => !!x?.id && !ids.has(x.id))];
  };
  return { ...local, sessions: added(local.sessions, cloud.sessions), cardioSessions: added(local.cardioSessions, cloud.cardioSessions) };
}
