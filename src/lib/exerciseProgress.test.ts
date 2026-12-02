import { describe, it, expect } from 'vitest';
import { rpeTone, agoLabel, recordDelta, formatKgNumber, toIsoDay, formatTonnage, tonnageTrend } from './exerciseProgress';

const today = new Date(2026, 10, 24); // 24 nov. 2026, heure locale

describe('rpeTone', () => {
  it.each([[5, 'easy'], [6, 'easy'], [6.5, 'easy'], [7, 'medium'], [7.5, 'medium'], [8, 'medium'], [8.5, 'medium'], [9, 'hard'], [10, 'hard']])('RPE %s → %s', (rpe, tone) => {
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

describe('formatTonnage', () => {
  it('sépare les milliers par une espace insécable', () => {
    expect(formatTonnage(4250)).toBe('4\u00A0250\u00A0kg');
    expect(formatTonnage(980.4)).toBe('980\u00A0kg');
    expect(formatTonnage(12000)).toBe('12\u00A0000\u00A0kg');
  });
});

describe('tonnageTrend', () => {
  it('compare les 7 derniers jours aux 7 jours d\'avant', () => {
    const trend = tonnageTrend([
      { date: '2026-11-24', tonnage: 3000 }, // aujourd'hui
      { date: '2026-11-18', tonnage: 3000 }, // il y a 6 jours : encore dans la fenêtre
      { date: '2026-11-17', tonnage: 4000 }, // il y a 7 jours : fenêtre d'avant
      { date: '2026-11-11', tonnage: 2000 }, // il y a 13 jours : fenêtre d'avant
      { date: '2026-11-10', tonnage: 9999 }, // trop ancien : ignoré
    ], today);
    expect(trend).toEqual({ current: 6000, previous: 6000, deltaPct: 0 });
  });
  it('donne une hausse et une baisse en pourcentage entier', () => {
    expect(tonnageTrend([{ date: '2026-11-24', tonnage: 5400 }, { date: '2026-11-15', tonnage: 4000 }], today)?.deltaPct).toBe(35);
    expect(tonnageTrend([{ date: '2026-11-24', tonnage: 3000 }, { date: '2026-11-15', tonnage: 4000 }], today)?.deltaPct).toBe(-25);
  });
  it('ne dit rien si une des deux fenêtres est vide', () => {
    expect(tonnageTrend([{ date: '2026-11-24', tonnage: 3000 }], today)).toBeNull();
    expect(tonnageTrend([{ date: '2026-11-15', tonnage: 3000 }], today)).toBeNull();
    expect(tonnageTrend([], today)).toBeNull();
  });
  it('ignore les séances dans le futur', () => {
    expect(tonnageTrend([{ date: '2026-11-30', tonnage: 3000 }, { date: '2026-11-15', tonnage: 4000 }], today)).toBeNull();
  });
});
