// Ce qui était prévu au démarrage et n'a pas été fait. Sans photo du prévu (vieilles séances), rien n'est deviné.
import type { SessionLog } from './types';

export interface Skipped {
  /** Exercices prévus sans aucune série faite. */
  exercises: { name: string; reps: (number | null)[] }[];
  /** Exercices commencés mais pas finis : les séries manquantes. */
  sets: { exerciseId: string; name: string; reps: (number | null)[] }[];
}

export function skippedWork(session: Pick<SessionLog, 'plan' | 'sets'>): Skipped {
  const result: Skipped = { exercises: [], sets: [] };
  for (const planned of session.plan ?? []) {
    const done = session.sets.filter((s) => s.exerciseId === planned.exerciseId && s.completed && !s.isWarmup && !s.dropSetStage).length;
    if (done === 0) result.exercises.push({ name: planned.name, reps: planned.reps });
    else if (done < planned.reps.length) result.sets.push({ exerciseId: planned.exerciseId, name: planned.name, reps: planned.reps.slice(done) });
  }
  return result;
}

export const count = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** « 3 × 10 reps », « 5 + 3 reps » ; les séries sans cible (AMRAP, au temps) sont seulement comptées. */
export function repsDetail(reps: (number | null)[]): string {
  if (reps.some((r) => r === null)) return count(reps.length, 'série', 'séries');
  if (reps.every((r) => r === reps[0])) return `${reps.length} × ${reps[0]} reps`;
  // Cluster ou pyramide : au-delà de 5 séries, la liste devient illisible.
  if (reps.length > 5) return `${reps.length} séries · ${reps.reduce<number>((n, r) => n + r!, 0)} reps`;
  return `${reps.join(' + ')} reps`;
}
