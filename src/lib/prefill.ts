// Règles de préremplissage des séries en cours de séance.
import { DropSetConfig, SetLog } from './types';
import { getDropSetConfig, getDropSetStage } from './dropset';
import { applyBarbellFirstStage, getWarmupPercentages } from './warmup';
import { roundWeightSmart } from './weightRounding';

/** La série que « + Série » recopie : la dernière série de travail, jamais un drop set. */
export function setToCopy(own: SetLog[]): SetLog | undefined {
  return [...own].reverse().find(s => !s.dropSetStage && !s.isWarmup) ?? own[own.length - 1];
}

/**
 * Nouvelle charge de travail d'un exercice (renommage) : les séries de travail la prennent,
 * les drop sets et les échauffements sont recalculés à partir d'elle. Une série validée ne
 * bouge jamais.
 */
export function reweightExercise(
  sets: SetLog[], exerciseId: string, weight: number,
  { dropSet, barbell }: { dropSet?: DropSetConfig; barbell: boolean },
): SetLog[] {
  const warmupCount = sets.filter(s => s.exerciseId === exerciseId && s.isWarmup).length;
  const rounded = getWarmupPercentages(warmupCount).map(p => roundWeightSmart(weight * p));
  // Sans charge connue, pas de barre à vide inventée : tout reste à 0.
  const warmups = barbell && weight > 0 ? applyBarbellFirstStage(rounded) : rounded;
  const config = getDropSetConfig(dropSet);
  let warmup = 0;
  let anchor: SetLog | undefined;
  return sets.map(s => {
    if (s.exerciseId !== exerciseId) return s;
    if (s.isWarmup) {
      const w = warmups[warmup++];
      return s.completed ? s : { ...s, weight: w };
    }
    if (s.dropSetStage) {
      if (s.completed || !anchor) return s;
      return { ...s, weight: getDropSetStage(anchor.weight, anchor.reps, s.dropSetStage, config).weight };
    }
    anchor = s.completed ? s : { ...s, weight };
    return anchor;
  });
}
