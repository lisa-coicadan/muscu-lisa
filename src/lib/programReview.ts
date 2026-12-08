import { resolveSetVariant } from './exerciseNormalize';
// Anciens programmes et bilan : dates, résumé et exercices à revoir. Calculs purs.
import type { Exercise, Program, SessionLog, WorkoutType } from './types';

const DAY = 86_400_000;
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const norm = (name: string) => name.trim().toLowerCase();

const sessionsOf = (program: Program, types: WorkoutType[], sessions: SessionLog[]) => {
  const ids = new Set(types.filter(t => t.programId === program.id).map(t => t.id));
  return sessions
    .filter(s => (s.programId ? s.programId === program.id : ids.has(s.workoutTypeId)))
    .sort((a, b) => a.date.localeCompare(b.date));
};

/** Dates enregistrées, sinon déduites des séances faites. */
export const programDates = (program: Program, types: WorkoutType[], sessions: SessionLog[]) => {
  const own = sessionsOf(program, types, sessions);
  return { start: program.startedAt ?? own[0]?.date, end: program.endedAt ?? own.at(-1)?.date };
};

export const daysSince = (date: string | undefined, today: string) =>
  date ? Math.max(0, Math.round((utc(today) - utc(date)) / DAY)) : 0;

export const REVIEW_AFTER_DAYS = 21;

// Meilleure série comparable d'une séance (Epley), hors échauffement, échec et temps.
const best = (session: SessionLog, name: string) => {
  const done = session.sets.filter(s => norm(s.exerciseName) === norm(name) && s.completed && !s.isWarmup && !s.failed);
  if (done.length === 0) return null;
  const top = done.reduce((a, b) => (score(b) > score(a) ? b : a));
  return { score: score(top), weight: top.weight, reps: top.reps };
};
const score = (s: { weight: number; reps: number }) => (s.weight > 0 ? s.weight * (1 + s.reps / 30) : s.reps);

export const programSummary = (program: Program, types: WorkoutType[], sessions: SessionLog[]) => {
  const own = sessionsOf(program, types, sessions);
  const names = [...new Map(own.flatMap(s => s.sets.map(set => [norm(set.exerciseName), set.exerciseName.trim()] as const))).values()];
  const lifts = names
    .map(name => {
      const points = own.map(s => best(s, name)).filter(p => p && p.weight > 0) as { score: number; weight: number; reps: number }[];
      const top = points.reduce<(typeof points)[number] | null>((a, p) => (!a || p.score > a.score ? p : a), null);
      const last = own.filter(s => best(s, name)).at(-1)?.date ?? '';
      return { name, last, count: points.length, weight: top?.weight ?? 0, reps: top?.reps ?? 0 };
    })
    .filter(l => l.count >= 2)
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
    .slice(0, 3);
  return { count: own.length, lifts };
};

export type ReviewStatus = 'progress' | 'stalled' | 'down' | 'skipped';
export interface ReviewItem {
  typeId: string;
  exercise: Exercise;
  status: ReviewStatus;
  detail: string;
  /** Force estimée avant → récente (reps si sans charge) ; absent pour un exercice sauté. */
  change?: { from: string; to: string; percent: number };
}

export const MIN_SESSIONS = 3;
const GROUP = 3;
const THRESHOLD = 2; // %, dans les deux sens

type Point = { score: number; key: string };

// Ne se comparent que des séries faites dans les mêmes conditions : matériel, un côté ou deux,
// méthode suivie, avec ou sans charge. Drop sets et tests de max restent à part.
const comparable = (session: SessionLog, name: string): Point[] => {
  const byKey = new Map<string, number>();
  session.sets
    .filter(s => norm(s.exerciseName) === norm(name) && s.completed && !s.isWarmup && !s.failed && !s.isTestMax && !s.dropSetStage && !s.timed)
    .forEach(s => {
      const variant = resolveSetVariant(s);
      const key = [variant.equipmentLabel ?? '', variant.unilateral, s.methodUsed ?? 'none', s.weight > 0].join('|');
      byKey.set(key, Math.max(byKey.get(key) ?? 0, score(s)));
    });
  return [...byKey].map(([key, value]) => ({ key, score: value }));
};

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/**
 * Évolution de la meilleure série de chaque séance : dès 6 séances comparables, moyenne des 3
 * dernières face aux 3 précédentes ; de 3 à 5, dernière face à la moyenne d'avant (provisoire).
 */
export const programTrends = (program: Program, types: WorkoutType[], sessions: SessionLog[]): ReviewItem[] => {
  const own = sessionsOf(program, types, sessions).filter(s => !s.isDeload);
  return types
    .filter(t => t.programId === program.id)
    .flatMap(type => {
      const ofType = own.filter(s => s.workoutTypeId === type.id);
      return type.exercises.flatMap((exercise): ReviewItem[] => {
        const item = (status: ReviewStatus, detail: string, change?: ReviewItem['change']) => [{ typeId: type.id, exercise, status, detail, change }];
        const done = ofType.filter(s => s.sets.some(x => norm(x.exerciseName) === norm(exercise.name) && x.completed && !x.isWarmup));
        if (ofType.length >= MIN_SESSIONS && done.length < ofType.length / 2) return item('skipped', `fait ${done.length} fois sur ${ofType.length}`);
        if (exercise.timed) return [];
        const perSession = done.map(s => comparable(s, exercise.name)).filter(p => p.length > 0);
        // Les conditions de la séance la plus récente servent de référence.
        const key = perSession.at(-1)?.[0].key;
        const points = perSession.flatMap(p => p.filter(x => x.key === key).map(x => x.score));
        if (points.length < MIN_SESSIONS) return [];
        const full = points.length >= GROUP * 2;
        const recent = mean(full ? points.slice(-GROUP) : points.slice(-1));
        const before = mean(full ? points.slice(-GROUP * 2, -GROUP) : points.slice(0, -1));
        const percent = Math.round((recent / before - 1) * 100);
        const weighted = key!.endsWith('true');
        const show = (v: number) => `${String(Math.round(v * 2) / 2).replace('.', ',')} ${weighted ? 'kg' : Math.round(v * 2) / 2 === 1 ? 'rep' : 'reps'}`;
        const detail = full ? `sur ${points.length} séances` : `provisoire, ${points.length} séances`;
        const change = { from: show(before), to: show(recent), percent };
        const exact = (recent / before - 1) * 100;
        return item(exact > THRESHOLD ? 'progress' : exact < -THRESHOLD ? 'down' : 'stalled', detail, change);
      });
    });
};

/** Seulement ce qui est à revoir (parcours « Nouveau programme »). */
export const reviewProgram = (program: Program, types: WorkoutType[], sessions: SessionLog[]) =>
  programTrends(program, types, sessions).filter(i => i.status !== 'progress');

/** Nouvelle zone de répétitions proposée quand ça stagne : 9 et plus → 8, 7-8 → 6, 6 et moins → 8. */
export const suggestReps = (reps: number) => (reps >= 9 ? 8 : reps >= 7 ? 6 : 8);
