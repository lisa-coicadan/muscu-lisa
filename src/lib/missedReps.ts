import { RAMP_STAGES } from './oneRepMaxTest';
import { SetLog } from './types';

// Règle métier d'une série échouée (croix) : elle n'a pas atteint les répétitions prévues,
// on ne peut donc noter qu'un nombre strictement inférieur — jamais égal ni supérieur.
// Toute saisie de répétitions sur une série échouée passe par ici (séance en cours comme
// modification d'une séance passée).

type MissableSet = Pick<SetLog, 'reps' | 'failed' | 'targetReps' | 'isTestMax' | 'setNumber'>;

// Répétitions prévues d'une série : celles figées au moment de l'échec, sinon celles du
// palier pour la rampe « Tester un 1RM ». Inconnues (undefined) pour un échec 5/3/1
// enregistré avant que `targetReps` existe.
export function getPlannedReps(set: MissableSet): number | undefined {
  if (set.targetReps !== undefined) return set.targetReps;
  if (set.isTestMax) return RAMP_STAGES[set.setNumber - 1]?.reps ?? 1; // au-delà : tentative bonus, 1 rep
  return undefined;
}

export function isAllowedReps(set: MissableSet, reps: number): boolean {
  if (!set.failed) return true;
  const planned = getPlannedReps(set);
  return reps >= 0 && (planned === undefined || reps < planned);
}

// Marquer l'échec : les répétitions déjà saisies sont gardées si elles sont inférieures au
// prévu, sinon on part d'une rep de moins (modifiable ensuite).
export function markMissed(set: MissableSet, planned: number): Pick<SetLog, 'failed' | 'targetReps' | 'reps'> {
  return { failed: true, targetReps: planned, reps: set.reps < planned ? set.reps : Math.max(0, planned - 1) };
}

// Retirer l'échec : la série retrouve ses répétitions prévues.
export function clearMissed(set: MissableSet): Partial<Pick<SetLog, 'failed' | 'targetReps' | 'reps'>> {
  if (!set.failed) return { failed: false };
  const planned = getPlannedReps(set);
  return { failed: false, targetReps: undefined, ...(planned === undefined ? {} : { reps: planned }) };
}
