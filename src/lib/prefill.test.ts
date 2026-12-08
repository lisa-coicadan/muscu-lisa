import { describe, it, expect } from 'vitest';
import { reweightExercise, setToCopy } from './prefill';
import { SetLog } from './types';

const set = (weight: number, more: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: 'a', exerciseName: 'A', setNumber: 1, reps: 10, weight, completed: false, ...more });

describe('setToCopy', () => {
  it('ignore les drop sets et les échauffements', () => {
    expect(setToCopy([set(20, { isWarmup: true }), set(50), set(42.5, { dropSetStage: 1 })])?.weight).toBe(50);
  });
  it('à défaut de série de travail, prend la dernière ligne', () => {
    expect(setToCopy([set(20, { isWarmup: true })])?.weight).toBe(20);
  });
});

describe('reweightExercise', () => {
  const weights = (sets: SetLog[]) => sets.map(s => s.weight);
  it('recalcule échauffements et drop sets depuis la nouvelle charge', () => {
    const sets = [set(0, { isWarmup: true }), set(0, { isWarmup: true }), set(80), set(68, { dropSetStage: 1 })];
    expect(weights(reweightExercise(sets, 'a', 40, { barbell: false }))).toEqual([18, 28, 40, 34]);
  });
  it('ne touche ni aux séries validées ni aux autres exercices', () => {
    const sets = [set(80, { completed: true }), set(67.5, { dropSetStage: 1 }), set(30, { exerciseId: 'b' })];
    expect(weights(reweightExercise(sets, 'a', 40, { barbell: false }))).toEqual([80, 67.5, 30]);
  });
  it('commence à la barre vide, sauf sans charge connue', () => {
    const sets = [set(30, { isWarmup: true }), set(80)];
    expect(weights(reweightExercise(sets, 'a', 60, { barbell: true }))).toEqual([20, 60]);
    expect(weights(reweightExercise(sets, 'a', 0, { barbell: true }))).toEqual([0, 0]);
  });
});
