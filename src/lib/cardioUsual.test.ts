import { describe, expect, it } from 'vitest';
import { withUsualPace } from './cardioUsual';
import type { CardioActivityType } from './types';

const runs = (list: [km: number, min: number][], type: CardioActivityType = 'Course à pied') =>
  withUsualPace(list.map(([distanceKm, durationMinutes], i) => ({
    session: { id: String(i), date: `2026-12-${String(i + 1).padStart(2, '0')}`, activityType: type, distanceKm, durationMinutes }, pace: durationMinutes / distanceKm,
  })), type);

const FIVE: [number, number][] = [[5, 30], [5, 30], [5, 30], [5, 30], [5, 30]];

describe('allure moyenne des sorties précédentes', () => {
  it('rien avant 5 sorties : pas de comparaison, deux barres égales', () => {
    const r = runs([[5, 30], [5, 30], [5, 30], [5, 30], [5, 25]]);
    expect(r.map(x => x.gain)).toEqual([null, null, null, null, null]);
    expect(r[4].bars.distance).toBe(r[4].bars.duration);
  });
  it('prend exactement les 5 sorties d\'avant, jamais la sortie elle-même ni les plus anciennes', () => {
    const r = runs([[5, 50], [5, 35], [5, 35], [5, 30], [5, 30], [5, 30], [5, 25]]);
    expect(r[6]).toMatchObject({ usual: 6.4, gain: 84 });
    expect(r.map(x => x.usual === null)).toEqual([true, true, true, true, true, false, false]);
  });
  it('toutes distances confondues : temps total sur distance totale', () => {
    expect(runs([[5, 25], [5, 25], [5, 25], [5, 25], [10, 80], [8, 48]])[5].usual).toBe(6);
  });
  it('plus vite : la distance dépasse ; moins vite : la durée dépasse ; même allure : égales', () => {
    const at = (min: number) => runs([...FIVE, [5, min]])[5];
    expect(at(29).bars.distance).toBeGreaterThan(29);
    expect(at(29).gain).toBe(12);
    expect(at(31).bars.distance).toBeLessThan(31);
    expect(at(31).gain).toBe(-12);
    expect(at(30).bars.distance).toBe(30);
    expect(at(30).gain).toBe(0);
  });
  it('écart énorme : les barres restent bornées et positives', () => {
    const slow = runs([...FIVE, [5, 90]])[5].bars;
    const fast = runs([...FIVE, [5, 12]])[5].bars;
    expect(slow.distance).toBeCloseTo(36);
    expect(fast.distance).toBeCloseTo(19.2);
  });
  it('natation : l\'écart se compte aux 100 m', () => {
    expect(runs([[1, 30], [1, 30], [1, 30], [1, 30], [1, 30], [1, 28]], 'Natation')[5].gain).toBe(12);
  });
});
