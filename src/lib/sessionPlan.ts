// « Prévu / réalisé » d'une séance. La photo du prévu est prise au démarrage ; une séance qui
// n'en a pas (enregistrée avant) est comparée au programme tel qu'il est dans les Réglages,
// à l'affichage seulement : rien n'est écrit dans l'historique.
import type { Exercise, PlannedExercise, SessionLog, SetLog, WorkoutType } from './types';
import { getWeekSets } from './531';
import { getClusterConfig } from './cluster';
import { getEmomConfig } from './emom';
import { foldAccents, splitEquipmentVariant } from './exerciseNormalize';

const isWorkingSet = (s: SetLog) => !s.isWarmup && !s.dropSetStage;

export function buildSessionPlan(sets: SetLog[]): PlannedExercise[] {
  const byId = new Map<string, PlannedExercise>();
  sets.filter(isWorkingSet).forEach(s => {
    if (!byId.has(s.exerciseId)) byId.set(s.exerciseId, { exerciseId: s.exerciseId, name: s.exerciseName, reps: [] });
    // AMRAP et exercices au temps n'ont pas de nombre de répétitions visé.
    byId.get(s.exerciseId)!.reps.push(s.amrap || s.timed || s.reps <= 0 ? null : s.reps);
  });
  return [...byId.values()];
}

function plannedReps(ex: Exercise, done: SetLog[]): (number | null)[] {
  // « Normal » choisi pour cette séance : la méthode des Réglages ne s'applique pas.
  const method = done.length && done.every(s => s.methodUsed === 'none') ? undefined : ex.method;
  if (method?.type === '531') {
    return getWeekSets(method.trainingMax, method.currentWeek).map(s => (s.reps.includes('+') ? null : parseInt(s.reps) || 1));
  }
  if (method?.type === 'cluster') {
    const { numSeries, miniSeries } = getClusterConfig(method);
    return Array.from({ length: numSeries }, () => miniSeries.map(m => m.reps)).flat();
  }
  if (method?.type === 'emom') {
    const { durationMinutes, repsPerMinute } = getEmomConfig(method);
    return Array<number>(durationMinutes).fill(repsPerMinute);
  }
  return Array<number | null>(ex.sets).fill(ex.amrap || ex.timed || ex.reps <= 0 ? null : ex.reps);
}

export function planFromProgram(session: Pick<SessionLog, 'workoutTypeId' | 'sets'>, workoutTypes: WorkoutType[]): PlannedExercise[] | undefined {
  const type = workoutTypes.find(t => t.id === session.workoutTypeId);
  // Aucun exercice en commun : la séance des Réglages n'a plus rien à voir, on ne compare pas.
  if (!type?.exercises.some(ex => session.sets.some(s => s.exerciseId === ex.id))) return undefined;
  return type.exercises.map(ex => ({
    exerciseId: ex.id, name: ex.name, reps: plannedReps(ex, session.sets.filter(s => s.exerciseId === ex.id)),
  }));
}

// Changement de méthode en séance : le prévu de CET exercice devient les nouvelles séries.
export function replanExercise(plan: PlannedExercise[] | undefined, exerciseId: string, freshSets: SetLog[]) {
  const fresh = buildSessionPlan(freshSets)[0];
  if (!plan || !fresh) return plan;
  return plan.map(p => (p.exerciseId === exerciseId ? { ...fresh, name: p.name } : p));
}

const movement = (name: string) => foldAccents(splitEquipmentVariant(name).base);

// Choisir l'une des deux options d'un « Hack squat ou leg press » n'est pas un remplacement.
const sameMovement = (planned: string, done: string) =>
  [planned, ...planned.split(/\s+ou\s+/i)].some(option => movement(option) === movement(done));

// « fait » = toutes les séries prévues validées (une tentative ratée a été tentée : elle compte).
export type ExerciseStatus = 'done' | 'partial' | 'replaced' | 'skipped';

export type PlanComparison = {
  setsPlanned: number;
  setsDone: number;
  exercises: { name: string; status: ExerciseStatus; replacedBy?: string }[];
  repsPlanned: number;
  repsDone: number;
};

export function comparePlan(session: Pick<SessionLog, 'plan' | 'sets'>): PlanComparison | null {
  if (!session.plan?.length) return null;
  const result: PlanComparison = { setsPlanned: 0, setsDone: 0, exercises: [], repsPlanned: 0, repsDone: 0 };
  session.plan.forEach(planned => {
    const done = session.sets.filter(s => s.exerciseId === planned.exerciseId && isWorkingSet(s) && s.completed);
    result.setsPlanned += planned.reps.length;
    // Plafonné au prévu : une série en plus ici ne rattrape pas un exercice sauté ailleurs.
    result.setsDone += Math.min(done.length, planned.reps.length);

    const other = done.find(s => !sameMovement(planned.name, s.exerciseName));
    result.exercises.push({
      name: planned.name,
      status: done.length === 0 ? 'skipped' : other ? 'replaced' : done.length < planned.reps.length ? 'partial' : 'done',
      replacedBy: other?.exerciseName,
    });

    const target = planned.reps.reduce<number>((a, r) => a + (r ?? 0), 0);
    if (target > 0) {
      result.repsPlanned += target;
      result.repsDone += Math.min(target, done.filter(s => !s.amrap && !s.timed).reduce((a, s) => a + s.reps, 0));
    }
  });
  return result;
}
