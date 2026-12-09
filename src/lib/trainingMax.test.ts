import { describe, it, expect } from 'vitest';
import { estimateOneRepMax, estimateTrainingMax, failedLastTimeToo, suggestTrainingMaxAfterMiss, suggestTrainingMaxesAfterSession } from './trainingMax';
import { calculate1RM } from './types';

describe('suggestTrainingMaxAfterMiss', () => {
  it('ne propose rien quand l’estimation dépasse le TM actuel (rater ne le fait jamais monter)', () => {
    expect(estimateTrainingMax(estimateOneRepMax(84, 2))).toBeGreaterThan(62.5);
    expect(suggestTrainingMaxAfterMiss(62.5, 84, 2)).toBeNull();
  });

  it('propose la baisse quand l’estimation est plus basse', () => {
    const suggestion = suggestTrainingMaxAfterMiss(100, 85, 2);
    expect(suggestion).toBe(estimateTrainingMax(estimateOneRepMax(85, 2)));
    expect(suggestion!).toBeLessThan(100);
  });

  it('ne propose rien pour un écart de moins de 0,5 kg, ni sans reps ni sans charge', () => {
    expect(suggestTrainingMaxAfterMiss(90.3, 100, 1)).toBeNull();
    expect(suggestTrainingMaxAfterMiss(100, 85, 0)).toBeNull();
    expect(suggestTrainingMaxAfterMiss(100, 0, 3)).toBeNull();
  });

  it('ne dépasse jamais le TM actuel, quelles que soient la charge et les reps', () => {
    for (let weight = 20; weight <= 200; weight += 2.5) {
      for (let reps = 0; reps <= 8; reps++) {
        const s = suggestTrainingMaxAfterMiss(80, weight, reps);
        if (s !== null) expect(s).toBeLessThan(80);
      }
    }
  });
});

describe('estimateOneRepMax', () => {
  it('returns the weight itself (rounded) at reps === 1 — no Brzycki formula applied', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(82.3, 1)).toBe(82.3);
  });

  it('returns 0 when weight is non-positive', () => {
    expect(estimateOneRepMax(0, 5)).toBe(0);
    expect(estimateOneRepMax(-10, 5)).toBe(0);
  });

  it('returns 0 when reps is non-positive', () => {
    expect(estimateOneRepMax(100, 0)).toBe(0);
    expect(estimateOneRepMax(100, -3)).toBe(0);
  });

  it('applies the exact Brzycki formula for a nominal multi-rep set', () => {
    // Brzycki as read in trainingMax.ts: weight / (1.0278 - 0.0278 * reps).
    // 100 / (1.0278 - 0.0278*5) = 100 / 0.8888 = 112.522522... -> rounded to 1 decimal.
    expect(estimateOneRepMax(100, 5)).toBe(112.5);
  });

  it('rounds the result to 1 decimal place', () => {
    // 80 / (1.0278 - 0.0278*8) = 80 / 0.8054 = 99.330891... -> 99.3, not 99.33.
    expect(estimateOneRepMax(80, 8)).toBe(99.3);
  });

  it('uses Brzycki, not the Epley formula from calculate1RM in types.ts (they must diverge)', () => {
    // Same inputs, two different formulas: Brzycki (this module) vs Epley (types.ts).
    // If someone accidentally swapped one for the other, this test would start failing.
    const brzycki = estimateOneRepMax(100, 5);
    const epley = calculate1RM(100, 5);
    expect(brzycki).toBe(112.5);
    expect(epley).toBe(116.7);
    expect(brzycki).not.toBe(epley);
  });
});

describe('estimateTrainingMax', () => {
  it('takes 90% of the 1RM, rounded to 1 decimal', () => {
    expect(estimateTrainingMax(112.5)).toBe(101.3); // 112.5*0.9 = 101.25 -> rounds to 101.3
  });

  it('returns 0 for a 0 input', () => {
    expect(estimateTrainingMax(0)).toBe(0);
  });
});

describe('suggestTrainingMaxesAfterSession', () => {
  const set = (exerciseId: string, weight: number, reps: number, over = {}) =>
    ({ exerciseId, weight, reps, completed: true, failed: true, ...over });

  it('garde la baisse la plus forte de chaque exercice raté', () => {
    expect(suggestTrainingMaxesAfterSession([set('a', 85, 2), set('a', 80, 1), set('b', 100, 4, { failed: false })], { a: 100, b: 100 }))
      .toEqual([{ exerciseId: 'a', newTM: suggestTrainingMaxAfterMiss(100, 80, 1) }]);
  });

  it('ignore les échauffements, le test 1RM et les séries non faites', () => {
    expect(suggestTrainingMaxesAfterSession(
      [set('a', 50, 1, { isWarmup: true }), set('a', 50, 1, { isTestMax: true }), set('a', 50, 1, { completed: false })],
      { a: 100 },
    )).toEqual([]);
  });
});

describe('failedLastTimeToo — deux séances de suite en échec', () => {
  const squat = (failed: boolean) => [{ exerciseName: 'Squat', completed: true, failed }];
  const session = (id: string, date: string, failed: boolean, over = {}) => ({ id, date, startTime: Date.parse(`${date}T10:00:00`), sets: squat(failed), ...over });
  const key = 'squat||';
  const now = session('now', '2026-12-10', true);

  it('est vrai quand la séance d’avant pour ce mouvement avait aussi un échec', () => {
    expect(failedLastTimeToo([session('a', '2026-12-03', true)], now, key)).toBe(true);
  });

  it('est faux pour un échec isolé, ou après une séance réussie', () => {
    expect(failedLastTimeToo([], now, key)).toBe(false);
    expect(failedLastTimeToo([session('a', '2026-12-03', false)], now, key)).toBe(false);
  });

  it('ne regarde que la séance juste avant, pas une plus ancienne', () => {
    expect(failedLastTimeToo([session('a', '2026-12-01', true), session('b', '2026-12-05', false)], now, key)).toBe(false);
  });

  it('ignore les autres mouvements et les séances sans ce mouvement', () => {
    const other = { id: 'o', date: '2026-12-08', startTime: 1, sets: [{ exerciseName: 'Développé couché', completed: true, failed: true }] };
    expect(failedLastTimeToo([session('a', '2026-12-03', true), other], now, key)).toBe(true);
  });

  it('compte aussi un échec expliqué par une raison notée (fatigue, contretemps…)', () => {
    expect(failedLastTimeToo([session('a', '2026-12-03', true, { feeling: 2, feelingReasons: ['recuperation'] })], now, key)).toBe(true);
    expect(failedLastTimeToo([session('a', '2026-12-03', true, { feeling: 2 })], now, key)).toBe(true);
  });

  it('repart de zéro après la dernière réponse', () => {
    expect(failedLastTimeToo([session('a', '2026-12-03', true)], now, key, '2026-12-03')).toBe(false);
    expect(failedLastTimeToo([session('a', '2026-12-03', true)], now, key, '2026-12-02')).toBe(true);
  });
});
