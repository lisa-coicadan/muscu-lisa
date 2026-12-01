import { roundWeightSmart } from './weightRounding';
import { normalizeExerciseName } from './exerciseNormalize';
import { Exercise, FiveThreeOneMethod, SetLog, WorkoutType } from './types';

export interface FiveThreeOneSet {
  percentage: number;
  reps: string;
  weight: number;
}

const WEEK_SCHEMES: { percentage: number; reps: string }[][] = [
  // Week 1: 5s
  [
    { percentage: 0.65, reps: '5' },
    { percentage: 0.75, reps: '5' },
    { percentage: 0.85, reps: '5+' },
  ],
  // Week 2: 3s
  [
    { percentage: 0.70, reps: '3' },
    { percentage: 0.80, reps: '3' },
    { percentage: 0.90, reps: '3+' },
  ],
  // Week 3: 5/3/1
  [
    { percentage: 0.75, reps: '5' },
    { percentage: 0.85, reps: '3' },
    { percentage: 0.95, reps: '1+' },
  ],
  // Week 4: Deload
  [
    { percentage: 0.40, reps: '5' },
    { percentage: 0.50, reps: '5' },
    { percentage: 0.60, reps: '5' },
  ],
];

export function getWeekSets(trainingMax: number, week: number): FiveThreeOneSet[] {
  const scheme = WEEK_SCHEMES[week - 1] || WEEK_SCHEMES[0];
  return scheme.map(s => ({
    ...s,
    weight: roundWeightSmart(trainingMax * s.percentage),
  }));
}

export function getWeekLabel(week: number): string {
  const labels = ['Semaine 1 — 5 reps', 'Semaine 2 — 3 reps', 'Semaine 3 — 5/3/1', 'Semaine 4 — Deload'];
  return labels[week - 1] || labels[0];
}

export interface FiveThreeOneWeekState {
  currentWeek: number;
  currentCycle: number;
  deloadResumeWeek?: number;
  skipNextDeload?: boolean;
}

export interface FiveThreeOneWeekAdvance extends FiveThreeOneWeekState {
  // True when this advance represents a natural (or skip-forced) cycle end — the caller
  // uses this to decide whether to bump the exercise's own Training Max.
  cycleAdvanced: boolean;
}

// Computes the next week/cycle after completing a session for one 5/3/1 movement. Chaque
// mouvement suit sa propre semaine (voir advanceFiveThreeOne).
export function computeNextFiveThreeOneWeekState(m: FiveThreeOneWeekState): FiveThreeOneWeekAdvance {
  if (m.deloadResumeWeek) {
    // Just completed a forced (off-cycle) deload week — resume where we left off instead
    // of treating it as a cycle-end, and remember to skip the next natural deload so two
    // deloads don't land close together.
    return { currentWeek: m.deloadResumeWeek, currentCycle: m.currentCycle, skipNextDeload: true, cycleAdvanced: false };
  }
  if (m.currentWeek === 3 && m.skipNextDeload) {
    // The next natural deload (week 4) is being skipped — jump straight into a new cycle,
    // as if week 4 had been completed.
    return { currentWeek: 1, currentCycle: m.currentCycle + 1, skipNextDeload: false, cycleAdvanced: true };
  }
  if (m.currentWeek < 4) {
    // skipNextDeload (if set while not yet at week 3) must carry through untouched —
    // otherwise it'd be silently dropped before it ever gets to fire.
    return { currentWeek: m.currentWeek + 1, currentCycle: m.currentCycle, skipNextDeload: m.skipNextDeload, cycleAdvanced: false };
  }
  return { currentWeek: 1, currentCycle: m.currentCycle + 1, cycleAdvanced: true };
}

// Le même mouvement placé dans deux séances (même nom, même matériel) n'en fait qu'un ;
// sans matériel précisé, c'est la barre.
export function fiveThreeOneMovementKey(ex: Pick<Exercise, 'name' | 'equipment' | 'unilateral'>): string {
  const equipment = ex.equipment && ex.equipment !== 'barre' ? ex.equipment : '';
  return [normalizeExerciseName(ex.name).toLowerCase(), equipment, ex.unilateral ? 'unilatéral' : ''].join('|');
}

// Un mouvement est « fait » quand toutes ses séries de travail sont validées, réussies ou en
// échec. Les échauffements ne comptent pas, un test 1RM non plus.
export function isFiveThreeOneDone(sets: SetLog[], exerciseId: string): boolean {
  const work = sets.filter(s => s.exerciseId === exerciseId && !s.isWarmup && !s.isTestMax);
  return work.length > 0 && work.every(s => s.completed);
}

// Après une séance : seuls les mouvements faits (`doneExerciseIds`) avancent d'une semaine,
// chacun selon son propre état et avec son propre Training Max. Pendant un deload en attente
// (`forcedDeload`), leur séance compte comme semaine 4 puis ils reprennent leur semaine.
export function advanceFiveThreeOne(workoutTypes: WorkoutType[], doneExerciseIds: string[], forcedDeload: boolean): WorkoutType[] {
  const steps = new Map<string, { from: FiveThreeOneMethod; next: FiveThreeOneWeekAdvance }>();
  workoutTypes.flatMap(t => t.exercises).forEach(ex => {
    if (ex.method?.type !== '531' || !doneExerciseIds.includes(ex.id)) return;
    const from = ex.method;
    const state = forcedDeload && from.currentWeek !== 4
      ? { currentWeek: 4, currentCycle: from.currentCycle, deloadResumeWeek: from.currentWeek }
      : from;
    steps.set(fiveThreeOneMovementKey(ex), { from, next: computeNextFiveThreeOneWeekState(state) });
  });
  return workoutTypes.map(t => ({
    ...t,
    exercises: t.exercises.map(ex => {
      if (ex.method?.type !== '531') return ex;
      const m = ex.method;
      const step = steps.get(fiveThreeOneMovementKey(ex));
      // Le même mouvement réglé ailleurs sur une autre semaine garde la sienne.
      if (!step || m.currentWeek !== step.from.currentWeek || m.currentCycle !== step.from.currentCycle) return ex;
      const { next } = step;
      return {
        ...ex,
        method: {
          ...m,
          currentWeek: next.currentWeek,
          currentCycle: next.currentCycle,
          deloadResumeWeek: next.deloadResumeWeek,
          skipNextDeload: next.skipNextDeload,
          trainingMax: next.cycleAdvanced ? m.trainingMax + (m.increment ?? 2.5) : m.trainingMax,
        },
      };
    }),
  }));
}

// Correction manuelle depuis les Réglages : ne touche que ce mouvement. Le Training Max ne
// change pas, et un deload forcé en cours de route est oublié, la correction primant.
export function setFiveThreeOneWeek(
  workoutTypes: WorkoutType[], movement: Pick<Exercise, 'name' | 'equipment' | 'unilateral'>,
  currentWeek: number, currentCycle: number,
): WorkoutType[] {
  const key = fiveThreeOneMovementKey(movement);
  return workoutTypes.map(t => ({
    ...t,
    exercises: t.exercises.map(ex => (
      ex.method?.type === '531' && fiveThreeOneMovementKey(ex) === key
        ? { ...ex, method: { ...ex.method, currentWeek, currentCycle, deloadResumeWeek: undefined, skipNextDeload: undefined } }
        : ex
    )),
  }));
}

