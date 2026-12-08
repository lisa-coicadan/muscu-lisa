import { describe, it, expect } from 'vitest';
import { programDates, programCycles, programSummary, programTrends, reviewProgram, suggestReps } from './programReview';
import type { SessionLog, WorkoutType } from './types';

const program = { id: 'p1', name: 'PPL' };
const types: WorkoutType[] = [{ id: 'a', name: 'Push', color: '0 0% 0%', programId: 'p1', exercises: [
  { id: 'e1', name: 'Couché', sets: 3, reps: 8 }, { id: 'e2', name: 'Écarté', sets: 3, reps: 12 },
  { id: 'e3', name: 'Militaire', sets: 3, reps: 8 }, { id: 'e4', name: 'Triceps', sets: 3, reps: 10 },
] }];
const set = (exerciseName: string, weight: number) => ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 8, weight, completed: true });
const sessions = [40, 42, 44, 46, 48].map((w, i) => ({
  id: `s${i}`, date: `2026-0${i + 1}-01`, workoutTypeId: 'a', workoutTypeName: 'Push', startTime: 0,
  sets: [set('Couché', w), set('Militaire', 30), set('Triceps', 30 - i), ...(i === 0 ? [set('Écarté', 10)] : [])],
})) as unknown as SessionLog[];

describe('programReview', () => {
  it('déduit les dates des séances et garde les dates enregistrées', () => {
    expect(programDates(program, types, sessions)).toEqual({ start: '2026-01-01', end: '2026-05-01' });
    expect(programDates({ ...program, startedAt: '2025-12-01' }, types, sessions).start).toBe('2025-12-01');
  });
  it('ne signale que ce qui stagne, baisse ou est sauté', () => {
    expect(reviewProgram(program, types, sessions).map(i => [i.exercise.name, i.status])).toEqual([
      ['Écarté', 'skipped'], ['Militaire', 'stalled'], ['Triceps', 'down'],
    ]);
  });
  it('montre aussi ce qui progresse, dès 3 séances', () => {
    expect(programTrends(program, types, sessions.slice(0, 3)).find(i => i.exercise.name === 'Couché')?.status).toBe('progress');
    expect(programTrends(program, types, sessions.slice(0, 2))).toEqual([]);
  });
  it('de 3 à 5 séances : dernière face à la moyenne d’avant', () => {
    const couche = programTrends(program, types, sessions).find(i => i.exercise.name === 'Couché')!;
    expect(couche).toMatchObject({ status: 'progress', detail: '5 séances', change: { from: '42,5 kg × 8', to: '48 kg × 8', percent: 12 } });
  });
  it('dès 6 séances : moyenne des 3 dernières face aux 3 précédentes', () => {
    const six = [100, 100, 100, 101, 101, 101].map((w, i) => ({ ...sessions[0], id: `n${i}`, date: `2026-06-0${i + 1}`, sets: [set('Couché', w)] })) as unknown as SessionLog[];
    expect(programTrends(program, types, six).find(i => i.exercise.name === 'Couché')).toMatchObject({ status: 'stalled', change: { percent: 1 } });
  });
  it('ne compare pas deux matériels différents', () => {
    const mixed = sessions.map((s, i) => ({ ...s, sets: s.sets.map(x => ({ ...x, equipment: i < 3 ? 'barre' : 'halteres' })) })) as unknown as SessionLog[];
    expect(programTrends(program, types, mixed).find(i => i.exercise.name === 'Couché')).toBeUndefined();
  });
  it('un exercice écrit de deux façons n’apparaît qu’une fois', () => {
    const twice = sessions.map((s, i) => (i % 2 ? { ...s, sets: s.sets.map(x => ({ ...x, exerciseName: `${x.exerciseName.toUpperCase()} ` })) } : s));
    const names = programSummary(program, types, twice).lifts.map(l => l.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });
  it('résume les charges', () => {
    expect(programSummary(program, types, sessions).lifts[0]).toMatchObject({ name: 'Couché', weight: 48, reps: 8 });
  });
  it('compte un cycle quand toutes les séances du programme sont passées', () => {
    const two: WorkoutType[] = [...types, { ...types[0], id: 'b', name: 'Pull' }];
    const done = ['a', 'b', 'a', 'a', 'b', 'a'].map((id, i) => ({ ...sessions[0], id: `c${i}`, date: `2026-07-0${i + 1}`, workoutTypeId: id }));
    expect(programCycles(program, two, done)).toBe(2);
  });
  it('propose les répétitions', () => {
    expect([12, 10, 8, 6, 5].map(suggestReps)).toEqual([8, 8, 6, 8, 8]);
  });
});
