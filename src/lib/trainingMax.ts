// Onboarding TM calculator: estimate a Training Max from a recent heavy set (weight x reps)
// when the exact TM isn't already known. Brzycki formula for the 1RM estimate, then the
// standard 90% TM convention — distinct from the app's Epley-based `calculate1RM` in
// types.ts, which tracks e1RM progression on completed sets, not TM estimation.

import { SessionLog, SetLog } from './types';
import { fiveThreeOneMovementKey } from './531';
import { FREE_SESSION } from './freeSession';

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

// Un échec isolé ne change rien : le Training Max n'est proposé à la baisse que lorsque
// la séance d'avant, pour le même mouvement, avait déjà une série échouée. Une raison notée
// (fatigue, contretemps…) n'annule plus la proposition (décision du 09/12/2026) ; en revanche
// les séances jusqu'à la dernière réponse (`reviewedAt`, AAAA-MM-JJ) ne comptent pas.
type MovementSet = Pick<SetLog, 'exerciseName' | 'equipment' | 'unilateral' | 'completed' | 'failed' | 'isWarmup' | 'isTestMax'>;
type MovementSession = Pick<SessionLog, 'id' | 'date' | 'startTime' | 'feeling' | 'feelingReasons'> & { sets: MovementSet[]; workoutTypeId?: string };

const movementOf = (s: MovementSet) => fiveThreeOneMovementKey({ name: s.exerciseName, equipment: s.equipment, unilateral: s.unilateral });
const workSets = (session: MovementSession, key: string) => session.sets.filter(s => !s.isWarmup && !s.isTestMax && movementOf(s) === key);

export function failedLastTimeToo(
  sessions: MovementSession[],
  current: MovementSession,
  movementKey: string,
  reviewedAt?: string,
): boolean {
  const before = (s: MovementSession) => s.id !== current.id
    && (s.date < current.date || (s.date === current.date && s.startTime < current.startTime));
  // Une séance libre ne juge pas le programme.
  const previous = sessions
    .filter(s => s.workoutTypeId !== FREE_SESSION.id && before(s) && workSets(s, movementKey).length > 0)
    .sort((a, b) => b.date.localeCompare(a.date) || b.startTime - a.startTime)[0];
  if (!previous || (reviewedAt && previous.date <= reviewedAt) ) return false;
  return workSets(previous, movementKey).some(s => s.completed && s.failed);
}

/** La clé du mouvement d'un exercice dans une séance, lue sur ses propres séries. */
export function movementKeyOf(exerciseId: string, sets: (MovementSet & { exerciseId: string })[]): string | null {
  const first = sets.find(s => s.exerciseId === exerciseId);
  return first ? movementOf(first) : null;
}
