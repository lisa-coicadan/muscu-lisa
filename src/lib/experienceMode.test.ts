import { describe, it, expect } from 'vitest';
import { isSimpleMode, stripMethods, disableMethods, restoreMethods } from './experienceMode';
import type { Exercise, WorkoutType, ExerciseMethod } from './types';

describe('isSimpleMode', () => {
  it('vaut Complet quand le champ est absent (comptes existants)', () => {
    expect(isSimpleMode({})).toBe(false);
    expect(isSimpleMode(undefined)).toBe(false);
    expect(isSimpleMode(null)).toBe(false);
  });
  it('vaut Complet pour "complete" et Simple pour "simple"', () => {
    expect(isSimpleMode({ experienceMode: 'complete' })).toBe(false);
    expect(isSimpleMode({ experienceMode: 'simple' })).toBe(true);
  });
});

describe('stripMethods', () => {
  it('retire la méthode des exercices et garde le reste', () => {
    const ex = (over: Partial<Exercise>): Exercise => ({ id: 'e', name: 'Squat', sets: 3, reps: 5, ...over });
    const type = { id: 't', exercises: [ex({ method: { type: '531', trainingMax: 100 } as Exercise['method'] }), ex({ id: 'f', name: 'Curl' })] };
    const out = stripMethods(type);
    expect(out.exercises[0].method).toBeUndefined();
    expect(out.exercises[0].name).toBe('Squat');
    expect(out.exercises[1].name).toBe('Curl');
  });
});

describe('disableMethods / restoreMethods', () => {
  const m531 = { type: '531', trainingMax: 100, currentWeek: 2 } as ExerciseMethod;
  const mEmom = { type: 'emom', trainingMax: 60 } as ExerciseMethod;
  const types = (): WorkoutType[] => [{
    id: 't', name: 'Jambes', color: '0 0% 0%',
    exercises: [
      { id: 'a', name: 'Squat', sets: 3, reps: 5, method: m531 },
      { id: 'b', name: 'Presse', sets: 3, reps: 10, method: mEmom },
      { id: 'c', name: 'Mollets', sets: 3, reps: 15 },
    ],
  }] as WorkoutType[];

  it('met tous les exercices « sans méthode » et garde les méthodes de côté', () => {
    const { workoutTypes, backup } = disableMethods(types());
    expect(workoutTypes[0].exercises.every(e => e.method === undefined)).toBe(true);
    expect(backup).toEqual({ a: m531, b: mEmom });
  });

  it('ne touche à rien d\'autre que la méthode', () => {
    const { workoutTypes } = disableMethods(types());
    expect(workoutTypes[0].exercises.map(e => [e.id, e.name, e.sets, e.reps])).toEqual([['a', 'Squat', 3, 5], ['b', 'Presse', 3, 10], ['c', 'Mollets', 3, 15]]);
  });

  it('garde un backup déjà présent quand rien de nouveau n\'est retiré', () => {
    const first = disableMethods(types());
    const again = disableMethods(first.workoutTypes, first.backup);
    expect(again.backup).toEqual({ a: m531, b: mEmom });
  });

  it('repasser en Complet remet exactement les méthodes (Training Max et semaine comprises)', () => {
    const { workoutTypes, backup } = disableMethods(types());
    const back = restoreMethods(workoutTypes, backup);
    expect(back[0].exercises[0].method).toEqual(m531);
    expect(back[0].exercises[1].method).toEqual(mEmom);
    expect(back[0].exercises[2].method).toBeUndefined();
  });

  it('n\'écrase pas une méthode choisie depuis et ignore les exercices disparus', () => {
    const chosen = { type: 'cluster', trainingMax: 80 } as ExerciseMethod;
    const t = types();
    t[0].exercises = t[0].exercises.filter(e => e.id !== 'b').map(e => e.id === 'a' ? { ...e, method: chosen } : e);
    const back = restoreMethods(t, { a: m531, b: mEmom });
    expect(back[0].exercises.find(e => e.id === 'a')!.method).toEqual(chosen);
    expect(back[0].exercises.some(e => e.id === 'b')).toBe(false);
  });
});
