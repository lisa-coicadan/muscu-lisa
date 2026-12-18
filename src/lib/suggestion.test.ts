import { describe, it, expect } from 'vitest';
import { suggestLoad, weightStep } from './suggestion';
import { Exercise, SessionLog } from './types';

const ex = (more: Partial<Exercise> = {}): Exercise => ({ id: 'a', name: 'Rowing barre', sets: 2, reps: 8, ...more });
const session = (date: string, reps: number[], { weight = 50, rpe, name = 'Rowing barre', deload = false }: { weight?: number; rpe?: number; name?: string; deload?: boolean } = {}): SessionLog => ({
  id: date, date, workoutTypeId: 't', workoutTypeName: 'T', startTime: 0, isDeload: deload,
  sets: reps.map((r, i) => ({ exerciseId: 'a', exerciseName: name, setNumber: i + 1, reps: r, weight, completed: true })),
  plan: [{ exerciseId: 'a', name, reps: [8, 8] }],
  exerciseDifficulty: rpe === undefined ? {} : { a: rpe },
});
const ask = (sessions: SessionLog[], more: Partial<Exercise> = {}, bodyWeight?: number) => suggestLoad(sessions, 't', ex(more), bodyWeight);

describe('weightStep', () => {
  it('dépend du matériel et de la charge', () => {
    expect([10, 100].map(w => weightStep(ex(), w))).toEqual([2.5, 2.5]);
    expect([20, 25].map(w => weightStep(ex({ equipment: 'machine' }), w))).toEqual([2.5, 5]);
    expect([10, 12].map(w => weightStep(ex({ equipment: 'halteres' }), w))).toEqual([1, 2]);
    expect(weightStep(ex({ name: 'Swing kettlebell' }), 16)).toBe(2);
    expect(weightStep(ex({ name: 'Tractions' }), 10)).toBe(1.25);
    expect(weightStep(ex({ equipment: 'elastique' }), 10)).toBeUndefined();
  });
});

describe('suggestLoad', () => {
  it('monte d’un palier quand tout est réussi avec un RPE de 7 ou moins', () => {
    expect(ask([session('2026-01-01', [8, 8], { rpe: 7 })])).toMatchObject({ kind: 'weight', delta: 2.5, reason: 'Tout réussi, RPE 7 : +2,5\u00a0kg\u00a0?' });
  });
  it('ne propose rien sans RPE, avec un RPE élevé, sans historique ou après un deload seul', () => {
    expect(ask([session('2026-01-01', [8, 8])])).toBeUndefined();
    expect(ask([session('2026-01-01', [8, 8], { rpe: 8 })])).toBeUndefined();
    expect(ask([])).toBeUndefined();
    expect(ask([session('2026-01-01', [8, 8], { rpe: 6, deload: true })])).toBeUndefined();
  });
  it('propose une rep de plus quand le palier dépasse 10 % de la charge', () => {
    expect(ask([session('2026-01-01', [8, 8], { rpe: 6, weight: 20 })])).toMatchObject({ kind: 'reps' });
    const dips = [session('2026-01-01', [8, 8], { rpe: 6, weight: 5, name: 'Dips' })];
    expect(ask(dips, { name: 'Dips' }, 70)).toMatchObject({ kind: 'weight', delta: 1.25 });
  });
  it('ne baisse qu’après deux séances de suite avec une série ratée', () => {
    const miss = session('2026-01-08', [8, 6]);
    expect(ask([session('2026-01-01', [8, 8]), miss])).toBeUndefined();
    expect(ask([session('2026-01-01', [7, 8]), miss])).toMatchObject({ kind: 'weight', delta: -2.5 });
  });
  it('propose d’adapter le programme quand toutes les séries sont sous la cible deux fois', () => {
    const past = [session('2026-01-01', [6, 6]), session('2026-01-08', [6, 7])];
    expect(ask(past)).toMatchObject({ kind: 'adapt', reps: 6, delta: -2.5 });
    // Programme passé à 6 : ces séances ne comptent plus comme des échecs.
    expect(ask(past, { reps: 6 })).toBeUndefined();
  });
  it('laisse les méthodes, les max de reps et les exercices au temps', () => {
    const past = [session('2026-01-01', [8, 8], { rpe: 6 })];
    expect(ask(past, { amrap: true })).toBeUndefined();
    expect(ask(past, { timed: true })).toBeUndefined();
    expect(ask(past, { method: { type: 'emom', trainingMax: 50 } })).toBeUndefined();
  });
});
