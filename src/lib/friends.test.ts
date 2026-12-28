import { describe, it, expect } from 'vitest';
import { groupTotals, myChallenge, needsMotivation, postAge, rank, timeAgo, togglePin, type PeriodEntry } from './friends';

const week: PeriodEntry[] = [
  { name: 'Lou', done: [], muscuGoal: 2, cardioGoal: 1 },
  { name: 'Alix', done: ['m', 'm', 'm'], muscuGoal: 3, cardioGoal: 0 },
  { name: 'Moi', done: ['m', 'c', 'm'], muscuGoal: 3, cardioGoal: 1 },
  { name: 'Sam', done: ['m', 'c', 'm', 'm', 'c', 'm'], muscuGoal: 4, cardioGoal: 2 },
  { name: 'Noa', done: ['c', 'm'], muscuGoal: 2, cardioGoal: 2 },
];

describe('classement entre amis', () => {
  it('objectif atteint d’abord, le plus gros devant, puis la part accomplie', () => {
    expect(rank(week).map((r) => r.name)).toEqual(['Sam', 'Alix', 'Moi', 'Noa', 'Lou']);
  });

  it('un surplus de cardio ne compense pas la muscu manquante', () => {
    const [r] = rank([{ name: 'A', done: ['c', 'c', 'c'], muscuGoal: 2, cardioGoal: 1 }]);
    expect(r.reached).toBe(false);
    expect(r.missingMuscu).toBe(2);
  });

  it('objectif de groupe : ce qui manque, et à qui', () => {
    const g = groupTotals(rank(week));
    expect(g).toMatchObject({ goal: 20, done: 14, missing: 6 });
    expect(g.lagging).toEqual([{ name: 'Lou', missing: 3 }, { name: 'Noa', missing: 2 }, { name: 'Moi', missing: 1 }]);
  });

  it('mon défi : ce qu’il reste et qui je dépasse', () => {
    expect(myChallenge(week, 'Moi')).toEqual({
      place: 3, title: 'Encore 1 séance de muscu', detail: 'pour passer devant Alix.',
    });
    expect(myChallenge(week, 'Sam').title).toBe('Objectif atteint');
    // Il me manque 3 séances, mais une seule suffit pour doubler.
    const duo: PeriodEntry[] = [{ name: 'A', done: ['m'], muscuGoal: 4, cardioGoal: 0 }, { name: 'Moi', done: ['m'], muscuGoal: 4, cardioGoal: 0 }];
    expect(myChallenge(duo, 'Moi')).toEqual({ place: 1, title: 'Encore 1 séance de muscu', detail: 'pour passer devant A.' });
  });
});

it('défi du mois : pas encore dans le classement, la page s’affiche quand même', () => {
  expect(myChallenge(week, 'Inconnue').title).toBe('Pas encore de séance');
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

describe('date d’une séance dans le fil', () => {
  const now = new Date(2026, 11, 19, 18, 0).getTime(); // samedi
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
  it('aujourd’hui, hier, jour de la semaine, puis la date', () => {
    expect(postAge('2026-12-19', at(19, 17), now)).toBe('aujourd’hui à 17h');
    expect(postAge('2026-12-18', at(18, 17, 5), now)).toBe('hier à 17h05');
    expect(postAge('2026-12-14', at(14, 9), now)).toBe('lundi à 9h');
    expect(postAge('2026-12-12', at(12, 17), now)).toBe('12 déc. à 17h');
  });
  it('sans heure connue, le jour seulement', () => {
    expect(postAge('2026-12-18', undefined, now)).toBe('hier');
    expect(postAge('2026-12-10', undefined, now)).toBe('10 déc.');
  });
});

describe('début de période et ex æquo', () => {
  const p = (name: string, done: number, goal: number, since?: number): PeriodEntry =>
    ({ name, done: Array(done).fill('m'), muscuGoal: goal, cardioGoal: 0, since });
  const nobody = [p('A', 0, 6), p('Moi', 0, 5), p('B', 0, 3)];
  it('aucune séance : aucun rang, et le titre invite à commencer', () => {
    expect(rank(nobody).map((r) => r.place)).toEqual([0, 0, 0]);
    expect(myChallenge(nobody, 'Moi')).toEqual({ place: 0, title: 'La semaine commence, qui ouvre le bal ?', detail: '' });
    expect(myChallenge(nobody, 'Moi', 'month').title).toBe('Le mois commence, qui ouvre le bal ?');
  });
  it('même part de l’objectif : même rang, le suivant saute une place', () => {
    const list = [p('C', 1, 4), p('A', 3, 6, 2), p('B', 2, 4, 1), p('Zéro', 0, 6)];
    expect(rank(list).map((r) => [r.name, r.place])).toEqual([['A', 1], ['B', 1], ['C', 3], ['Zéro', 0]]);
  });
  it('objectif atteint : la taille départage, même taille = ex æquo', () => {
    expect(rank([p('Petit', 3, 3), p('Grand', 5, 5), p('Pareil', 5, 5)]).map((r) => r.place)).toEqual([1, 1, 3]);
  });
  it('à 0 quand d’autres ont commencé : sans rang, et le défi vise le dernier classé', () => {
    expect(myChallenge([p('A', 1, 6), p('Moi', 0, 5)], 'Moi')).toEqual({ place: 0, title: 'Encore 1 séance de muscu', detail: 'pour passer devant A.' });
  });
});
