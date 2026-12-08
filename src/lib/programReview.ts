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
const label = (p: { weight: number; reps: number }) => (p.weight > 0 ? `${p.weight} kg × ${p.reps}` : `${p.reps} ${p.reps === 1 ? 'rep' : 'reps'}`);
const score = (s: { weight: number; reps: number }) => (s.weight > 0 ? s.weight * (1 + s.reps / 30) : s.reps);

export const programSummary = (program: Program, types: WorkoutType[], sessions: SessionLog[]) => {
  const own = sessionsOf(program, types, sessions);
  const names = [...new Map(own.flatMap(s => s.sets.map(set => [norm(set.exerciseName), set.exerciseName.trim()] as const))).values()];
  const lifts = names
    .map(name => {
      const points = own.map(s => best(s, name)).filter(p => p && p.weight > 0) as { score: number; weight: number; reps: number }[];
      const top = points.reduce<(typeof points)[number] | null>((a, p) => (!a || p.score > a.score ? p : a), null);
      return { name, count: points.length, weight: top?.weight ?? 0, reps: top?.reps ?? 0 };
    })
    .filter(l => l.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  return { count: own.length, lifts };
};

export type ReviewStatus = 'progress' | 'stalled' | 'down' | 'skipped';
export interface ReviewItem {
  typeId: string;
  exercise: Exercise;
  status: ReviewStatus;
  detail: string;
  /** Meilleure série d'avant → des 2 dernières séances (absent pour un exercice sauté). */
  change?: { from: string; to: string; percent: number };
}

export const MIN_SESSIONS = 3;

/**
 * Tendance de chaque exercice : souvent sauté, sinon (dès 3 séances comparables) les 2 dernières
 * face à celles d'avant : au-dessus = progresse, 3 % en dessous = baisse, sinon stagne.
 */
export const programTrends = (program: Program, types: WorkoutType[], sessions: SessionLog[]): ReviewItem[] => {
  const own = sessionsOf(program, types, sessions).filter(s => !s.isDeload);
  return types
    .filter(t => t.programId === program.id)
    .flatMap(type => {
      const ofType = own.filter(s => s.workoutTypeId === type.id);
      return type.exercises.flatMap((exercise): ReviewItem[] => {
        const points = ofType.map(s => best(s, exercise.name)).filter(Boolean) as { score: number; weight: number; reps: number }[];
        const item = (status: ReviewStatus, detail: string, change?: ReviewItem['change']) => [{ typeId: type.id, exercise, status, detail, change }];
        if (ofType.length >= MIN_SESSIONS && points.length < ofType.length / 2) return item('skipped', `fait ${points.length} fois sur ${ofType.length}`);
        if (exercise.timed || points.length < MIN_SESSIONS) return [];
        const top = (list: typeof points) => list.reduce((x, y) => (y.score > x.score ? y : x));
        const recent = top(points.slice(-2));
        const before = top(points.slice(0, -2));
        const change = { from: label(before), to: label(recent), percent: Math.round((recent.score / before.score - 1) * 100) };
        const detail = `sur ${points.length} séances`;
        if (recent.score > before.score * 1.01) return item('progress', detail, change);
        return item(recent.score < before.score * 0.97 ? 'down' : 'stalled', detail, change);
      });
    });
};

/** Seulement ce qui est à revoir (parcours « Nouveau programme »). */
export const reviewProgram = (program: Program, types: WorkoutType[], sessions: SessionLog[]) =>
  programTrends(program, types, sessions).filter(i => i.status !== 'progress');

/** Nouvelle zone de répétitions proposée quand ça stagne : 9 et plus → 8, 7-8 → 6, 6 et moins → 8. */
export const suggestReps = (reps: number) => (reps >= 9 ? 8 : reps >= 7 ? 6 : 8);
