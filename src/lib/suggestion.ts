// Conseil de charge d'après les dernières séances. Il ne change jamais rien tout seul.
// Il ne regarde que la série la plus lourde (les pyramides font baisser les reps des
// séries lourdes sans que ce soit un échec) et la compare au programme actuel.
import { Exercise, SessionLog, SetLog } from './types';
import { sameSide } from './prefill';
import { isHeavyLoad, suggestEquipment } from './equipment';
import { isBodyweightOptionalExercise } from './exerciseNormalize';
import { formatRpe, topSet } from './effort';

export type Suggestion =
  | { kind: 'weight'; delta: number; reason: string }
  | { kind: 'reps'; reason: string }
  /** Bloqué sous la cible au même poids : le programme baisse ses reps ; `delta` (négatif) est le plan B. */
  | { kind: 'adapt'; reps: number; delta?: number; reason: string };

export const MAX_RPE_FOR_RISE = 8;
const BIG_STEP = 0.1;
const DOWN_SHARE = 0.05;

/** Le plus petit palier réaliste ; `undefined` quand le matériel n'en a pas (élastique). */
export function weightStep(ex: Pick<Exercise, 'name' | 'equipment'>, weight: number): number | undefined {
  if (isBodyweightOptionalExercise(ex.name)) return ex.equipment === 'elastique' ? undefined : 1.25;
  if (/kettlebell/i.test(ex.name)) return 2;
  switch (ex.equipment ?? suggestEquipment(ex.name)) {
    case 'elastique': return undefined;
    case 'halteres': return weight <= 10 ? 1 : 2;
    case 'machine': case 'poulie': case 'smith': return weight <= 20 && !isHeavyLoad(ex.name, weight) ? 2.5 : 5;
    default: return isHeavyLoad(ex.name, weight) ? 5 : 2.5;
  }
}

/** Baisse : environ 5 % de la charge, arrondie au palier, jamais moins qu'un palier. */
export const downStep = (step: number, weight: number) => Math.max(step, Math.round((weight * DOWN_SHARE) / step) * step);

interface Past { weight: number; reps: number; rpe?: number }

function read(session: SessionLog, ex: Exercise, side: (s: SetLog) => boolean): Past | undefined {
  const own = session.sets.filter(s => s.exerciseName === ex.name && side(s) && !s.otherMachine);
  const top = topSet(own);
  if (!top) return undefined;
  return { weight: top.weight, reps: top.reps, rpe: top.rpe ?? session.exerciseDifficulty?.[top.exerciseId] };
}

export function suggestLoad(
  sessions: SessionLog[], typeId: string, ex: Exercise, bodyWeight?: number,
): (Suggestion & { from: number }) | undefined {
  if (ex.method || ex.amrap || ex.timed || ex.reps <= 0) return undefined;
  const newestFirst = [...sessions].sort((a, b) => b.date.localeCompare(a.date)).filter(s => !s.isDeload);
  const sameType = newestFirst.filter(s => s.workoutTypeId === typeId);
  const pool = sameType.length ? sameType : newestFirst;
  const side = sameSide(pool, ex.name, !!ex.unilateral);
  const [last, before] = pool.map(s => read(s, ex, side)).filter((p): p is Past => !!p);
  // Au poids du corps sans lest, il n'y a pas de charge à conseiller.
  if (!last || last.weight <= 0) return undefined;

  const step = weightStep(ex, last.weight);
  const kg = (n: number) => `${n > 0 ? '+' : '−'}${String(Math.abs(n)).replace('.', ',')}\u00a0kg`;
  const reached = last.reps >= ex.reps;

  // Bloqué : sous la cible deux fois de suite, sans avoir monté la charge entre les deux.
  if (!reached && before && before.reps < ex.reps && last.weight <= before.weight && last.reps > 0) {
    const reps = Math.max(last.reps, before.reps);
    const down = step && -downStep(step, last.weight);
    return { kind: 'adapt', reps, delta: down, reason: `D'après la dernière fois, tu es bloqué à ${reps}\u00a0reps\u00a0: ton objectif est ${ex.reps}`, from: last.weight };
  }
  if (!reached || !step || last.rpe === undefined || last.rpe > MAX_RPE_FOR_RISE) return undefined;
  const why = `D'après la dernière fois, objectif atteint, RPE ${formatRpe(last.rpe)}`;
  // Au poids du corps, le palier se compare à tout ce qui est déplacé.
  const moved = isBodyweightOptionalExercise(ex.name) ? (bodyWeight === undefined ? undefined : bodyWeight + last.weight) : last.weight;
  if (moved !== undefined && step > moved * BIG_STEP) return { kind: 'reps', reason: `${why}\u00a0: ajoute 1\u00a0rep`, from: last.weight };
  return { kind: 'weight', delta: step, reason: `${why}\u00a0: tu peux monter de ${String(step).replace('.', ',')}\u00a0kg`, from: last.weight };
}
