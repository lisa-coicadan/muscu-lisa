import { describe, it, expect } from 'vitest';
import { monthGoal } from './monthGoal';

describe('monthGoal', () => {
  it('arrondit vers le bas', () => {
    expect(monthGoal(3, 2, 2026, 11)).toBe(22); // 22,14
    expect(monthGoal(4, 2, 2026, 11)).toBe(26); // 26,57
    expect(monthGoal(3, 2, 2027, 1)).toBe(20);
  });
});
