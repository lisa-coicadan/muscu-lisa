// Proposition de charge d'après les dernières séances. Elle ne change jamais rien toute seule.
import { Exercise, SessionLog, SetLog } from './types';
import { suggestEquipment } from './equipment';
import { isBodyweightOptionalExercise } from './exerciseNormalize';
import { formatRpe, topSet } from './effort';

export type Suggestion =
  | { kind: 'weight'; delta: number; reason: string }
  | { kind: 'reps'; reason: string }
  /** Sous la cible partout : changer le programme, ou baisser le poids (`delta` négatif, absent à vide). */
  | { kind: 'adapt'; reps: number; delta?: number; reason: string };

const HEAVY_RPE_LIMIT = 7;
const BIG_STEP = 0.1;

/** Le plus petit palier réaliste ; `undefined` quand le matériel n'en a pas (élastique). */
export function weightStep(ex: Pick<Exercise, 'name' | 'equipment'>, weight: number): number | undefined {
  if (isBodyweightOptionalExercise(ex.name)) return ex.equipment === 'elastique' ? undefined : 1.25;
  if (/kettlebell/i.test(ex.name)) return 2;
  switch (ex.equipment ?? suggestEquipment(ex.name)) {
    case 'elastique': return undefined;
    case 'halteres': return weight <= 10 ? 1 : 2;
    case 'machine': case 'poulie': case 'smith': return weight <= 20 ? 2.5 : 5;
    default: return 2.5;
  }
}

interface Past {
  /** Charge la plus lourde de la séance. */
  weight: number;
  done: boolean;
  rpe?: number;
  /** Séries validées sous la cible ou marquées ratées. */
  missed: number;
  allMissed: boolean;
  fewestReps: number;
}

function read(session: SessionLog, ex: Exercise): Past | undefined {
  const own = session.sets.filter(s => s.exerciseName === ex.name && !s.isWarmup && !s.dropSetStage && !s.isTestMax);
  const done = own.filter(s => s.completed);
  const plan = session.plan?.find(p => p.exerciseId === own[0]?.exerciseId)?.reps;
  if (!done.length || !plan?.length) return undefined;
  // La cible ne dépasse pas celle du programme actuel : un programme allégé depuis ne compte pas d'échecs.
  const missed = (s: SetLog, i: number) => s.completed && (!!s.failed || (!!plan[i] && s.reps < Math.min(plan[i]!, ex.reps)));
  const top = topSet(own)!;
  return {
    weight: top.weight,
    done: done.length >= plan.length,
    rpe: session.exerciseDifficulty?.[top.exerciseId] ?? top.rpe,
    missed: own.filter(missed).length,
    allMissed: done.length >= plan.length && own.every(missed),
    fewestReps: Math.min(...done.map(s => s.reps)),
  };
}

export function suggestLoad(
  sessions: SessionLog[], typeId: string, ex: Exercise, bodyWeight?: number,
): (Suggestion & { from: number }) | undefined {
  if (ex.method || ex.amrap || ex.timed || ex.reps <= 0) return undefined;
  const newestFirst = [...sessions].reverse().sort((a, b) => b.date.localeCompare(a.date))
    .filter(s => !s.isDeload && s.sets.some(set => set.exerciseName === ex.name && set.completed && !set.isWarmup));
  const sameType = newestFirst.filter(s => s.workoutTypeId === typeId);
  const [last, before] = (sameType.length ? sameType : newestFirst).map(s => read(s, ex));
  if (!last) return undefined;

  const bodyweight = isBodyweightOptionalExercise(ex.name);
  if (!bodyweight && last.weight <= 0) return undefined;
  const step = weightStep(ex, last.weight);
  const kg = (n: number) => `${n > 0 ? '+' : '−'}${String(Math.abs(n)).replace('.', ',')}\u00a0kg`;
  const twice = last.missed > 0 && !!before && before.missed > 0;

  if (twice && last.allMissed && before!.allMissed && last.fewestReps > 0 && last.fewestReps < ex.reps) {
    return { kind: 'adapt', reps: last.fewestReps, delta: step && -step, reason: 'Sous la cible 2 séances de suite', from: last.weight };
  }
  if (twice) {
    return step ? { kind: 'weight', delta: -step, reason: `Ratée 2 séances de suite : ${kg(-step)}\u00a0?`, from: last.weight } : undefined;
  }
  if (!last.done || last.missed > 0 || last.rpe === undefined || last.rpe > HEAVY_RPE_LIMIT) return undefined;
  const why = `Tout réussi, RPE ${formatRpe(last.rpe)}`;
  // Au poids du corps, le palier se compare à tout ce qui est déplacé.
  const moved = bodyweight ? (bodyWeight === undefined ? undefined : bodyWeight + last.weight) : last.weight;
  if (!step) return undefined;
  if (moved !== undefined && step > moved * BIG_STEP) return { kind: 'reps', reason: `${why} : +1\u00a0rep\u00a0?`, from: last.weight };
  return { kind: 'weight', delta: step, reason: `${why} : ${kg(step)}\u00a0?`, from: last.weight };
}
