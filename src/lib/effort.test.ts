import { describe, it, expect } from 'vitest';
import { clampRpe, compareEffort, findPreviousEffort, formatRpe, topSet } from './effort';
import { SessionLog, SetLog } from './types';

const set = (weight: number, reps: number, over: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: 'a', exerciseName: 'Fentes', setNumber: 1, weight, reps, completed: true, ...over });
const session = (date: string, sets: SetLog[], rating?: number): SessionLog => ({
  id: date, date, workoutTypeId: 'wt', workoutTypeName: 'Jambes', startTime: Date.parse(date), sets,
  exerciseDifficulty: rating === undefined ? undefined : { a: rating },
});

describe('topSet — la série la plus lourde', () => {
  it('prend la plus lourde, puis le plus de reps à charge égale', () => {
    expect(topSet([set(14, 10), set(16, 8), set(16, 6)])).toMatchObject({ weight: 16, reps: 8 });
  });

  it('ignore les séries non faites, d’échauffement, de drop set ou de test', () => {
    expect(topSet([
      set(14, 10), set(30, 5, { completed: false }), set(25, 5, { isWarmup: true }),
      set(22, 5, { dropSetStage: 1 }), set(40, 1, { isTestMax: true }),
    ])).toMatchObject({ weight: 14 });
    expect(topSet([set(14, 10, { completed: false })])).toBeUndefined();
  });

  it('préfère une série réussie à une ratée plus lourde', () => {
    expect(topSet([set(14, 10), set(18, 2, { failed: true })])).toMatchObject({ weight: 14 });
    expect(topSet([set(18, 2, { failed: true })])).toMatchObject({ weight: 18 });
  });
});

describe('échelle de « ≤6 » à 10', () => {
  it('lit « ≤6 » tout ce qui est à 6 ou en dessous, anciennes notes comprises', () => {
    expect([1, 5, 6, 6.5, 7, 10].map(formatRpe)).toEqual(['≤6', '≤6', '≤6', '6.5', '7', '10']);
  });

  it('ramène une note basse à 6 pour la tracer, sans toucher aux autres', () => {
    expect([1, 4.5, 6, 7.5, 10].map(clampRpe)).toEqual([6, 6, 6, 7.5, 10]);
  });

  it('compare une ancienne note basse comme « ≤6 »', () => {
    const previous = { value: 3, date: '2026-11-09' };
    expect(compareEffort(6, previous, '2026-11-30')).toEqual({ trend: 'same', text: 'Comme il y a 21 j (≤6)' });
    expect(compareEffort(8, previous, '2026-11-30')?.text).toBe("Plus dur qu'il y a 21 j (≤6 → 8)");
  });
});

describe('lien avec la progression', () => {
  const history = [session('2026-11-02', [set(16, 8)], 9), session('2026-11-20', [set(18, 5)], 8)];

  it('retrouve la dernière note donnée à la même charge et aux mêmes reps', () => {
    expect(findPreviousEffort(history, 'Fentes', 16, 8)).toEqual({ value: 9, date: '2026-11-02' });
    expect(findPreviousEffort(history, 'Fentes', 16, 10)).toBeUndefined(); // reps différentes
    expect(findPreviousEffort(history, 'Fentes', 20, 8)).toBeUndefined();
    expect(findPreviousEffort(history, 'Squat', 16, 8)).toBeUndefined();
  });

  it('préfère la note posée sur la série elle-même', () => {
    expect(findPreviousEffort([session('2026-11-02', [set(16, 8, { rpe: 7 })], 9)], 'Fentes', 16, 8)?.value).toBe(7);
  });

  it('dit plus facile, plus dur ou pareil, avec les deux notes', () => {
    const previous = { value: 9, date: '2026-11-09' };
    expect(compareEffort(8, previous, '2026-11-30')).toEqual({ trend: 'easier', text: "Plus facile qu'il y a 21 j (9 → 8)" });
    expect(compareEffort(10, previous, '2026-11-30')).toEqual({ trend: 'harder', text: "Plus dur qu'il y a 21 j (9 → 10)" });
    expect(compareEffort(9, previous, '2026-11-30')).toEqual({ trend: 'same', text: 'Comme il y a 21 j (9)' });
    expect(compareEffort(8, previous, '2026-11-09')?.text).toBe("Plus facile que tout à l'heure (9 → 8)");
    expect(compareEffort(8, undefined, '2026-11-30')).toBeNull();
    expect(compareEffort(8, previous, '2026-11-01')).toBeNull(); // séance saisie après coup
  });
});
