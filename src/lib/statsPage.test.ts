import { describe, it, expect } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SessionLog, type CardioSession } from './types';
import {
  activeDays, averageLevel, bucketByDayOrWeek, cardioStats, forceHistory, formatHours, mondayOf, newRecords, newRecords30d,
  plannedRows, coverage, programSplit, trendTones, tonnageComparison, volumeSegments, weekCounts, weekGrid,
} from './statsPage';

const TODAY = '2026-12-10'; // jeudi

const session = (id: string, date: string, weight: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id, date, workoutTypeId: 'a', workoutTypeName: 'Lower A', programId: 'p1', startTime: 0,
  sets: [{ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps: 5, weight, completed: true }],
  ...extra,
});
const cardio = (id: string, date: string, extra: Partial<CardioSession> = {}): CardioSession =>
  ({ id, date, activityType: 'Course à pied', durationMinutes: 30, ...extra });
const data = (extra: Partial<AppData>): AppData => ({ ...DEFAULT_APP_DATA, ...extra });

describe('durées', () => {
  it('passe en heures au-delà de 60 minutes', () => {
    expect([formatHours(45), formatHours(130.4), formatHours(3023)]).toEqual(['45 min', '2h10', '50h23']);
  });
});

describe('résumé', () => {
  it('compte muscu et cardio séparément, sur la semaine lundi-dimanche', () => {
    expect(mondayOf(TODAY)).toBe('2026-12-07');
    const d = data({ sessions: [session('1', '2026-12-06', 60), session('2', '2026-12-07', 60)], cardioSessions: [cardio('c', '2026-12-08')] });
    expect(weekCounts(d, TODAY)).toEqual({ strength: 1, cardio: 1 });
  });

  it('ne compte comme record que le dépassement d\'un record antérieur aux 30 jours', () => {
    expect(newRecords30d(data({ sessions: [session('1', '2026-12-01', 80)] }), TODAY)).toBeNull();
    expect(newRecords30d(data({ sessions: [session('1', '2026-09-01', 60), session('2', '2026-12-01', 80)] }), TODAY)).toBe(1);
    expect(newRecords30d(data({ sessions: [session('1', '2026-09-01', 80), session('2', '2026-12-01', 80)] }), TODAY)).toBe(0);
  });
});

describe('liste des records', () => {
  it('dit quel exercice, de combien à combien, et dans quelle séance', () => {
    const d = data({ sessions: [session('1', '2026-09-01', 60), session('2', '2026-12-01', 80)] });
    expect(newRecords(d, TODAY)).toMatchObject([{ name: expect.stringContaining('Squat'), sessionId: '2', date: '2026-12-01' }]);
    const [r] = newRecords(d, TODAY)!;
    expect(r.value).toBeGreaterThan(r.previous);
  });
});

describe('force', () => {
  it('garde la meilleure série de chaque séance, avec sa source', () => {
    const history = forceHistory(data({ sessions: [session('2', '2026-12-01', 70), session('1', '2026-11-01', 60)] }), 'Squat');
    expect(history.map(p => [p.sessionId, p.weight, p.reps, p.kind])).toEqual([['1', 60, 5, 'estimate'], ['2', 70, 5, 'estimate']]);
  });

  it('fait la moyenne des niveaux connus sans compter les inconnus', () => {
    expect(averageLevel([null, null])).toBeNull();
    expect(averageLevel(['novice', 'avance', null])).toEqual({ label: 'Intermédiaire', count: 2 });
  });
});

describe('volume', () => {
  it('sépare les programmes en segments distincts', () => {
    const d = data({ sessions: [session('1', '2026-11-01', 60), session('2', '2026-12-08', 60, { programId: 'p2' })] });
    expect(volumeSegments(d).map(s => s.points.length)).toEqual([1, 1]);
  });

  it('compare autant de séances ordinaires avant que dans la période, deload exclu', () => {
    const d = data({ sessions: [
      session('0', '2026-11-20', 40),
      session('1', '2026-11-27', 50),
      session('d', '2026-12-01', 20, { isDeload: true }),
      session('2', '2026-12-08', 60),
    ] });
    const result = tonnageComparison(volumeSegments(d)[0], 'week', TODAY)!;
    expect(result).toMatchObject({ total: 300, count: 1, compared: 1 });
    expect(result.deltaPct).toBeCloseTo(20); // 300 contre 250, pas contre 450
  });

  it('n\'invente pas d\'évolution avec une seule séance, ni de total sans séance', () => {
    const d = data({ sessions: [session('1', '2026-12-08', 60)] });
    expect(tonnageComparison(volumeSegments(d)[0], 'week', TODAY)!.deltaPct).toBeNull();
    expect(tonnageComparison(volumeSegments(d)[0], 'week', '2026-12-20')).toBeNull();
  });
});

describe('cardio', () => {
  it('ne transforme pas une distance absente en zéro', () => {
    const stats = cardioStats([cardio('1', '2026-12-08')], null, 'week', TODAY);
    expect(stats).toMatchObject({ minutes: 30, distanceKm: null, pace: null, paceType: null });
  });

  it('calcule l\'allure sur l\'activité comparable la plus représentée, jamais Hyrox', () => {
    const stats = cardioStats([
      cardio('1', '2026-12-07', { distanceKm: 5 }),
      cardio('2', '2026-12-08', { activityType: 'Hyrox', distanceKm: 8 }),
      cardio('3', '2026-12-09', { activityType: 'Hyrox', distanceKm: 8 }),
    ], null, 'week', TODAY);
    expect(stats.paceType).toBe('Course à pied');
    expect(stats.pace).toBeCloseTo(6);
    expect(stats.distanceKm).toBe(21);
  });

  it('fait 7 jours sur la semaine, des semaines au-delà', () => {
    const items = [{ date: '2026-12-08' }];
    expect(bucketByDayOrWeek(items, () => 1, 'week', TODAY)).toHaveLength(7);
    expect(bucketByDayOrWeek(items, () => 1, 'month', TODAY).map(b => b.value)).toEqual([0, 0, 0, 1]);
  });
});

describe('régularité', () => {
  const types = [
    { id: 'a', name: 'A', color: '', exercises: [] },
    { id: 'b', name: 'B', color: '', exercises: [] },
  ];

  it('compte un jour une seule fois, même avec muscu et cardio', () => {
    const d = data({ sessions: [session('1', '2026-12-08', 60)], cardioSessions: [cardio('c', '2026-12-08')] });
    expect(activeDays(d, 'week', TODAY)).toBe(1);
    expect(weekGrid(d, 'month', TODAY)).toHaveLength(4);
    expect(weekGrid(d, 'week', TODAY)[0][1]).toMatchObject({ date: '2026-12-08' });
  });

  it('ne juge l\'équilibre qu\'avec assez de séances', () => {
    const one = data({ workoutTypes: types, sessions: [session('1', '2026-12-08', 60)] });
    expect(programSplit(one, 'week', TODAY).balance).toBeNull();
    const two = data({ workoutTypes: types, sessions: [session('1', '2026-12-08', 60), session('2', '2026-12-09', 60, { workoutTypeId: 'b' })] });
    expect(programSplit(two, 'week', TODAY).balance).toBe('Équilibrée');
  });
});

describe('prévu / réalisé', () => {
  it('ne compte que les séances qui ont gardé le prévu, et le dit', () => {
    const plan = [{ exerciseId: 'e', name: 'Squat', reps: [5, 5] }];
    const result = plannedRows([session('old', '2026-12-07', 60), session('new', '2026-12-08', 60, { plan })], 'week', TODAY);
    expect(result).toMatchObject({ total: 2, setsDone: 1, setsPlanned: 2, exercisesDone: 1, repsDone: 5, repsPlanned: 10 });
    expect(coverage(result.rows.length, result.total)).toBe('données pour 1 séance sur 2');
  });
});

describe('couleur d\'une évolution', () => {
  it('juge chaque point face au précédent comparable, et à l\'envers pour l\'allure', () => {
    expect(trendTones([10, 12, null, 11, 11])).toEqual(['blue', 'success', 'blue', 'danger', 'blue']);
    expect(trendTones([6, 5.5, 5.8], true)).toEqual(['blue', 'success', 'danger']);
  });
});
