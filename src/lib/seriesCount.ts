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

/**
 * Le bloc de chaque ligne (dans l'ordre), rien pour une série classique. À calculer sur TOUTES les
 * lignes de la séance, faites ou non : une série de Cluster se repère à la place de la ligne parmi
 * les séries de travail de l'exercice (pas à `setNumber`, décalé quand il y a un échauffement).
 */
export function seriesBlocks(sets: SetLog[], methodOf: (set: SetLog) => ExerciseMethod | undefined): (string | undefined)[] {
  const position = new Map<string, number>();
  return sets.map(set => {
    if (set.isWarmup || set.dropSetStage) return undefined;
    const at = position.get(set.exerciseId) ?? 0;
    position.set(set.exerciseId, at + 1);
    const method = methodOf(set);
    if (method?.type === 'emom') return set.exerciseId;
    if (method?.type === 'cluster') return `${set.exerciseId}/${Math.floor(at / getClusterConfig(method).miniSeries.length)}`;
    return undefined;
  });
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

/** `sets` : toutes les lignes de la séance ; `keep` : celles à compter (les séries faites, par défaut). */
export function countSeries(
  sets: SetLog[],
  methodOf: (set: SetLog) => ExerciseMethod | undefined,
  keep: (set: SetLog) => boolean = s => s.completed,
): number {
  const blocks = seriesBlocks(sets, methodOf);
  return countRows(sets.flatMap((s, i) => (keep(s) ? [{ isWarmup: s.isWarmup, dropSetStage: s.dropSetStage, block: blocks[i] }] : [])));
}
