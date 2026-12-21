// Séance libre : hors programme, remplie à la main. Elle lit l'historique mais ne modifie jamais
// le programme. Ce n'est PAS un type de séance enregistré (storage.ts le rattacherait au programme).
import type { SessionLog, SetLog, WorkoutType } from './types';
import { comparisonKey } from './statsPage';
import { buildSetMethodResolver } from './setMethod';

export const FREE_SESSION: WorkoutType = { id: 'libre', name: 'Séance libre', color: '220 25% 88%', exercises: [] };

export const isFreeSession = (s: { workoutTypeId: string }): boolean => s.workoutTypeId === FREE_SESSION.id;

export interface FreeHistory {
  date: string;
  typeName: string;
  weights: number[];
  reps: number[];
  timed: boolean;
}

/**
 * La dernière fois que cet exercice a été fait, dans n'importe quelle séance, à matériel égal.
 * Un deload, une méthode (5/3/1, Cluster, EMOM) ou un test de 1RM ne servent que s'il n'y a rien d'autre.
 */
export function freeHistory(
  sessions: SessionLog[], workoutTypes: WorkoutType[], set: Pick<SetLog, 'exerciseName' | 'equipment' | 'unilateral'>,
): FreeHistory | undefined {
  const key = comparisonKey(set as SetLog);
  const methodOf = buildSetMethodResolver(workoutTypes);
  const newestFirst = [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.startTime - a.startTime);
  const find = (ordinary: boolean): FreeHistory | undefined => {
    for (const s of newestFirst) {
      if (ordinary && s.isDeload) continue;
      const work = s.sets.filter(x => !x.isWarmup && !x.dropSetStage && comparisonKey(x) === key
        && !(ordinary && (x.isTestMax || methodOf(x))));
      if (!work.some(x => x.completed && !x.failed)) continue;
      return { date: s.date, typeName: s.workoutTypeName, weights: work.map(x => x.weight), reps: work.map(x => x.reps), timed: work.some(x => x.timed) };
    }
    return undefined;
  };
  return find(true) ?? find(false);
}

/** Ce qui est enregistré : les séries validées d'exercices nommés. Vide = rien à terminer. */
export const freeSetsToSave = (sets: SetLog[], unnamed: string): SetLog[] => {
  const kept = sets.filter(s => s.completed && s.exerciseName !== unnamed);
  return kept.some(s => !s.isWarmup) ? kept : [];
};
