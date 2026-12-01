// Onboarding TM calculator: estimate a Training Max from a recent heavy set (weight x reps)
// when the exact TM isn't already known. Brzycki formula for the 1RM estimate, then the
// standard 90% TM convention — distinct from the app's Epley-based `calculate1RM` in
// types.ts, which tracks e1RM progression on completed sets, not TM estimation.

import { SetLog } from './types';

export function estimateOneRepMax(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round((weight / (1.0278 - 0.0278 * reps)) * 10) / 10;
}

export function estimateTrainingMax(oneRepMax: number): number {
  return Math.round(oneRepMax * 0.9 * 10) / 10;
}

// Règle métier : une série échouée ne peut que faire BAISSER le Training Max. Même si
// l'estimation tirée des reps faites dépasse le TM actuel (charge montée à la main, par
// exemple), rater n'est jamais une raison de l'augmenter : null = rien à proposer.
export function suggestTrainingMaxAfterMiss(currentTM: number, weight: number, actualReps: number): number | null {
  const estimate = estimateTrainingMax(estimateOneRepMax(weight, actualReps));
  return estimate > 0 && currentTM - estimate >= 0.5 ? estimate : null;
}

// À la fin de la séance : pour chaque exercice dont le Training Max utilisé est connu
// (`usedTMs`), la baisse la plus forte que suggèrent ses séries de travail échouées.
export function suggestTrainingMaxesAfterSession(
  sets: Pick<SetLog, 'exerciseId' | 'weight' | 'reps' | 'completed' | 'failed' | 'isWarmup' | 'isTestMax'>[],
  usedTMs: Record<string, number>,
): { exerciseId: string; newTM: number }[] {
  return Object.entries(usedTMs).flatMap(([exerciseId, used]) => {
    const suggestions = sets
      .filter(s => s.exerciseId === exerciseId && s.completed && s.failed && !s.isWarmup && !s.isTestMax)
      .flatMap(s => suggestTrainingMaxAfterMiss(used, s.weight, s.reps) ?? []);
    return suggestions.length ? [{ exerciseId, newTM: Math.min(...suggestions) }] : [];
  });
}
