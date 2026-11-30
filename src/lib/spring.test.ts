import { describe, it, expect, afterEach, vi } from 'vitest';
import { springEasing, springPoints, supportsLinearEasing } from './spring';

describe('springPoints — le rebond de la bulle du minuteur', () => {
  const points = springPoints(0.75, 0.4, 0.5);

  it('part de zéro et arrive exactement à destination', () => {
    expect(points[0]).toBe(0);
    expect(points[points.length - 1]).toBe(1);
  });

  it('dépasse légèrement la destination avant de revenir', () => {
    const peak = Math.max(...points);
    expect(peak).toBeGreaterThan(1.015);
    expect(peak).toBeLessThan(1.05);
  });

  it('est posé à la fin, sans saut sur le dernier point', () => {
    expect(Math.abs(points[points.length - 2] - 1)).toBeLessThan(0.005);
  });

  it('rebondit davantage quand l\'amortissement baisse', () => {
    expect(Math.max(...springPoints(0.5, 0.4, 0.8))).toBeGreaterThan(Math.max(...points));
  });
});

describe('springEasing', () => {
  it('produit une courbe linear() utilisable par le navigateur', () => {
    expect(springEasing(0.75, 0.4, 0.5)).toMatch(/^linear\(0, [\d., ]+, 1\)$/);
  });
});

describe('supportsLinearEasing', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('suit la réponse du navigateur', () => {
    vi.stubGlobal('CSS', { supports: () => true });
    expect(supportsLinearEasing()).toBe(true);
    vi.stubGlobal('CSS', { supports: () => false });
    expect(supportsLinearEasing()).toBe(false);
  });

  it('vaut faux quand le navigateur ne sait pas répondre', () => {
    vi.stubGlobal('CSS', undefined);
    expect(supportsLinearEasing()).toBe(false);
  });
});
