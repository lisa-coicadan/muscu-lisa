import { alignGoalHistory } from './goalHistory';
import type { AppData } from './types';

/** Choix de la personne, gardés aussi quand un fichier de sauvegarde plus ancien remplace les données. */
export const PERSONAL_CHOICES = ['muscleChoices', 'muscleGoals', 'profileIcon', 'profileColor', 'profilePins', 'gender', 'rpeLevel',
  'forceRestDuration', 'autoRest', 'timerCorner', 'hidePlanned'] as const;

/** Réglages que l'app ne retire jamais en silence : absents du compte ou du téléphone, ils y ont été perdus, pas supprimés.
 *  Un retrait voulu s'enregistre (icône '', sexe null, méthodes et deload {}) au lieu d'effacer le champ. */
export const NEVER_REMOVED = [...PERSONAL_CHOICES, 'weeklyGoalHistory', 'experienceMode', 'methodsBackup', 'deload'] as const;
type Key = typeof NEVER_REMOVED[number];
type Kept = Partial<Pick<AppData, Key>>;

/** Les méthodes mises de côté n'ont de sens qu'en Simple : gardées en Complet, elles reviendraient sur un exercice où on les a retirées. */
export const keepsMethods = (d: Pick<AppData, 'experienceMode'>) => d.experienceMode === 'simple';

/** Garde les choix de `current` absents de `next` ; s'ils existent des deux côtés, ceux de `next` comptent (exercices classés et buts par muscle : nom par nom). */
export function keepChoices<T extends Kept>(next: T, current: Kept, keys: readonly Key[] = PERSONAL_CHOICES): T {
  const kept: Record<string, unknown> = {};
  for (const k of keys) if (next[k] === undefined && current[k] !== undefined) kept[k] = current[k];
  for (const k of ['muscleChoices', 'muscleGoals'] as const)
    if (Object.keys(current[k] ?? {}).some(name => !next[k]?.[name])) kept[k] = { ...current[k], ...next[k] };
  if (kept.methodsBackup && !keepsMethods({ ...next, ...kept })) delete kept.methodsBackup;
  if (!Object.keys(kept).length) return next;
  const out = { ...next, ...kept };
  return kept.weeklyGoalHistory ? alignGoalHistory(out) : out;
}

/** Fichier de sauvegarde choisi exprès : les choix personnels qu'il n'a pas restent ; mode, méthodes, objectifs passés et deload
 *  sont les siens, même absents — notés comme tels, sinon un autre appareil les croirait perdus et les remettrait. */
export function keepOnImport<T extends Kept>(file: T, current: Kept): T {
  const absent: Kept = {};
  if (file.experienceMode === undefined && current.experienceMode !== undefined) absent.experienceMode = 'complete';
  if (file.methodsBackup === undefined && current.methodsBackup !== undefined) absent.methodsBackup = {};
  if (file.weeklyGoalHistory === undefined && current.weeklyGoalHistory !== undefined) absent.weeklyGoalHistory = [];
  if (file.deload === undefined && current.deload !== undefined) absent.deload = {};
  return keepChoices(Object.keys(absent).length ? { ...file, ...absent } : file, current);
}

/** « Annuler » un deload qui n'avait pas d'état avant : noté {} au lieu d'effacer le champ, sinon le compte remettrait
 *  l'état annulé. Une remise à zéro complète (elle apporte ses séances) passe telle quelle. */
export const noteRemovals = (partial: Partial<AppData>): Partial<AppData> =>
  'deload' in partial && partial.deload === undefined && !('sessions' in partial) ? { ...partial, deload: {} } : partial;
