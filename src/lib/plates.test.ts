import { describe, it, expect } from 'vitest';
import { platesPerSide } from './plates';

describe('platesPerSide', () => {
  it('70 kg sur une barre de 20 : 20 + 5 par côté', () => {
    expect(platesPerSide(70, 20)).toEqual({ perSide: [20, 5], missingPerSide: 0, belowBar: false });
  });
  it('répète un disque et descend jusqu\'à 1,25', () => {
    expect(platesPerSide(102.5, 20).perSide).toEqual([20, 20, 1.25]);
  });
  it('barre vide : aucun disque', () => {
    expect(platesPerSide(20, 20)).toEqual({ perSide: [], missingPerSide: 0, belowBar: false });
  });
  it('charge sous la barre', () => {
    expect(platesPerSide(15, 20).belowBar).toBe(true);
  });
  it('dit ce qui ne tombe pas juste', () => {
    expect(platesPerSide(71, 20)).toMatchObject({ perSide: [20, 5], missingPerSide: 0.5 });
  });
});
