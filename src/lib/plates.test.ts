import { describe, it, expect } from 'vitest';
import { balancedRows, platesPerSide, RARE_PLATES_KG } from './plates';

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
  it('0,5, 1 et 2 kg complètent ce que les disques courants ne font pas', () => {
    expect(platesPerSide(71, 20)).toEqual({ perSide: [20, 5, 0.5], missingPerSide: 0, belowBar: false });
    expect(platesPerSide(72, 20).perSide).toEqual([20, 5, 1]);
    expect(platesPerSide(74, 20).perSide).toEqual([20, 5, 2]);
    expect(platesPerSide(26.5, 20).perSide).toEqual([2, 1.25]);
  });
  it('préfère 2,5 et 1,25 aux petits disques rares', () => {
    expect(platesPerSide(26, 20).perSide).toEqual([2.5, 0.5]); // pas 2 + 1
    expect(platesPerSide(28, 20).perSide).toEqual([2.5, 1, 0.5]); // pas 2 + 2
  });
  it('de 20 à 200 kg : jamais de disque rare si les courants suffisent, sinon une fois chacun au plus', () => {
    for (let total = 20; total <= 200; total += 0.5) {
      const { perSide, missingPerSide } = platesPerSide(total, 20);
      const side = (total - 20) / 2;
      expect(perSide.reduce((a, b) => a + b, 0) + missingPerSide).toBe(side);
      expect(missingPerSide).toBe(side === 0.25 || side === 0.75 ? 0.25 : 0);
      const rare = perSide.filter(p => RARE_PLATES_KG.includes(p));
      if (side % 1.25 === 0) expect(rare).toEqual([]);
      expect(new Set(rare).size).toBe(rare.length);
    }
  });
  it('dit ce qui ne tombe pas juste', () => {
    expect(platesPerSide(71.2, 20)).toEqual({ perSide: [20, 5, 0.5], missingPerSide: 0.1, belowBar: false });
    expect(platesPerSide(20.5, 20)).toEqual({ perSide: [], missingPerSide: 0.25, belowBar: false });
  });
});

describe('balancedRows', () => {
  it('lignes de 3 au plus, équilibrées', () => {
    const sizes = (n: number) => balancedRows(Array.from({ length: n }, (_, i) => i)).map(r => r.length);
    expect([0, 1, 3, 4, 5, 6, 7, 8].map(sizes)).toEqual([[], [1], [3], [2, 2], [3, 2], [3, 3], [3, 2, 2], [3, 3, 2]]);
    expect(balancedRows([30, 35, 40, 45, 73])).toEqual([[30, 35, 40], [45, 73]]);
  });
});
