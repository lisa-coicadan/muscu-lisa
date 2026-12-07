// « Prévu / réalisé » d'une séance. La photo du prévu est prise au démarrage ; une séance qui
// n'en a pas (enregistrée avant) n'est jamais reconstituée.
import type { PlannedExercise, SessionLog, SetLog } from './types';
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
