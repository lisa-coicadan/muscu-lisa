import { describe, it, expect } from 'vitest';
import { cascadeOf, loadAutoRest, saveAutoRest, stepField, stepRest } from './sessionDock';
import type { SetLog } from './types';

const set = (more: Partial<SetLog> = {}): SetLog => ({ exerciseId: 'a', exerciseName: 'Curl', setNumber: 1, reps: 10, weight: 20, completed: false, ...more });

describe('« Série en cours » — règles', () => {
  it('poids : par 2,5 kg, jamais sous zéro sauf au poids du corps', () => {
    expect(stepField(set(), 'weight', 1)).toBe(22.5);
    expect(stepField(set({ weight: 1.25 }), 'weight', -1)).toBe(0);
    expect(stepField(set({ weight: 0 }), 'weight', -1)).toBeUndefined();
    expect(stepField(set({ weight: 0, exerciseName: 'Tractions' }), 'weight', -1)).toBe(-2.5);
  });
  it('reps : jamais négatives, et une série ratée reste sous le prévu', () => {
    expect(stepField(set({ reps: 0 }), 'reps', -1)).toBeUndefined();
    expect(stepField(set({ reps: 4, failed: true, targetReps: 5 }), 'reps', 1)).toBeUndefined();
  });
  it('repos : par 15 s, recalé, entre 15 s et 10 min', () => {
    expect([stepRest(90, 1), stepRest(100, 1), stepRest(100, -1), stepRest(15, -1), stepRest(600, 1)]).toEqual([105, 105, 90, 15, 600]);
  });
  it('une série et ses drop sets se retrouvent depuis n’importe lequel', () => {
    const sets = [set(), set({ setNumber: 2 }), set({ setNumber: 2, dropSetStage: 1 }), set({ exerciseId: 'b' })];
    expect(cascadeOf(sets, 2)).toEqual([1, 2]);
    expect(cascadeOf(sets, 0)).toEqual([0]);
  });
  it('« Chrono automatique » : actif par défaut, gardé ensuite', () => {
    localStorage.removeItem('fitness-tracker-auto-rest');
    expect(loadAutoRest()).toBe(true);
    saveAutoRest(false);
    expect(loadAutoRest()).toBe(false);
  });
});
