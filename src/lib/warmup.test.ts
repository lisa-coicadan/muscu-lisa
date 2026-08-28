import { describe, it, expect } from 'vitest';
import { getWarmupPercentages, applyBarbellFirstStage, getRecommendedWarmupCount } from './warmup';

describe('getWarmupPercentages', () => {
  it('returns an empty array for 0 or fewer', () => {
    expect(getWarmupPercentages(0)).toEqual([]);
    expect(getWarmupPercentages(-1)).toEqual([]);
  });

  it('matches the coach protocol for 1 to 5 stages', () => {
    expect(getWarmupPercentages(1)).toEqual([0.5]);
    expect(getWarmupPercentages(2)).toEqual([0.45, 0.7]);
    expect(getWarmupPercentages(3)).toEqual([0.4, 0.6, 0.8]);
    expect(getWarmupPercentages(4)).toEqual([0.35, 0.55, 0.75, 0.9]);
    expect(getWarmupPercentages(5)).toEqual([0.3, 0.45, 0.6, 0.75, 0.9]);
  });

  it('holds at 90% for stages beyond the 5-stage protocol', () => {
    expect(getWarmupPercentages(6)).toEqual([0.3, 0.45, 0.6, 0.75, 0.9, 0.9]);
    expect(getWarmupPercentages(7)).toEqual([0.3, 0.45, 0.6, 0.75, 0.9, 0.9, 0.9]);
  });
});

describe('applyBarbellFirstStage', () => {
  it('forces the first stage to the bar, even when it was already above 20kg', () => {
    expect(applyBarbellFirstStage([21, 31.5, 42])).toEqual([20, 31.5, 42]);
  });

  it('forces the first stage to the bar when it was below 20kg too', () => {
    expect(applyBarbellFirstStage([8, 12, 16])).toEqual([20, 12, 16]);
  });

  it('leaves every other stage completely untouched', () => {
    expect(applyBarbellFirstStage([17, 26.25, 35, 42])).toEqual([20, 26.25, 35, 42]);
  });

  it('returns an empty array unchanged', () => {
    expect(applyBarbellFirstStage([])).toEqual([]);
  });
});

describe('getRecommendedWarmupCount', () => {
  it('scales up with the working weight', () => {
    expect(getRecommendedWarmupCount(15)).toBe(1);
    expect(getRecommendedWarmupCount(20)).toBe(1);
    expect(getRecommendedWarmupCount(35)).toBe(2);
    expect(getRecommendedWarmupCount(50)).toBe(2);
    expect(getRecommendedWarmupCount(70)).toBe(3);
    expect(getRecommendedWarmupCount(90)).toBe(3);
    expect(getRecommendedWarmupCount(110)).toBe(4);
    expect(getRecommendedWarmupCount(130)).toBe(4);
    expect(getRecommendedWarmupCount(150)).toBe(5);
  });
});
