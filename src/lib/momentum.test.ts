import { describe, it, expect } from 'vitest';
import { project, releaseVelocity } from './momentum';

describe('releaseVelocity', () => {
  it('mesure la vitesse sur les derniers instants du geste', () => {
    expect(releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 50, y: -25, t: 50 }])).toEqual({ vx: 1000, vy: -500 });
  });

  it('ignore le début du geste, trop ancien', () => {
    const samples = [{ x: 0, y: 0, t: 0 }, { x: 300, y: 0, t: 400 }, { x: 310, y: 0, t: 450 }];
    expect(releaseVelocity(samples).vx).toBe(200);
  });

  it('vaut zéro quand le doigt s\'est arrêté avant de se lever', () => {
    const samples = [{ x: 0, y: 0, t: 0 }, { x: 60, y: 0, t: 30 }, { x: 60, y: 0, t: 400 }];
    expect(releaseVelocity(samples)).toEqual({ vx: 0, vy: 0 });
  });

  it('vaut zéro sans mouvement mesurable', () => {
    expect(releaseVelocity([])).toEqual({ vx: 0, vy: 0 });
    expect(releaseVelocity([{ x: 5, y: 5, t: 10 }])).toEqual({ vx: 0, vy: 0 });
  });
});

describe('project', () => {
  it('porte plus loin quand le ralentissement est faible', () => {
    expect(project(1000, 0.99)).toBeCloseTo(99);
    expect(project(1000, 0.998)).toBeCloseTo(499);
  });

  it('garde le sens du geste', () => {
    expect(project(-500, 0.99)).toBeCloseTo(-49.5);
  });
});
