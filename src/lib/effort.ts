import { SessionLog, SetLog } from './types';

// Note d'effort (RPE) d'un exercice : rattachée à la série la plus lourde pour
// pouvoir comparer un effort à un poids précis d'une séance à l'autre. Les mouvements Force
// restent notés série par série ; leur moyenne tient lieu de note d'exercice.

type RankedSet = Pick<SetLog, 'weight' | 'reps' | 'completed' | 'failed' | 'isWarmup' | 'isTestMax' | 'dropSetStage'>;

// La série la plus lourde réellement faite (à charge égale, le plus de reps), hors
// échauffement, drop set et test 1RM. Une série ratée ne compte que si toutes le sont.
export function topSet<T extends RankedSet>(sets: T[]): T | undefined {
  const done = sets.filter(s => s.completed && !s.isWarmup && !s.isTestMax && !s.dropSetStage);
  const succeeded = done.filter(s => !s.failed);
  return (succeeded.length ? succeeded : done).reduce<T | undefined>(
    (best, s) => (!best || s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps) ? s : best),
    undefined,
  );
}

// Sous 6, il reste cinq répétitions ou plus : l'effort ne s'estime plus finement. On note
// donc de « ≤6 » à 10 ; les anciennes notes plus basses se lisent « ≤6 », sans être réécrites.
export const RPE_FLOOR = 6;
export const formatRpe = (value: number): string => (value <= RPE_FLOOR ? `≤${RPE_FLOOR}` : String(value));
/** Une note ramenée dans l'échelle, pour la tracer. */
export const clampRpe = (value: number): number => Math.max(RPE_FLOOR, value);

export interface PastEffort { value: number; date: string }

// La dernière note donnée à ce mouvement quand sa série la plus lourde avait la même charge
// ET le même nombre de répétitions : à effort différent, rien d'autre n'a changé.
export function findPreviousEffort(sessions: SessionLog[], exerciseName: string, weight: number, reps: number): PastEffort | undefined {
  const newestFirst = [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.startTime - a.startTime);
  for (const session of newestFirst) {
    const top = topSet(session.sets.filter(s => s.exerciseName === exerciseName && !s.otherMachine));
    if (!top || top.weight !== weight || top.reps !== reps) continue;
    const value = top.rpe ?? session.exerciseDifficulty?.[top.exerciseId];
    if (value !== undefined) return { value, date: session.date };
  }
  return undefined;
}

export interface EffortComparison {
  /** `easier` : mêmes charge et reps avec moins d'effort, un progrès. */
  trend: 'easier' | 'harder' | 'same';
  text: string;
}

export function compareEffort(value: number, previous: PastEffort | undefined, today: string): EffortComparison | null {
  if (!previous) return null;
  // Dates diffées en UTC pur (voir deload.ts) pour ne pas dépendre du fuseau.
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${previous.date}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return null;
  const when = days === 0 ? "tout à l'heure" : `il y a ${days} j`;
  const than = days === 0 ? `que ${when}` : `qu'${when}`;
  // Tout ce qui est sous le plancher compte pareil : 3 hier et « ≤6 » aujourd'hui, c'est égal.
  const now = Math.max(RPE_FLOOR, value);
  const before = Math.max(RPE_FLOOR, previous.value);
  const change = `(${formatRpe(before)} → ${formatRpe(now)})`;
  if (now < before) return { trend: 'easier', text: `Plus facile ${than} ${change}` };
  if (now > before) return { trend: 'harder', text: `Plus dur ${than} ${change}` };
  return { trend: 'same', text: `Comme ${when} (${formatRpe(before)})` };
}
