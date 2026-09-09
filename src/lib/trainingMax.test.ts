import { describe, it, expect } from 'vitest';
import { estimateOneRepMax, estimateTrainingMax } from './trainingMax';
import { calculate1RM } from './types';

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
