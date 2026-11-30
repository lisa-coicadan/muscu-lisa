import { describe, it, expect } from 'vitest';
import { formatLoad } from './formatLoad';

describe('formatLoad', () => {
  it('sépare les milliers avec une espace insécable', () => {
    expect(formatLoad(4762)).toBe('4 762');
    expect(formatLoad(1234567)).toBe('1 234 567');
  });

  it('laisse les petits nombres intacts', () => {
    expect(formatLoad(0)).toBe('0');
    expect(formatLoad(999)).toBe('999');
  });

  it("arrondit à l'unité avant de séparer", () => {
    expect(formatLoad(999.6)).toBe('1 000');
    expect(formatLoad(4761.4)).toBe('4 761');
  });

  it('gère un total négatif (séries assistées)', () => {
    expect(formatLoad(-1500)).toBe('-1 500');
  });
});
