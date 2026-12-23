import { describe, it, expect } from 'vitest';
import { suggestLoad, weightStep, downStep } from './suggestion';
import { Exercise, SessionLog } from './types';

const ex = (more: Partial<Exercise> = {}): Exercise => ({ id: 'a', name: 'Rowing barre', sets: 3, reps: 8, ...more });
type Opt = { rpe?: number; name?: string; deload?: boolean };
// Une séance = ses séries (poids, reps) ; le RPE est celui de l'exercice.
const session = (date: string, sets: [number, number][], { rpe, name = 'Rowing barre', deload = false }: Opt = {}): SessionLog => ({
  id: date, date, workoutTypeId: 't', workoutTypeName: 'T', startTime: 0, isDeload: deload,
  sets: sets.map(([weight, reps], i) => ({ exerciseId: 'a', exerciseName: name, setNumber: i + 1, reps, weight, completed: true })),
  exerciseDifficulty: rpe === undefined ? {} : { a: rpe },
});
const ask = (sessions: SessionLog[], more: Partial<Exercise> = {}, bodyWeight?: number) => suggestLoad(sessions, 't', ex(more), bodyWeight);

describe('paliers', () => {
  it('dépendent du matériel et de la charge', () => {
    expect([10, 77.5, 80, 100].map(w => weightStep(ex(), w))).toEqual([2.5, 2.5, 5, 5]);
    expect(weightStep(ex({ name: 'hiptrust', equipment: 'barre' }), 60)).toBe(5);
    expect(weightStep(ex({ name: 'Hip thrust', equipment: 'halteres' }), 24)).toBe(2);
    expect([20, 25].map(w => weightStep(ex({ equipment: 'machine' }), w))).toEqual([2.5, 5]);
    expect([10, 12].map(w => weightStep(ex({ equipment: 'halteres' }), w))).toEqual([1, 2]);
    expect(weightStep(ex({ name: 'Swing kettlebell' }), 16)).toBe(2);
    expect(weightStep(ex({ name: 'Tractions' }), 10)).toBe(1.25);
    expect(weightStep(ex({ equipment: 'elastique' }), 10)).toBeUndefined();
  });
  it('la baisse vaut environ 5 % arrondis au palier, au moins un palier', () => {
    expect([downStep(2.5, 65), downStep(2.5, 100), downStep(1, 6), downStep(5, 80)]).toEqual([2.5, 5, 1, 5]);
  });
});

describe('suggestLoad : hausse', () => {
  it('propose de monter quand la série la plus lourde atteint l’objectif avec un RPE de 8 ou moins', () => {
    expect(ask([session('2026-01-01', [[40, 8], [50, 8]], { rpe: 8 })])).toMatchObject({ kind: 'weight', delta: 2.5, from: 50 });
  });
  it('ne regarde que la série la plus lourde (pyramide)', () => {
    expect(ask([session('2026-01-01', [[60, 8], [70, 5]], { rpe: 7 })])).toBeUndefined();
    expect(ask([session('2026-01-01', [[60, 6], [70, 8]], { rpe: 7 })])).toMatchObject({ kind: 'weight', from: 70 });
  });
  it('rien sans RPE, avec un RPE de 9, sans historique, après un deload seul ou à vide', () => {
    expect(ask([session('2026-01-01', [[50, 8]])])).toBeUndefined();
    expect(ask([session('2026-01-01', [[50, 8]], { rpe: 9 })])).toBeUndefined();
    expect(ask([])).toBeUndefined();
    expect(ask([session('2026-01-01', [[50, 8]], { rpe: 6, deload: true })])).toBeUndefined();
    expect(ask([session('2026-01-01', [[0, 8]], { rpe: 6 })])).toBeUndefined();
  });
  it('propose une rep de plus quand le palier dépasse 10 % de la charge', () => {
    expect(ask([session('2026-01-01', [[20, 8]], { rpe: 6 })])).toMatchObject({ kind: 'reps' });
    expect(ask([session('2026-01-01', [[5, 8]], { rpe: 6, name: 'Dips' })], { name: 'Dips' }, 70)).toMatchObject({ kind: 'weight', delta: 1.25 });
    expect(ask([session('2026-01-01', [[0, 8]], { rpe: 6, name: 'Dips' })], { name: 'Dips' }, 70)).toBeUndefined();
  });
});

describe('suggestLoad : charges lourdes', () => {
  it('propose 5 kg de plus au hip thrust et à partir de 80 kg', () => {
    expect(ask([session('2026-01-01', [[60, 8]], { rpe: 7, name: 'Hip thrust' })], { name: 'Hip thrust' })).toMatchObject({ kind: 'weight', delta: 5, from: 60 });
    expect(ask([session('2026-01-01', [[100, 8]], { rpe: 7 })])).toMatchObject({ kind: 'weight', delta: 5, from: 100 });
  });
});

describe('suggestLoad : bloqué', () => {
  it('propose de baisser les reps du programme, avec la baisse de charge en second choix', () => {
    const past = [session('2026-01-01', [[50, 6]]), session('2026-01-08', [[50, 7]])];
    expect(ask(past)).toMatchObject({ kind: 'adapt', reps: 7, delta: -2.5 });
  });
  it('une seule séance sous l’objectif ne suffit pas', () => {
    expect(ask([session('2026-01-01', [[50, 8]]), session('2026-01-08', [[50, 6]])])).toBeUndefined();
  });
  it('pas de conseil si la charge a monté entre les deux séances', () => {
    expect(ask([session('2026-01-01', [[40, 6]]), session('2026-01-08', [[50, 6]])])).toBeUndefined();
  });
  it('le programme déjà baissé ne compte plus comme un échec', () => {
    expect(ask([session('2026-01-01', [[50, 6]]), session('2026-01-08', [[50, 6]])], { reps: 6 })).toBeUndefined();
  });
});

describe('suggestLoad : exclusions', () => {
  it('laisse les méthodes, les max de reps et les exercices au temps', () => {
    const past = [session('2026-01-01', [[50, 8]], { rpe: 6 })];
    expect(ask(past, { amrap: true })).toBeUndefined();
    expect(ask(past, { timed: true })).toBeUndefined();
    expect(ask(past, { method: { type: 'emom', trainingMax: 50 } })).toBeUndefined();
  });
});
