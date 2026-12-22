import { resolveSetVariant } from './exerciseNormalize';
import { roundWeightSmart } from './weightRounding';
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
  const done = session.sets.filter(s => norm(s.exerciseName) === norm(name) && s.completed && !s.isWarmup && !s.otherMachine && !s.failed);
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

/** Tours complets : un cycle se termine quand chaque séance du programme a été faite. */
export const programCycles = (program: Program, types: WorkoutType[], sessions: SessionLog[]) => {
  const all = types.filter(t => t.programId === program.id);
  const shown = all.filter(t => !t.hidden);
  const ids = new Set((shown.length ? shown : all).map(t => t.id));
  const seen = new Set<string>();
  let cycles = 0;
  sessionsOf(program, types, sessions).forEach(s => {
    if (!ids.has(s.workoutTypeId)) return;
    seen.add(s.workoutTypeId);
    if (seen.size === ids.size) { cycles++; seen.clear(); }
  });
  return cycles;
};

export type ReviewStatus = 'progress' | 'stalled' | 'down' | 'skipped';
export interface ReviewItem {
  typeId: string;
  exercise: Exercise;
  status: ReviewStatus;
  detail: string;
  /** Charge × reps avant → récentes (reps si sans charge) ; absent pour un exercice sauté. */
  change?: { from: string; to: string; percent: number };
}

export const MIN_SESSIONS = 3;
const GROUP = 3;
const THRESHOLD = 2; // %, dans les deux sens

type Point = { score: number; weight: number; reps: number; key: string };

// Ne se comparent que des séries faites dans les mêmes conditions : matériel, un côté ou deux,
// méthode suivie, avec ou sans charge. Drop sets et tests de max restent à part.
const comparable = (session: SessionLog, name: string): Point[] => {
  const byKey = new Map<string, Point>();
  session.sets
    .filter(s => norm(s.exerciseName) === norm(name) && s.completed && !s.isWarmup && !s.otherMachine && !s.failed && !s.isTestMax && !s.dropSetStage && !s.timed)
    .forEach(s => {
      const variant = resolveSetVariant(s);
      const key = [variant.equipmentLabel ?? '', variant.unilateral, s.methodUsed ?? 'none', s.weight > 0].join('|');
      if (score(s) > (byKey.get(key)?.score ?? 0)) byKey.set(key, { key, score: score(s), weight: s.weight, reps: s.reps });
    });
  return [...byKey.values()];
};

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/**
 * Évolution de la meilleure série de chaque séance : dès 6 séances comparables, moyenne des 3
 * dernières face aux 3 précédentes ; de 3 à 5, dernière face à la moyenne d'avant.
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
        const points = perSession.flatMap(p => p.filter(x => x.key === key));
        if (points.length < MIN_SESSIONS) return [];
        const full = points.length >= GROUP * 2;
        const last = full ? points.slice(-GROUP) : points.slice(-1);
        const previous = full ? points.slice(-GROUP * 2, -GROUP) : points.slice(0, -1);
        const recent = mean(last.map(p => p.score));
        const before = mean(previous.map(p => p.score));
        const percent = Math.round((recent / before - 1) * 100);
        const weighted = key!.endsWith('true');
        // Charge × reps réellement faites ; une moyenne s'arrondit comme les charges des méthodes.
        const show = (list: Point[]) => {
          const reps = Math.round(mean(list.map(p => p.reps)));
          if (!weighted) return `${reps} ${reps === 1 ? 'rep' : 'reps'}`;
          const weight = list.length === 1 ? list[0].weight : roundWeightSmart(mean(list.map(p => p.weight)));
          return `${reps} × ${String(weight).replace('.', ',')} kg`;
        };
        const detail = `${points.length} séances`;
        const change = { from: show(previous), to: show(last), percent };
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
