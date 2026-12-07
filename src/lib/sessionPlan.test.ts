import { describe, it, expect } from 'vitest';
import type { SetLog } from './types';
import { buildSessionPlan, comparePlan, replanExercise, planFromProgram } from './sessionPlan';

const set = (exerciseId: string, exerciseName: string, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId, exerciseName, setNumber: 1, reps: 5, weight: 50, completed: false, ...extra });

const done = (s: SetLog, extra: Partial<SetLog> = {}): SetLog => ({ ...s, completed: true, ...extra });

describe('photo du prévu', () => {
  it('ignore échauffements et drop sets, et n\'invente pas de cible AMRAP', () => {
    const plan = buildSessionPlan([
      set('a', 'Squat', { isWarmup: true }),
      set('a', 'Squat'),
      set('a', 'Squat', { dropSetStage: 1 }),
      set('a', 'Squat', { amrap: true, reps: 0 }),
    ]);
    expect(plan).toEqual([{ exerciseId: 'a', name: 'Squat', reps: [5, null] }]);
  });

  it('suit un changement de méthode en séance pour le seul exercice concerné', () => {
    const plan = buildSessionPlan([set('a', 'Squat'), set('b', 'Dips')]);
    const next = replanExercise(plan, 'a', [set('a', 'Squat', { reps: 2 }), set('a', 'Squat', { reps: 2 })])!;
    expect(next.map(p => p.reps)).toEqual([[2, 2], [5]]);
  });
});

describe('prévu contre réalisé', () => {
  const start = [set('a', 'Squat'), set('a', 'Squat'), set('b', 'Dips'), set('c', 'Hack squat ou leg press')];

  it('rend null pour une séance sans photo : rien n\'est deviné', () => {
    expect(comparePlan({ sets: [done(start[0])] })).toBeNull();
  });

  it('distingue fait, remplacé et sauté', () => {
    const result = comparePlan({
      plan: buildSessionPlan(start),
      sets: [
        done(start[0]), done(start[1], { reps: 3 }),
        done(start[2], { exerciseName: 'Pompes' }),
        // 'c' retiré de la séance
        done(set('temp-1', 'Curl')), // ajout : hors comparaison
      ],
    })!;
    expect(result.exercises.map(e => e.status)).toEqual(['done', 'replaced', 'skipped']);
    expect(result.exercises[1].replacedBy).toBe('Pompes');
    expect([result.setsDone, result.setsPlanned]).toEqual([3, 4]);
    expect([result.repsDone, result.repsPlanned]).toEqual([13, 20]);
  });

  it('ne compte comme remplacement ni un choix « A ou B » ni un autre matériel', () => {
    const plan = buildSessionPlan([set('c', 'Hack squat ou leg press'), set('d', 'Développé couché')]);
    const result = comparePlan({ plan, sets: [done(set('c', 'Leg press')), done(set('d', 'Développé couché haltères'))] })!;
    expect(result.exercises.map(e => e.status)).toEqual(['done', 'done']);
  });

  it('dit « partiel » quand il manque des séries ; une tentative ratée compte', () => {
    const plan = buildSessionPlan([set('a', 'Squat'), set('a', 'Squat')]);
    expect(comparePlan({ plan, sets: [done(set('a', 'Squat'))] })!.exercises[0].status).toBe('partial');
    expect(comparePlan({ plan, sets: [done(set('a', 'Squat')), done(set('a', 'Squat'), { failed: true })] })!.exercises[0].status).toBe('done');
  });
});

describe('Séance sans photo du prévu : le programme des Réglages sert de référence', () => {
  const types = [{ id: 't', name: 'Jambes', color: '', exercises: [{ id: 'a', name: 'Squat', sets: 3, reps: 5 }, { id: 'b', name: 'Fentes', sets: 2, reps: 10 }] }];
  const set = { exerciseId: 'a', exerciseName: 'Squat', setNumber: 1, reps: 5, weight: 50, completed: true };

  it('compte les séries et répétitions prévues du programme', () => {
    const session = { workoutTypeId: 't', sets: [set] };
    expect(comparePlan({ sets: session.sets, plan: planFromProgram(session, types) })).toMatchObject({ setsPlanned: 5, setsDone: 1, repsPlanned: 35, repsDone: 5 });
  });

  it('ne compare rien si la séance a disparu ou n\'a plus aucun exercice commun', () => {
    expect(planFromProgram({ workoutTypeId: 'x', sets: [set] }, types)).toBeUndefined();
    expect(planFromProgram({ workoutTypeId: 't', sets: [{ ...set, exerciseId: 'z' }] }, types)).toBeUndefined();
  });
});
