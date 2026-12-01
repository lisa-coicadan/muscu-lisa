import { describe, it, expect } from 'vitest';
import { getWeekSets, getWeekLabel, computeNextFiveThreeOneWeekState, advanceFiveThreeOne, setFiveThreeOneWeek, fiveThreeOneMovementKey, isFiveThreeOneDone } from './531';
import { Exercise, FiveThreeOneMethod, SetLog, WorkoutType } from './types';

describe('getWeekSets', () => {
  it('computes week 1 (5s) sets rounded to nearest 2.5kg', () => {
    const sets = getWeekSets(100, 1);
    expect(sets).toEqual([
      { percentage: 0.65, reps: '5', weight: 65 },
      { percentage: 0.75, reps: '5', weight: 75 },
      { percentage: 0.85, reps: '5+', weight: 85 },
    ]);
  });

  it('computes week 2 (3s) sets', () => {
    const sets = getWeekSets(100, 2);
    expect(sets.map(s => s.reps)).toEqual(['3', '3', '3+']);
    expect(sets.map(s => s.weight)).toEqual([70, 80, 90]);
  });

  it('computes week 3 (5/3/1) sets', () => {
    const sets = getWeekSets(100, 3);
    expect(sets.map(s => s.reps)).toEqual(['5', '3', '1+']);
    // Week 3 uses its own (heavier) percentages (0.75/0.85/0.95), distinct from every
    // other week — a typo swapping these in would leave reps untouched, so weight needs
    // its own check here.
    expect(sets.map(s => s.weight)).toEqual([75, 85, 95]);
  });

  it('computes week 4 (deload) sets', () => {
    const sets = getWeekSets(100, 4);
    expect(sets.map(s => s.weight)).toEqual([40, 50, 60]);
  });

  it('rounds weights to the nearest 2.5kg', () => {
    const sets = getWeekSets(103, 1);
    // 103 * 0.65 = 66.95 -> rounds to 67.5
    expect(sets[0].weight).toBe(67.5);
  });

  it('rounds to the nearest 5kg once the load reaches 100kg (heavy-lifter tier)', () => {
    const sets = getWeekSets(205, 4);
    // 205*0.40=82 (<100 -> nearest 2.5kg: 82.5), 205*0.50=102.5 and 205*0.60=123
    // (both >=100 -> nearest 5kg: 102.5 -> 105, 123 -> 125 — a flat 2.5kg rounding
    // would have given 102.5 and 122.5 for those last two instead).
    expect(sets.map(s => s.weight)).toEqual([82.5, 105, 125]);
  });

  it('rounds finer (0.5/1kg) for a low Training Max, e.g. a bodyweight-assisted 531 exercise', () => {
    const sets = getWeekSets(10, 1);
    // 10 * 0.65 = 6.5 (<15 -> nearest 0.5), 10 * 0.75 = 7.5, 10 * 0.85 = 8.5
    expect(sets.map(s => s.weight)).toEqual([6.5, 7.5, 8.5]);
  });

  it('falls back to week 1 scheme for an out-of-range week', () => {
    expect(getWeekSets(100, 5)).toEqual(getWeekSets(100, 1));
    expect(getWeekSets(100, 0)).toEqual(getWeekSets(100, 1));
  });
});

describe('getWeekLabel', () => {
  it('returns the correct label for weeks 1-4', () => {
    expect(getWeekLabel(1)).toBe('Semaine 1 — 5 reps');
    expect(getWeekLabel(2)).toBe('Semaine 2 — 3 reps');
    expect(getWeekLabel(3)).toBe('Semaine 3 — 5/3/1');
    expect(getWeekLabel(4)).toBe('Semaine 4 — Deload');
  });

  it('falls back to week 1 label for an out-of-range week', () => {
    expect(getWeekLabel(9)).toBe('Semaine 1 — 5 reps');
  });
});

describe('computeNextFiveThreeOneWeekState', () => {
  it('advances week normally within a cycle', () => {
    expect(computeNextFiveThreeOneWeekState({ currentWeek: 1, currentCycle: 2 }))
      .toEqual({ currentWeek: 2, currentCycle: 2, cycleAdvanced: false });
    expect(computeNextFiveThreeOneWeekState({ currentWeek: 2, currentCycle: 2 }))
      .toEqual({ currentWeek: 3, currentCycle: 2, cycleAdvanced: false });
  });

  it('advances naturally from week 3 into week 4 (deload) without skipNextDeload', () => {
    expect(computeNextFiveThreeOneWeekState({ currentWeek: 3, currentCycle: 2 }))
      .toEqual({ currentWeek: 4, currentCycle: 2, skipNextDeload: undefined, cycleAdvanced: false });
  });

  it('advances to a new cycle after the natural week 4', () => {
    expect(computeNextFiveThreeOneWeekState({ currentWeek: 4, currentCycle: 2 }))
      .toEqual({ currentWeek: 1, currentCycle: 3, cycleAdvanced: true });
  });

  it('resumes the saved week instead of advancing the cycle after a forced deload', () => {
    expect(computeNextFiveThreeOneWeekState({ currentWeek: 4, currentCycle: 2, deloadResumeWeek: 2 }))
      .toEqual({ currentWeek: 2, currentCycle: 2, skipNextDeload: true, cycleAdvanced: false });
  });

  it('skips the next natural week 4 and jumps to a new cycle when resuming from week 3', () => {
    expect(computeNextFiveThreeOneWeekState({ currentWeek: 3, currentCycle: 2, skipNextDeload: true }))
      .toEqual({ currentWeek: 1, currentCycle: 3, skipNextDeload: false, cycleAdvanced: true });
  });

  it('carries skipNextDeload forward untouched until week 3 is reached', () => {
    expect(computeNextFiveThreeOneWeekState({ currentWeek: 2, currentCycle: 2, skipNextDeload: true }))
      .toEqual({ currentWeek: 3, currentCycle: 2, skipNextDeload: true, cycleAdvanced: false });
  });
});

const lift = (id: string, name: string, over: Partial<FiveThreeOneMethod> = {}, extra: Partial<Exercise> = {}): Exercise =>
  ({ id, name, sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1, increment: 2.5, ...over }, ...extra });
const types = (...exercises: Exercise[]): WorkoutType[] => exercises.map(e => ({ id: `t-${e.id}`, name: e.id, color: '0 0% 0%', exercises: [e] }));
const state = (list: WorkoutType[]) => list.map(t => {
  const m = t.exercises[0].method as FiveThreeOneMethod;
  return [m.currentWeek, m.currentCycle, m.trainingMax];
});

describe('chaque mouvement avance seul', () => {
  it('n’avance que le mouvement fait', () => {
    const next = advanceFiveThreeOne(types(lift('s', 'Squat'), lift('b', 'Développé couché')), ['s'], false);
    expect(state(next)).toEqual([[2, 1, 100], [1, 1, 100]]);
  });

  it('augmente son seul Training Max à la fin de son cycle', () => {
    const next = advanceFiveThreeOne(types(lift('s', 'Squat', { currentWeek: 4 }), lift('b', 'Développé couché', { currentWeek: 4 })), ['s'], false);
    expect(state(next)).toEqual([[1, 2, 102.5], [4, 1, 100]]);
  });

  it('garde ensemble le même mouvement placé dans deux séances', () => {
    const next = advanceFiveThreeOne(types(lift('s1', 'Squat'), lift('s2', 'squat', {}, { equipment: 'barre' })), ['s1'], false);
    expect(state(next)).toEqual([[2, 1, 100], [2, 1, 100]]);
  });

  it('laisse à part un autre matériel, ou le même mouvement réglé sur une autre semaine', () => {
    const next = advanceFiveThreeOne(types(
      lift('s', 'Développé couché'),
      lift('h', 'Développé couché', {}, { equipment: 'halteres' }),
      lift('o', 'Développé couché', { currentWeek: 3 }),
    ), ['s'], false);
    expect(state(next)).toEqual([[2, 1, 100], [1, 1, 100], [3, 1, 100]]);
    expect(fiveThreeOneMovementKey({ name: 'Squat' })).not.toBe(fiveThreeOneMovementKey({ name: 'Squat', unilateral: true }));
  });

  it('pendant un deload, la séance compte comme semaine 4 puis le mouvement reprend la sienne', () => {
    const next = advanceFiveThreeOne(types(lift('s', 'Squat', { currentWeek: 2 }), lift('b', 'Développé couché', { currentWeek: 2 })), ['s'], true);
    expect(next[0].exercises[0].method).toMatchObject({ currentWeek: 2, currentCycle: 1, skipNextDeload: true, trainingMax: 100 });
    expect(next[1].exercises[0].method).not.toHaveProperty('skipNextDeload');
  });

  it('une correction dans les Réglages ne touche que ce mouvement', () => {
    const list = types(lift('s', 'Squat', { deloadResumeWeek: 2 }), lift('b', 'Développé couché'));
    const next = setFiveThreeOneWeek(list, list[0].exercises[0], 3, 4);
    expect(state(next)).toEqual([[3, 4, 100], [1, 1, 100]]);
    expect((next[0].exercises[0].method as FiveThreeOneMethod).deloadResumeWeek).toBeUndefined();
  });
});

describe('isFiveThreeOneDone', () => {
  const set = (over: Partial<SetLog> = {}): SetLog => ({ exerciseId: 's', exerciseName: 'Squat', setNumber: 1, reps: 5, weight: 60, completed: true, ...over });

  it('demande toutes les séries de travail, réussies ou en échec', () => {
    expect(isFiveThreeOneDone([set(), set(), set({ failed: true, reps: 0 })], 's')).toBe(true);
    expect(isFiveThreeOneDone([set(), set(), set({ completed: false })], 's')).toBe(false);
  });

  it('ignore les échauffements, et ne compte ni un test 1RM ni un autre exercice', () => {
    expect(isFiveThreeOneDone([set(), set({ isWarmup: true, completed: false })], 's')).toBe(true);
    expect(isFiveThreeOneDone([set({ isTestMax: true })], 's')).toBe(false);
    expect(isFiveThreeOneDone([set({ exerciseId: 'b' })], 's')).toBe(false);
  });
});
