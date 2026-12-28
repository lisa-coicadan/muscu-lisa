import { describe, it, expect } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SessionLog, type CardioSession } from './types';
import { latestRecord } from './exerciseProgress';
import {
  olderRecords, averageGain, averageLevel, equipmentChanges, bucketByDayOrWeek, cardioStats, forceHistory, formatHours, mondayOf, newRecords, newRecords30d,
  plannedRows, coverage, programSplit, goalWeeks, longestPause, neglectedType, totalTonnage, volumeSegments, weekCounts, inPeriod,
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

describe('record égalé', () => {
  it('la date est celle de la dernière fois, et « avant » reste le record battu', () => {
    const d = data({ sessions: [session('1', '2026-01-01', 60), session('2', '2026-02-01', 80), session('3', '2026-03-01', 75), session('4', '2026-12-01', 80), session('5', '2026-12-05', 70)] });
    const [r] = olderRecords(d, TODAY, 'all');
    expect([r.date, r.sessionId]).toEqual(['2026-12-01', '4']);
    expect(r.previous).toBe(forceHistory(d, 'Squat')[0].value);
  });
  it('même 1RM estimé avec une autre charge, ou même charge malgré une autre pesée', () => {
    const list = [{ date: 'a', weight: 100, reps: 3, v: 110 }, { date: 'b', weight: 104, reps: 2, v: 110 }, { date: 'c', weight: 100, reps: 2, v: 107 }];
    expect(latestRecord(list, x => x.v)!.latest.date).toBe('b');
    expect(latestRecord([...list, { date: 'd', weight: 100, reps: 3, v: 109.8 }], x => x.v)).toMatchObject({ best: { v: 110 }, latest: { date: 'd' } });
  });
});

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

  it('ne compte comme record que le dépassement d\'un record des 30 jours d\'avant', () => {
    expect(newRecords30d(data({ sessions: [session('1', '2026-12-01', 80)] }), TODAY)).toBeNull();
    expect(newRecords30d(data({ sessions: [session('1', '2026-11-01', 60), session('2', '2026-12-01', 80)] }), TODAY)).toBe(1);
    // Plus vieux que les 30 jours d'avant : rien à comparer ; et « Tout » n'a pas de période d'avant.
    expect(newRecords30d(data({ sessions: [session('1', '2026-09-01', 60), session('2', '2026-12-01', 80)] }), TODAY)).toBeNull();
    expect(newRecords(data({ sessions: [session('1', '2026-11-01', 60), session('2', '2026-12-01', 80)] }), TODAY, 'all')).toBeNull();
    expect(newRecords30d(data({ sessions: [session('1', '2026-11-01', 80), session('2', '2026-12-01', 80)] }), TODAY)).toBe(0);
  });
});

describe('liste des records', () => {
  it('dit quel exercice, de combien à combien, et dans quelle séance', () => {
    const d = data({ sessions: [session('1', '2026-11-01', 60), session('2', '2026-12-01', 80)] });
    expect(newRecords(d, TODAY)).toMatchObject([{ name: expect.stringContaining('Squat'), sessionId: '2', date: '2026-12-01' }]);
    const [r] = newRecords(d, TODAY)!;
    expect(r.value).toBeGreaterThan(r.previous);
  });
});

describe('gain moyen', () => {
  const p = (date: string, value: number) => ({ date, value, kind: 'estimate' as const });
  it('moyenne en kg les mouvements comparables, ignore les autres', () => {
    expect(averageGain([[p('2026-11-01', 80), p('2026-12-01', 85)], [p('2026-11-01', 50), p('2026-12-01', 49)], [p('2026-12-01', 40)]], TODAY))
      .toEqual({ kg: 2, count: 2 });
    expect(averageGain([[p('2026-12-01', 40)]], TODAY)).toBeNull();
    // Seuls les 30 jours d'avant servent de repère : un record plus ancien ne compte pas.
    expect(averageGain([[p('2026-09-01', 100), p('2026-11-01', 80), p('2026-12-01', 85)]], TODAY)).toEqual({ kg: 5, count: 1 });
    expect(averageGain([[p('2026-09-01', 80), p('2026-12-01', 85)]], TODAY)).toBeNull();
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
  it('réunit la même séance d\'un programme à l\'autre, mais pas deux séances distinctes d\'un programme', () => {
    const named = (id: string, date: string, name: string, programId: string, type: string) =>
      session(id, date, 60, { workoutTypeName: name, programId, workoutTypeId: type });
    const merged = data({ sessions: [named('1', '2026-11-01', 'Pull A', 'p1', 'x'), named('2', '2026-12-08', 'pull', 'p2', 'y')] });
    expect(volumeSegments(merged).map(s => s.points.length)).toEqual([2]);
    const apart = data({ sessions: [named('1', '2026-11-01', 'Pull A', 'p1', 'x'), named('2', '2026-11-03', 'Pull B', 'p1', 'y'), named('3', '2026-12-08', 'Pull A', 'p2', 'z')] });
    expect(volumeSegments(apart).map(s => s.points.length)).toEqual([2, 1]);
  });

  it('additionne tout le tonnage de la période, face à la période d\'avant', () => {
    const d = data({ sessions: [
      session('0', '2026-11-01', 40),
      session('d', '2026-12-01', 20, { isDeload: true }),
      session('3', '2026-12-08', 60),
    ] });
    const result = totalTonnage(volumeSegments(d), 'month', TODAY)!;
    expect(result.total).toBe(400);
    expect(result.deltaPct).toBeCloseTo((400 - 200) / 200 * 100);
  });

  it('n\'invente pas d\'évolution sans période d\'avant ni sur « Tout », ni de total sans séance', () => {
    const d = data({ sessions: [session('1', '2026-12-08', 60)] });
    expect(totalTonnage(volumeSegments(d), 'week', TODAY)!.deltaPct).toBeNull();
    expect(totalTonnage(volumeSegments(d), 'all', TODAY)!.deltaPct).toBeNull();
    expect(totalTonnage(volumeSegments(d), 'week', '2026-12-20')).toBeNull();
  });

  it('garde une seule courbe quand la séance est renommée', () => {
    const d = data({
      workoutTypes: [{ id: 'a', name: 'Squat lourd', color: '', exercises: [] }],
      sessions: [session('1', '2026-11-01', 60), session('2', '2026-12-08', 60, { workoutTypeName: 'Squat lourd' })],
    });
    expect(volumeSegments(d).map(s => [s.typeName, s.points.length])).toEqual([['Squat lourd', 2]]);
  });

  it('signale un matériel différent, et rien quand il est le même', () => {
    const smith = session('2', '2026-12-08', 60);
    smith.sets[0].equipment = 'smith';
    expect(equipmentChanges(smith, session('1', '2026-11-01', 60))).toEqual(['Squat : Smith au lieu de Barre']);
    expect(equipmentChanges(session('2', '2026-12-08', 70), session('1', '2026-11-01', 60))).toEqual([]);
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
    expect(bucketByDayOrWeek(items, () => 1, 'month', TODAY).map(b => b.value)).toEqual([0, 0, 0, 0, 1]);
    // 7 jours glissants : le jeudi, le vendredi d'avant compte encore.
    expect([inPeriod('2026-12-04', 'week', TODAY), inPeriod('2026-12-03', 'week', TODAY)]).toEqual([true, false]);
  });
});

describe('régularité', () => {
  const types = [
    { id: 'a', name: 'A', color: '', exercises: [] },
    { id: 'b', name: 'B', color: '', exercises: [] },
  ];

  it('compte les semaines tenues, la série en cours, sans condamner la semaine pas finie', () => {
    const d = data({ weeklyGoal: 1, sessions: [session('1', '2026-11-17', 60), session('2', '2026-11-24', 60), session('3', '2026-12-01', 60)] });
    expect(goalWeeks(d, 'month', TODAY)).toEqual({ hit: 3, total: 3, streak: 3, best: 3 });
    expect(goalWeeks({ ...d, weeklyGoal: 2 }, 'week', TODAY)).toEqual({ hit: 0, total: 1, streak: 0, best: 0 });
  });

  it('mesure la plus longue pause et la séance délaissée', () => {
    const d = data({ workoutTypes: types, sessions: [session('1', '2026-12-01', 60), session('2', '2026-12-08', 60, { workoutTypeId: 'b' })] });
    expect(longestPause(d, 'all', TODAY)).toBe(6);
    expect(neglectedType(d, TODAY)).toEqual({ name: 'A', days: 9 });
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
    expect(result).toMatchObject({ total: 2, setsDone: 1, setsPlanned: 2, exercisesDone: 0, partial: 1, repsDone: 5, repsPlanned: 10 });
    expect(coverage(result.rows.length, result.total)).toBe('données pour 1 séance sur 2');
  });
});


describe('Semaines à l\'objectif : meilleure série', () => {
  it('garde la plus longue suite même après une semaine ratée', () => {
    const dates = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-11-30'];
    const data = { weeklyGoal: 1, sessions: dates.map((date, i) => ({ id: `${i}`, date, sets: [] })) } as never;
    expect(goalWeeks(data, 'month', '2026-12-10')).toMatchObject({ streak: 1, best: 3 });
  });
});
