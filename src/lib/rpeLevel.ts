// Réglage « Noter l'effort (RPE) » : 4 choix. Tant que rien n'est choisi, le mode décide
// (Simple : aucun ; Complet : séries en Force, ailleurs meilleure série). Aucune migration.
import type { AppData } from './types';
import { ratesEachSet } from './strengthStandards';

export type RpeLevel = 'none' | 'best' | 'force' | 'all';

export const RPE_LEVELS: { value: RpeLevel; label: string; detail: string }[] = [
  { value: 'none', label: 'Aucun RPE', detail: 'Rien à noter' },
  { value: 'best', label: 'Meilleure série', detail: 'Une note par exercice' },
  { value: 'force', label: 'Force : chaque série', detail: 'Ailleurs : meilleure série' },
  { value: 'all', label: 'Chaque série', detail: 'Sur tous les exercices' },
];

export const getRpeLevel = (data: Pick<AppData, 'rpeLevel' | 'experienceMode'>): RpeLevel =>
  data.rpeLevel ?? (data.experienceMode === 'simple' ? 'none' : 'force');

export const ratesSetsFor = (data: Pick<AppData, 'rpeLevel' | 'experienceMode' | 'forceExercises'>, exerciseName: string): boolean => {
  const level = getRpeLevel(data);
  return level === 'all' || (level === 'force' && ratesEachSet(exerciseName, data.forceExercises));
};
