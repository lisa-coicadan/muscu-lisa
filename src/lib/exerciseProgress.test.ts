import { describe, it, expect } from 'vitest';
import { rpeTone, agoLabel, recordDelta, formatKgNumber, toIsoDay } from './exerciseProgress';

const today = new Date(2026, 10, 24); // 24 nov. 2026, heure locale

describe('rpeTone', () => {
  it.each([[6, 'easy'], [7, 'easy'], [7.5, 'medium'], [8, 'medium'], [8.5, 'medium'], [9, 'hard'], [10, 'hard']])('RPE %s → %s', (rpe, tone) => {
    expect(rpeTone(rpe)).toBe(tone);
  });
});

describe('agoLabel', () => {
  it('compte les jours calendaires', () => {
    expect(agoLabel('2026-11-12', today)).toBe('il y a 12 jours');
    expect(agoLabel('2026-11-23', today)).toBe('hier');
    expect(agoLabel('2026-11-24', today)).toBe("aujourd'hui");
  });
  it('ne dépend pas de l’heure de la journée', () => {
    expect(agoLabel('2026-11-23', new Date(2026, 10, 24, 23, 59))).toBe('hier');
    expect(agoLabel('2026-11-23', new Date(2026, 10, 24, 0, 1))).toBe('hier');
  });
  it('traverse un changement d’heure sans décalage', () => {
    expect(agoLabel('2026-10-20', new Date(2026, 9, 30))).toBe('il y a 10 jours');
  });
});

describe('recordDelta', () => {
  it('compare au meilleur d’avant la période', () => {
    const r = recordDelta([
      { date: '2026-06-01', e1rm: 100 },
      { date: '2026-09-01', e1rm: 105 },
      { date: '2026-11-12', e1rm: 107.5 },
    ], today);
    expect(r).toEqual({ delta: 7.5, since: 'window' });
  });
  it('part de la première séance quand rien n’est antérieur à la période', () => {
    expect(recordDelta([{ date: '2026-11-01', e1rm: 90 }, { date: '2026-11-20', e1rm: 95 }], today)).toEqual({ delta: 5, since: 'first' });
  });
  it('rien quand il n’y a pas de progression', () => {
    expect(recordDelta([{ date: '2026-06-01', e1rm: 110 }, { date: '2026-11-12', e1rm: 100 }], today)).toBeNull();
    expect(recordDelta([{ date: '2026-11-12', e1rm: 100 }], today)).toBeNull();
    expect(recordDelta([], today)).toBeNull();
  });
});

describe('formatKgNumber / toIsoDay', () => {
  it('met la virgule', () => {
    expect(formatKgNumber(116.7)).toBe('116,7');
    expect(formatKgNumber(100)).toBe('100');
    expect(formatKgNumber(116.6666)).toBe('116,7');
  });
  it('donne le jour local', () => {
    expect(toIsoDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
