import { describe, it, expect } from 'vitest';
import { monthProgress, periodsBack, type SocialModel, type Stats } from './model';

const stats = (over: Partial<Stats>): Stats => ({ muscuGoal: 4, cardioGoal: 2, sessions: 0, tonnage: 0, distanceKm: 0, done: [], pins: [], ...over });
const now = new Date(2026, 11, 20, 12);

describe('monthProgress : objectif du mois d’un ami, comme dans le Calendrier', () => {
  it('compte muscu et cardio du mois en cours sur l’objectif du mois (décembre : (4 + 2) × 31 / 7 = 26)', () => {
    const done = [
      { d: '2026-12-01', k: 'm' as const }, { d: '2026-12-03', k: 'c' as const }, { d: '2026-12-19', k: 'm' as const },
      { d: '2026-11-30', k: 'm' as const }, { d: '2025-12-10', k: 'm' as const },
    ];
    expect(monthProgress(stats({ done }), now)).toEqual({ done: 3, goal: 26, percent: 11 });
  });

  it('arrondit le pourcentage vers le bas et peut dépasser 100 %', () => {
    const done = Array.from({ length: 27 }, (_, i) => ({ d: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`, k: 'm' as const }));
    expect(monthProgress(stats({ done }), now)?.percent).toBe(103);
  });

  it('rien quand la personne n’a aucun objectif', () => {
    expect(monthProgress(stats({ muscuGoal: 0, cardioGoal: 0 }), now)).toBeNull();
  });
});

describe('classement : jusqu’où remonter', () => {
  const avec = (mine: string[]): SocialModel => ({ me: 'moi', posts: [], notes: [], people: [
    { id: 'moi', name: 'Moi', friendCount: 1, relation: 'me', stats: stats({ done: mine.map((d) => ({ d, k: 'm' as const })) }) },
    { id: 'a', name: 'Alix', friendCount: 1, relation: 'friend', stats: stats({ done: [{ d: '2026-01-05', k: 'm' }] }) },
  ] });
  it('jamais avant mon arrivée, même si mes amis étaient déjà là', () => {
    expect(periodsBack(avec([]), 'month', now)).toBe(0);
    expect(periodsBack(avec(['2026-11-03']), 'month', now)).toBe(1);
  });
});
