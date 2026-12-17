import { describe, it, expect } from 'vitest';
import { groupTotals, myChallenge, needsMotivation, rank, timeAgo, togglePin, type PeriodEntry } from './friends';

const week: PeriodEntry[] = [
  { name: 'Lou', done: [], muscuGoal: 2, cardioGoal: 1 },
  { name: 'Alix', done: ['m', 'm', 'm'], muscuGoal: 3, cardioGoal: 0 },
  { name: 'Toi', done: ['m', 'c', 'm'], muscuGoal: 3, cardioGoal: 1 },
  { name: 'Sam', done: ['m', 'c', 'm', 'm', 'c', 'm'], muscuGoal: 4, cardioGoal: 2 },
  { name: 'Noa', done: ['c', 'm'], muscuGoal: 2, cardioGoal: 2 },
];

describe('classement entre amis', () => {
  it('objectif atteint d’abord, le plus gros devant, puis la part accomplie', () => {
    expect(rank(week).map((r) => r.name)).toEqual(['Sam', 'Alix', 'Toi', 'Noa', 'Lou']);
  });

  it('un surplus de cardio ne compense pas la muscu manquante', () => {
    const [r] = rank([{ name: 'A', done: ['c', 'c', 'c'], muscuGoal: 2, cardioGoal: 1 }]);
    expect(r.reached).toBe(false);
    expect(r.missingMuscu).toBe(2);
  });

  it('objectif de groupe : ce qui manque, et à qui', () => {
    const g = groupTotals(rank(week));
    expect(g).toMatchObject({ goal: 20, done: 14, missing: 6 });
    expect(g.lagging).toEqual([{ name: 'Lou', missing: 3 }, { name: 'Noa', missing: 2 }, { name: 'Toi', missing: 1 }]);
  });

  it('mon défi : ce qu’il reste et qui je dépasse', () => {
    expect(myChallenge(week, 'Toi')).toEqual({
      place: 3, title: 'Encore 1 séance de muscu', detail: 'pour passer devant Alix.',
    });
    expect(myChallenge(week, 'Sam').title).toBe('Objectif atteint');
    // Il me manque 3 séances, mais une seule suffit pour doubler.
    const duo: PeriodEntry[] = [{ name: 'A', done: ['m'], muscuGoal: 4, cardioGoal: 0 }, { name: 'Toi', done: ['m'], muscuGoal: 4, cardioGoal: 0 }];
    expect(myChallenge(duo, 'Toi')).toEqual({ place: 2, title: 'Encore 1 séance de muscu', detail: 'pour passer devant A.' });
  });
});

describe('petites règles de l’onglet Amis', () => {
  it('ancienneté lisible', () => {
    const now = 1_000_000_000_000;
    expect(timeAgo(now - 20_000, now)).toBe('à l’instant');
    expect(timeAgo(now - 12 * 60_000, now)).toBe('il y a 12 min');
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe('il y a 3 h');
    expect(timeAgo(now - 2 * 86_400_000, now)).toBe('il y a 2 j');
    expect(timeAgo(now - 65 * 60_000, now)).toBe('il y a 2 h');
    expect(timeAgo(now - 10 * 86_400_000, now)).toBe('il y a 2 sem.');
    expect(timeAgo(now - 70 * 86_400_000, now)).toBe('il y a 3 mois');
    expect(timeAgo(now - 400 * 86_400_000, now)).toBe('il y a 2 ans');
  });

  it('« Motiver » après plus de 7 jours seulement', () => {
    expect(needsMotivation(7)).toBe(false);
    expect(needsMotivation(8)).toBe(true);
  });

  it('jamais plus de 3 épingles', () => {
    expect(togglePin([0, 1, 2], 5)).toEqual([0, 1, 2]);
    expect(togglePin([0, 1, 2], 1)).toEqual([0, 2]);
  });
});

describe('égalité au classement : le premier arrivé', () => {
  const p = (name: string, since?: number): PeriodEntry => ({ name, done: ['m'], muscuGoal: 3, cardioGoal: 0, since });
  it('la dernière séance la plus ancienne passe devant', () => {
    expect(rank([p('Tard', 200), p('Tôt', 100)]).map((r) => r.name)).toEqual(['Tôt', 'Tard']);
  });
  it('une séance de plus est nécessaire pour doubler, pas pour égaler', () => {
    expect(myChallenge([p('Moi', 200), p('Sam', 100)], 'Moi').title).toBe('Encore 1 séance de muscu');
  });
});
