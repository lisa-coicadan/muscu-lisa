import { describe, it, expect } from 'vitest';
import { buildFlagSplitSeries } from './chartFlagSplit';

interface Point {
  date: string;
  value: number | null;
  flagged?: boolean;
}

const pt = (date: string, value: number, flagged = false): Point => ({ date, value, flagged });

describe('buildFlagSplitSeries', () => {
  it('sans point flaggé, solid = original et dashed = tout-null', () => {
    const points = [pt('1', 10), pt('2', 20), pt('3', 30)];
    const { solid, dashed } = buildFlagSplitSeries(points, 'value');
    expect(solid).toEqual(points);
    expect(dashed.every(p => p.value === null)).toBe(true);
  });

  it('un point flaggé au milieu crée deux segments pointillés (voisin gauche + droit)', () => {
    const points = [pt('1', 10), pt('2', 20, true), pt('3', 30)];
    const { solid, dashed } = buildFlagSplitSeries(points, 'value');
    expect(solid.map(p => p.value)).toEqual([10, null, 30]);
    expect(dashed.map(p => p.value)).toEqual([10, 20, 30]);
  });

  it('un point flaggé en première position ne garde qu\'un seul voisin (le suivant)', () => {
    const points = [pt('1', 10, true), pt('2', 20), pt('3', 30)];
    const { solid, dashed } = buildFlagSplitSeries(points, 'value');
    expect(solid.map(p => p.value)).toEqual([null, 20, 30]);
    expect(dashed.map(p => p.value)).toEqual([10, 20, null]);
  });

  it('un point flaggé en dernière position ne garde qu\'un seul voisin (le précédent)', () => {
    const points = [pt('1', 10), pt('2', 20), pt('3', 30, true)];
    const { solid, dashed } = buildFlagSplitSeries(points, 'value');
    expect(solid.map(p => p.value)).toEqual([10, 20, null]);
    expect(dashed.map(p => p.value)).toEqual([null, 20, 30]);
  });

  it('deux points flaggés adjacents fusionnent leurs segments pointillés', () => {
    const points = [pt('1', 10), pt('2', 20, true), pt('3', 30, true), pt('4', 40)];
    const { solid, dashed } = buildFlagSplitSeries(points, 'value');
    expect(solid.map(p => p.value)).toEqual([10, null, null, 40]);
    expect(dashed.map(p => p.value)).toEqual([10, 20, 30, 40]);
  });

  it('deux points flaggés assez éloignés laissent un vrai trou pointillé entre eux', () => {
    const points = [pt('1', 10, true), pt('2', 20), pt('3', 30), pt('4', 40), pt('5', 50, true)];
    const { solid, dashed } = buildFlagSplitSeries(points, 'value');
    expect(solid.map(p => p.value)).toEqual([null, 20, 30, 40, null]);
    // Seuls les voisins immédiats de chaque point flaggé sont couverts (index 1 et 3) —
    // le point du milieu (index 2, ni flaggé ni voisin d'un point flaggé) reste à null.
    expect(dashed.map(p => p.value)).toEqual([10, 20, null, 40, 50]);
  });

  it('préserve les autres champs des points (pas seulement value/flagged)', () => {
    interface Rich extends Point { extra: string }
    const points: Rich[] = [{ date: '1', value: 10, extra: 'a' }, { date: '2', value: 20, flagged: true, extra: 'b' }];
    const { solid, dashed } = buildFlagSplitSeries(points, 'value');
    expect(solid[0].extra).toBe('a');
    expect(dashed[1].extra).toBe('b');
  });
});
