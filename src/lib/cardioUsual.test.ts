import { describe, expect, it } from 'vitest';
import { withUsualPace } from './cardioUsual';
import type { CardioActivityType } from './types';

const runs = (list: [km: number, min: number][], type: CardioActivityType = 'Course à pied', count: 3 | 5 = 3) =>
  withUsualPace(list.map(([distanceKm, durationMinutes], i) => ({
    session: { id: String(i), date: `2026-12-${String(i + 1).padStart(2, '0')}`, activityType: type, distanceKm, durationMinutes }, pace: durationMinutes / distanceKm,
  })), type, count);

describe('allure moyenne des sorties précédentes', () => {
  it('rien avant 3 sorties : pas de comparaison, deux barres égales', () => {
    const r = runs([[5, 30], [5, 30], [5, 25]]);
    expect(r.map(x => x.gain)).toEqual([null, null, null]);
    expect(r[2].bars.distance).toBe(r[2].bars.duration);
  });
  it('prend exactement 3 ou 5 sorties d\'avant, jamais la sortie elle-même ni les plus anciennes', () => {
    const list: [number, number][] = [[5, 50], [5, 35], [5, 35], [5, 30], [5, 30], [5, 30], [5, 25]];
    expect(runs(list)[6]).toMatchObject({ usual: 6, gain: 60 });
    const five = runs(list, 'Course à pied', 5);
    expect(five[6]).toMatchObject({ usual: 6.4, gain: 84 });
    expect(five.map(r => r.usual === null)).toEqual([true, true, true, true, true, false, false]);
  });
  it('toutes distances confondues : temps total sur distance totale', () => {
    expect(runs([[5, 25], [5, 25], [10, 70], [8, 48]])[3].usual).toBe(6);
  });
  it('plus vite : la distance dépasse ; moins vite : la durée dépasse ; même allure : égales', () => {
    const at = (min: number) => runs([[5, 30], [5, 30], [5, 30], [5, min]])[3];
    expect(at(29).bars.distance).toBeGreaterThan(29);
    expect(at(29).gain).toBe(12);
    expect(at(31).bars.distance).toBeLessThan(31);
    expect(at(31).gain).toBe(-12);
    expect(at(30).bars.distance).toBe(30);
    expect(at(30).gain).toBe(0);
  });
  it('écart énorme : les barres restent bornées et positives', () => {
    const slow = runs([[5, 30], [5, 30], [5, 30], [5, 90]])[3].bars;
    const fast = runs([[5, 30], [5, 30], [5, 30], [5, 12]])[3].bars;
    expect(slow.distance).toBeCloseTo(36);
    expect(fast.distance).toBeCloseTo(19.2);
  });
  it('natation : l\'écart se compte aux 100 m', () => {
    expect(runs([[1, 30], [1, 30], [1, 30], [1, 28]], 'Natation')[3].gain).toBe(12);
  });
});
