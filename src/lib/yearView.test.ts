import { describe, it, expect } from 'vitest';
import type { AppData, SessionLog } from './types';
import { datesOfYear, elapsedDays, filterYear, monthColumns, yearColumns, yearDays, yearRange, yearTotals } from './yearView';

const session = (date: string, extra: Partial<SessionLog> = {}): SessionLog =>
  ({ id: date + Math.random(), date, workoutTypeId: 'p', workoutTypeName: 'Push', sets: [], ...extra }) as SessionLog;
const run = (date: string) => ({ id: `c${date}`, date, activityType: 'Course à pied' as const, durationMinutes: 30 });
const TODAY = '2026-12-29';
const data: Pick<AppData, 'sessions' | 'cardioSessions' | 'plannedSessions'> = {
  sessions: [
    session('2025-11-03'), session('2026-03-02'), session('2026-03-02'), session('2026-03-04', { isDeload: true }),
    session('2026-03-06', { cardio: [{ id: 'k', machine: 'Escaliers', durationMinutes: 40 }] }),
    session('2026-03-09', { cardio: [{ id: 'k', machine: 'Escaliers', durationMinutes: 1 }] }),
  ],
  cardioSessions: [run('2026-03-04'), run('2026-03-07')],
  plannedSessions: [
    { id: 'a', date: '2026-12-31', workoutTypeId: 'p' }, { id: 'b', date: '2026-12-30', workoutTypeId: '', cardio: { activityType: 'Natation' } },
    { id: 'c', date: '2026-12-01', workoutTypeId: 'p' }, { id: 'd', date: '2027-01-02', workoutTypeId: 'p' },
  ],
};

describe('yearDays', () => {
  const days = yearDays(data, 2026, TODAY, false);
  it('compte la muscu et le cardio de cette année seulement', () => {
    expect(days['2026-03-02']).toEqual({ strength: 2, cardio: 0 });
    expect(days['2026-03-07']).toEqual({ strength: 0, cardio: 1 });
    expect(days['2025-11-03']).toBeUndefined();
  });
  it('deload et cardio le même jour ; jamais de deload en mode Simple', () => {
    expect(days['2026-03-04']).toEqual({ strength: 1, cardio: 1, deload: true });
    expect(yearDays(data, 2026, TODAY, true)['2026-03-04'].deload).toBeUndefined();
  });
  it('le cardio de fin de séance compte comme dans l’objectif du mois : seulement s’il est assez long', () => {
    expect(days['2026-03-06']).toEqual({ strength: 1, cardio: 1 });
    expect(days['2026-03-09']).toEqual({ strength: 1, cardio: 0 });
  });
  it('le prévu : à venir seulement, et sans compter comme une séance', () => {
    expect(days['2026-12-31'].planned).toBe('strength');
    expect(days['2026-12-30'].planned).toBe('cardio');
    expect(days['2026-12-01']).toBeUndefined();
    expect(yearTotals(days)).toEqual({ strength: 5, cardio: 3, total: 8, trainedDays: 5 });
  });
  it('un jour prévu puis fait n’est plus « prévu »', () => {
    const done = yearDays({ ...data, sessions: [session(TODAY)], plannedSessions: [{ id: 'x', date: TODAY, workoutTypeId: 'p' }] }, 2026, TODAY, false);
    expect(done[TODAY]).toEqual({ strength: 1, cardio: 0 });
  });
  it('les filtres changent les points et les chiffres', () => {
    expect(yearTotals(filterYear(days, 'strength'))).toEqual({ strength: 5, cardio: 0, total: 5, trainedDays: 4 });
    const cardio = filterYear(days, 'cardio');
    expect(yearTotals(cardio)).toEqual({ strength: 0, cardio: 3, total: 3, trainedDays: 3 });
    expect(cardio['2026-03-04'].deload).toBeUndefined();
    expect(cardio['2026-12-31']).toBeUndefined();
    expect(cardio['2026-12-30'].planned).toBe('cardio');
  });
});

describe('repères de l’année', () => {
  it('jours passés, seulement pour l’année en cours', () => {
    expect(elapsedDays(2026, TODAY)).toBe(363);
    expect(elapsedDays(2026, '2026-01-01')).toBe(1);
    expect(elapsedDays(2025, TODAY)).toBeNull();
  });
  it('de la première séance à cette année', () => {
    expect(yearRange(data, TODAY)).toEqual({ first: 2025, last: 2026 });
    expect(yearRange({ sessions: [] }, TODAY)).toEqual({ first: 2026, last: 2026 });
  });
  it('toutes les dates, année bissextile comprise', () => {
    expect(datesOfYear(2026)).toHaveLength(365);
    expect(datesOfYear(2028)).toHaveLength(366);
  });
  it('les mois se suivent sans trou, du premier au dernier jour', () => {
    [2026, 2028].forEach(y => {
      const months = monthColumns(y);
      expect(months[0].start).toBe(0);
      expect(months[11].end).toBe(yearColumns(y));
      months.slice(1).forEach((m, i) => expect(m.start).toBe(months[i].end));
      months.forEach(m => expect(m.end - m.start).toBeGreaterThanOrEqual(4));
    });
  });
});
