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
  const names = [...new Set(own.flatMap(s => s.sets.map(set => set.exerciseName)))];
  const lifts = names
    .map(name => {
      const points = own.map(s => best(s, name)).filter(p => p && p.weight > 0);
      return { name, count: points.length, first: points[0]?.weight ?? 0, last: points.at(-1)?.weight ?? 0 };
    })
    .filter(l => l.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  return { count: own.length, lifts };
};

export type ReviewStatus = 'stalled' | 'down' | 'skipped';
export interface ReviewItem {
  typeId: string;
  exercise: Exercise;
  status: ReviewStatus;
  detail: string;
}

/** Seuls les exercices à revoir : souvent sautés, en baisse ou qui stagnent. */
export const reviewProgram = (program: Program, types: WorkoutType[], sessions: SessionLog[]): ReviewItem[] => {
  const own = sessionsOf(program, types, sessions).filter(s => !s.isDeload);
  return types
    .filter(t => t.programId === program.id)
    .flatMap(type => {
      const ofType = own.filter(s => s.workoutTypeId === type.id);
      return type.exercises.flatMap((exercise): ReviewItem[] => {
        const points = ofType.map(s => best(s, exercise.name)).filter(Boolean) as { score: number }[];
        const item = (status: ReviewStatus, detail: string) => [{ typeId: type.id, exercise, status, detail }];
        if (ofType.length >= 3 && points.length < ofType.length / 2) return item('skipped', `fait ${points.length} fois sur ${ofType.length}`);
        if (exercise.timed || points.length < 3) return [];
        const [a, b, c] = points.slice(-3).map(p => p.score);
        if (c < b && b < a) return item('down', '3 séances de suite');
        if (points.length >= 5) {
          const before = Math.max(...points.slice(0, -4).map(p => p.score));
          if (Math.max(...points.slice(-4).map(p => p.score)) <= before) return item('stalled', 'pas de progrès sur 4 séances');
        }
        return [];
      });
    });
};

/** Nouvelle zone de répétitions proposée quand ça stagne : 9 et plus → 8, 7-8 → 6, 6 et moins → 8. */
export const suggestReps = (reps: number) => (reps >= 9 ? 8 : reps >= 7 ? 6 : 8);
