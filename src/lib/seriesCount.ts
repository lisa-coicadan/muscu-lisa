// Nombre de séries affiché pour une séance ou un exercice : LA règle, la même partout (écran de
// fin, image partagée, Calendrier, fiche d'exercice, fil Amis). Décision de Lisa du 22/12/2026.
// - un EMOM entier compte pour 1 ;
// - un Cluster compte ses séries, pas ses mini-séries ;
// - une série et ses drop sets comptent pour 1 ;
// - l'échauffement ne compte pas.
// Ne sert PAS au volume par muscle ni au prévu / réalisé, qui mesurent le travail ligne par ligne.
import { getClusterConfig } from './cluster';
import { buildSetMethodResolver } from './setMethod';
import type { ExerciseMethod, SessionLog, SetLog, WorkoutType } from './types';

type Row = Pick<SetLog, 'isWarmup' | 'dropSetStage'> & {
  /** Bloc auquel la ligne appartient (EMOM ou série de Cluster) ; absent = série classique. */
  block?: string;
};

/** Le bloc d'une ligne enregistrée, ou rien pour une série classique. */
export function seriesBlock(set: Pick<SetLog, 'exerciseId' | 'setNumber'>, method: ExerciseMethod | undefined): string | undefined {
  if (method?.type === 'emom') return set.exerciseId;
  if (method?.type === 'cluster') {
    return `${set.exerciseId}/${Math.floor((set.setNumber - 1) / getClusterConfig(method).miniSeries.length)}`;
  }
  return undefined;
}

export function countRows(rows: Row[]): number {
  const counted = rows.filter(r => !r.isWarmup && !r.dropSetStage);
  const blocks = new Set(counted.flatMap(r => (r.block === undefined ? [] : [r.block])));
  return blocks.size + counted.filter(r => r.block === undefined).length;
}

/** Méthode suivie par chaque série d'une séance ; ses réglages corrigés après coup l'emportent. */
export function sessionMethodOf(workoutTypes: WorkoutType[], methodSettings?: SessionLog['methodSettings']) {
  const resolve = buildSetMethodResolver(workoutTypes);
  return (set: SetLog): ExerciseMethod | undefined => {
    const method = resolve(set);
    const corrected = methodSettings?.[set.exerciseId];
    return method && corrected?.type === method.type ? corrected : method;
  };
}

export const countSeries = (sets: SetLog[], methodOf: (set: SetLog) => ExerciseMethod | undefined): number =>
  countRows(sets.map(s => ({ isWarmup: s.isWarmup, dropSetStage: s.dropSetStage, block: seriesBlock(s, methodOf(s)) })));
