import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  getTrainingWeeksDone,
  getFatigueCriterion,
  getEffortCriterion,
  getFiveThreeOneWeeks,
  getDeloadPlan,
  getDeloadPreview,
  getDeloadProgress,
  getRecentForm,
  shouldShowDeloadRecommendation,
  applyDeloadToWeight,
  applyDeloadToTrainingMax,
  getDeloadSetCount,
  shouldReduceSets,
  buildDeloadAcceptPatch,
  buildDeloadDismissPatch,
  buildDeloadSkipPatch,
  consumeDeloadOnSessionSave,
  reconcileExpiredDeload,
  getDeloadTargetWorkoutTypes,
  buildDeloadDeactivatePatch,
  getActiveDeload,
} from './deload';
import { AppData, SessionLog, WorkoutType, DEFAULT_APP_DATA } from './types';

function session(overrides: Partial<SessionLog> & { date: string }): SessionLog {
  return {
    id: `s-${overrides.date}-${Math.random()}`,
    workoutTypeId: 'wt1',
    workoutTypeName: 'Full body',
    sets: [],
    startTime: new Date(overrides.date + 'T10:00:00').getTime(),
    ...overrides,
  };
}

function data(overrides: Partial<AppData>): AppData {
  return { ...DEFAULT_APP_DATA, ...overrides };
}

describe('getTrainingWeeksDone', () => {
  const now = new Date('2026-06-24T12:00:00Z'); // semaine du lundi 22 juin

  it('compte les semaines avec au moins une séance, sans celle en cours', () => {
    const sessions = ['2026-06-02', '2026-06-04', '2026-06-09', '2026-06-16', '2026-06-23'].map(date => session({ date }));
    expect(getTrainingWeeksDone(sessions, undefined, now)).toBe(3);
  });

  it('une semaine sans séance ne remet pas à zéro et ne compte pas', () => {
    const sessions = ['2026-05-26', '2026-06-02', '2026-06-16'].map(date => session({ date })); // rien la semaine du 8
    expect(getTrainingWeeksDone(sessions, undefined, now)).toBe(3);
  });

  it('repart la semaine qui suit le dernier deload', () => {
    const sessions = ['2026-05-26', '2026-06-04', '2026-06-06', '2026-06-09'].map(date => session({ date }));
    expect(getTrainingWeeksDone(sessions, '2026-06-05', now)).toBe(1); // celle du 9 ; celle du 6 est dans la semaine du deload
  });

  it('vaut 0 sans séance', () => {
    expect(getTrainingWeeksDone([], undefined, now)).toBe(0);
  });
});

describe('getFatigueCriterion', () => {
  const now = new Date('2026-06-20T12:00:00');
  const weak = (date: string) => session({ date, feeling: 2 });
  const fine = (date: string) => session({ date, feeling: 3 });

  it('triggers with 3 weak sessions among the last 5', () => {
    const sessions = [weak('2026-06-19'), fine('2026-06-17'), session({ date: '2026-06-15', feeling: 1 }), fine('2026-06-12'), weak('2026-06-10')];
    expect(getFatigueCriterion(sessions, now)).toEqual({ triggered: true, weakCount: 3, ratedCount: 5 });
  });

  it('does not trigger with only 2 weak sessions among the last 5, whatever came before', () => {
    const sessions = [weak('2026-06-19'), fine('2026-06-17'), weak('2026-06-15'), fine('2026-06-12'), fine('2026-06-10'), weak('2026-06-08')];
    expect(getFatigueCriterion(sessions, now)).toMatchObject({ triggered: false, weakCount: 2 });
  });

  it('ignores a session that was only held back by a contretemps', () => {
    const sessions = [weak('2026-06-19'), weak('2026-06-17'), session({ date: '2026-06-15', feeling: 1, feelingReasons: ['contretemps'] })];
    expect(getFatigueCriterion(sessions, now).triggered).toBe(false);
  });

  it('never reads the old /10 note, nor counts a session without a feeling as weak', () => {
    const sessions = [session({ date: '2026-06-19', difficulty: 10 }), session({ date: '2026-06-17', difficulty: 10 }), session({ date: '2026-06-15', difficulty: 10 })];
    expect(getFatigueCriterion(sessions, now)).toEqual({ triggered: false, weakCount: 0, ratedCount: 0 });
  });

  it('breaks a same-day tie by startTime when picking the 5th most recent session', () => {
    // La 5e place revient à la séance de 18 h (normale) : la séance faible de 8 h reste dehors.
    const sessions = [
      weak('2026-06-19'), weak('2026-06-18'), fine('2026-06-17'), fine('2026-06-16'),
      session({ date: '2026-06-15', startTime: new Date('2026-06-15T08:00:00').getTime(), feeling: 2 }),
      session({ date: '2026-06-15', startTime: new Date('2026-06-15T18:00:00').getTime(), feeling: 3 }),
    ];
    expect(getFatigueCriterion(sessions, now).triggered).toBe(false);
  });

  it('stays quiet for 3 weeks after a deload, then speaks again', () => {
    const sessions = [weak('2026-06-19'), weak('2026-06-17'), weak('2026-06-15')];
    expect(getFatigueCriterion(sessions, now, '2026-05-31').triggered).toBe(false); // 20 jours
    expect(getFatigueCriterion(sessions, now, '2026-05-30').triggered).toBe(true); // 21 jours
  });
});

describe('getEffortCriterion', () => {
  const now = new Date('2026-06-20T12:00:00Z');
  const rated = (date: string, ...values: number[]) =>
    session({ date, exerciseDifficulty: Object.fromEntries(values.map((v, i) => [`e${i}`, v])) });

  it('élevé à partir de 9 de moyenne sur 14 jours', () => {
    expect(getEffortCriterion([rated('2026-06-19', 9, 10), rated('2026-06-15', 8)], now)).toEqual({ triggered: true, average: 9 });
    expect(getEffortCriterion([rated('2026-06-19', 9, 9), rated('2026-06-15', 8.9)], now)).toEqual({ triggered: false, average: 8.9 });
  });

  it('une seule séance notée ne suffit pas', () => {
    expect(getEffortCriterion([rated('2026-06-19', 10, 10)], now)).toEqual({ triggered: false, average: 10 });
  });

  it('ignore le 15e jour, les séances de deload et ce qui précède le dernier deload', () => {
    const sessions = [rated('2026-06-07', 7), rated('2026-06-06', 1), { ...rated('2026-06-10', 1), isDeload: true }];
    expect(getEffortCriterion(sessions, now).average).toBe(7);
    expect(getEffortCriterion(sessions, now, '2026-06-08').average).toBeNull();
  });

  it('à défaut de note d’exercice, prend la moyenne de ses séries notées', () => {
    const set = (rpe: number, extra = {}) => ({ exerciseId: 'a', exerciseName: 'Squat', setNumber: 1, reps: 5, weight: 100, completed: true, rpe, ...extra });
    const s = session({ date: '2026-06-19', sets: [set(8), set(10), set(1, { isWarmup: true }), set(1, { completed: false })] });
    expect(getEffortCriterion([s], now).average).toBe(9);
  });
});

// Programme avec un mouvement 5/3/1 par semaine donnée.
const program531 = (...weeks: (number | { week: number; skip: boolean })[]): WorkoutType[] => [{
  id: 't1', name: 'A', color: '0 0% 0%',
  exercises: weeks.map((w, i) => ({
    id: `e${i}`, name: `Mouvement ${i}`, sets: 3, reps: 5,
    method: { type: '531' as const, trainingMax: 100, currentCycle: 1, currentWeek: typeof w === 'number' ? w : w.week, skipNextDeload: typeof w === 'number' ? undefined : w.skip },
  })),
}];

describe('getFiveThreeOneWeeks', () => {
  const now = new Date('2026-06-24T12:00:00Z');

  it('déroule la semaine de la majorité des mouvements', () => {
    expect(getFiveThreeOneWeeks(data({ workoutTypes: program531(2, 2, 4) }), now, 4)).toEqual([2, 3, 4, 1]);
  });

  it('un mouvement déjà fait cette semaine compte pour la semaine faite, pas la suivante', () => {
    const done = session({ date: '2026-06-23', sets: [{ exerciseId: 'e0', exerciseName: 'Mouvement 0', setNumber: 1, reps: 5, weight: 100, completed: true }] });
    expect(getFiveThreeOneWeeks(data({ workoutTypes: program531(4), sessions: [done] }), now, 2)).toEqual([3, 4]);
  });

  it('saute la semaine 4 déjà remplacée par un deload', () => {
    expect(getFiveThreeOneWeeks(data({ workoutTypes: program531({ week: 3, skip: true }) }), now, 5)).toEqual([3, 1, 2, 3, 4]);
  });

  it('est vide sans 5/3/1', () => {
    expect(getFiveThreeOneWeeks(data({}), now)).toEqual([]);
  });
});

describe('getDeloadPlan', () => {
  const now = new Date('2026-06-24T12:00:00Z'); // mercredi, semaine du 22 juin
  // `n` semaines d'entraînement terminées avant celle-ci, une séance le mercredi.
  const weeksDone = (n: number, extra: Partial<SessionLog> = {}) => Array.from({ length: n }, (_, i) =>
    session({ date: new Date(now.getTime() - (i + 1) * 7 * 86_400_000).toISOString().slice(0, 10), ...extra }));
  const plan = (n: number, weeks: Parameters<typeof program531> = [], sessions = weeksDone(n)) =>
    getDeloadPlan(data({ sessions, workoutTypes: weeks.length ? program531(...weeks) : [] }), now);

  it('sans 5/3/1 : la 8e semaine, après 7 semaines d’entraînement', () => {
    expect(plan(6)).toMatchObject({ week: 7, due: false, date: '2026-06-29' });
    expect(plan(7)).toMatchObject({ week: 8, due: true, early: false, aligned: false });
  });

  it('au-delà de la 8e semaine, reste proposé', () => {
    expect(plan(20)).toMatchObject({ week: 21, due: true });
  });

  it('annonce la semaine prévue', () => {
    expect(plan(4)).toMatchObject({ week: 5, date: '2026-07-13' });
  });

  it('tombe sur la 2e semaine 4 du 5/3/1, pas la première', () => {
    expect(plan(3, [4])).toMatchObject({ week: 4, due: false, date: '2026-07-20', aligned: true });
    expect(plan(7, [4])).toMatchObject({ week: 8, due: true, aligned: true });
  });

  it('décalé : avance d’une semaine si la semaine 4 tombe la 7e', () => {
    expect(plan(6, [4])).toMatchObject({ week: 7, due: true, early: false, aligned: true });
  });

  it('décalé : attend une semaine si la semaine 4 tombe la 9e, jamais plus', () => {
    expect(plan(7, [3])).toMatchObject({ week: 8, due: false, aligned: true, date: '2026-06-29' });
    expect(plan(8, [3])).toMatchObject({ week: 9, due: true });
    expect(plan(7, [2])).toMatchObject({ week: 8, due: true, aligned: false });
  });

  const tired: Partial<SessionLog> = { feeling: 1 };
  const hard: Partial<SessionLog> = { exerciseDifficulty: { a: 9.5 } };
  // Effort sur 14 jours : une deuxième séance notée dans la semaine en cours.
  const withHard = (n: number, extra: Partial<SessionLog> = {}) => [...weeksDone(n, { ...hard, ...extra }), session({ date: '2026-06-23', ...hard, ...extra })];

  it('fatigue seule : dès la 6e semaine, pas avant', () => {
    expect(plan(4, [], weeksDone(4, tired))).toMatchObject({ week: 5, fatigue: true, due: false });
    expect(plan(5, [], weeksDone(5, tired))).toMatchObject({ week: 6, due: true, early: true });
  });

  it('RPE élevé seul : dès la 6e semaine, pas avant', () => {
    expect(plan(4, [], withHard(4))).toMatchObject({ highEffort: true, due: false });
    expect(plan(5, [], withHard(5))).toMatchObject({ week: 6, due: true, early: true });
  });

  it('les deux : dès la 4e semaine, pas avant', () => {
    expect(plan(2, [], withHard(2, tired))).toMatchObject({ week: 3, fatigue: true, highEffort: true, due: false });
    expect(plan(3, [], withHard(3, tired))).toMatchObject({ week: 4, due: true, early: true });
  });

  it('attend la semaine 4 du 5/3/1 quand c’est la prochaine', () => {
    expect(plan(5, [3], weeksDone(5, tired))).toMatchObject({ week: 6, due: false, aligned: true, date: '2026-06-29' });
    expect(plan(5, [1], weeksDone(5, tired))).toMatchObject({ week: 6, due: true });
  });

  it('un tonnage stable ne déclenche rien à lui seul', () => {
    const sets = [{ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps: 10, weight: 100, completed: true }];
    expect(plan(5, [], weeksDone(5, { sets })).due).toBe(false);
  });

  it('un deload commencé puis sans aucune séance ne compte pas : la proposition reste', () => {
    const active = { type: 'both' as const, intensity: 'medium' as const, pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-08', expiresAt: '2026-06-21' };
    const sessions = weeksDone(9).filter(s => s.date < '2026-06-08');
    expect(getDeloadPlan(data({ sessions, deload: { active } }), now)).toMatchObject({ week: 8, due: true });
  });

  it('un deload arrivé à sa fin fait repartir le compteur, sans attendre la séance suivante', () => {
    const sessions = [session({ date: '2026-05-01' }), session({ date: '2026-06-03', isDeload: true }), session({ date: '2026-06-15' })];
    const active = { type: 'both' as const, intensity: 'medium' as const, pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01', expiresAt: '2026-06-07' };
    expect(getDeloadPlan(data({ sessions, deload: { active } }), now).week).toBe(2);
    // Un vrai deload plus récent prime sur l'ancien resté ouvert.
    expect(getDeloadPlan(data({ sessions, deload: { active, lastDeloadCompletedAt: '2026-06-20' } }), now).week).toBe(1);
  });
});

describe('reconcileExpiredDeload', () => {
  it('closes out and stamps lastDeloadCompletedAt for a manual deload past its expiresAt', () => {
    const d = data({ sessions: [session({ date: '2026-06-02', isDeload: true })], deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01', expiresAt: '2026-06-07' } } });
    const result = reconcileExpiredDeload(d, new Date('2026-06-10'));
    expect(result?.active).toBeUndefined();
    expect(result?.lastDeloadCompletedAt).toBe('2026-06-07'); // sa vraie date de fin
  });

  it('is a no-op while the manual deload is still within its window', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01', expiresAt: '2026-06-07' } } });
    expect(reconcileExpiredDeload(d, new Date('2026-06-05'))).toBeUndefined();
  });

  it('sans aucune séance faite, referme sans rien compter', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01', expiresAt: '2026-06-07' } } });
    const result = reconcileExpiredDeload(d, new Date('2026-06-10'));
    expect(result).toBeDefined();
    expect(result?.active).toBeUndefined();
    expect(result?.lastDeloadCompletedAt).toBeUndefined();
  });

  it('referme aussi un ancien deload sans date de fin, après 14 jours', () => {
    const d = data({ sessions: [session({ date: '2026-06-02', isDeload: true })], deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01' } } });
    expect(reconcileExpiredDeload(d, new Date('2026-06-14'))).toBeUndefined();
    expect(reconcileExpiredDeload(d, new Date('2026-06-15'))?.lastDeloadCompletedAt).toBe('2026-06-14');
  });

  it('is a no-op with no active deload at all', () => {
    expect(reconcileExpiredDeload(data({}), new Date('2026-06-10'))).toBeUndefined();
  });
});

describe('shouldShowDeloadRecommendation', () => {
  const now = new Date('2026-06-24T12:00:00Z');
  const sessions = Array.from({ length: 7 }, (_, i) => session({ date: new Date(now.getTime() - (i + 1) * 7 * 86_400_000).toISOString().slice(0, 10) }));

  it('propose quand il est temps', () => {
    expect(shouldShowDeloadRecommendation(data({ sessions }), now).show).toBe(true);
    expect(shouldShowDeloadRecommendation(data({ sessions: sessions.slice(1) }), now).show).toBe(false);
  });

  it('se tait pendant un deload', () => {
    const active = { type: 'both' as const, intensity: 'medium' as const, pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-22' };
    expect(shouldShowDeloadRecommendation(data({ sessions, deload: { active } }), now).show).toBe(false);
  });

  it('« Dans une semaine » : se tait jusqu’au jour dit, puis revient', () => {
    const deload = buildDeloadDismissPatch(data({ sessions }), now);
    expect(shouldShowDeloadRecommendation(data({ sessions, deload }), new Date('2026-06-30T12:00:00Z')).show).toBe(false);
    expect(shouldShowDeloadRecommendation(data({ sessions, deload }), new Date('2026-07-01T12:00:00Z')).show).toBe(true);
  });

  it('« Pas besoin » : le compteur repart de la semaine 1', () => {
    const deload = buildDeloadSkipPatch(data({ sessions }), now);
    expect(shouldShowDeloadRecommendation(data({ sessions, deload }), now)).toMatchObject({ show: false, plan: { week: 1 } });
  });

  it('arrêter le deload : rien n’est compté comme fait, et la proposition se tait une semaine', () => {
    const d = data({ sessions });
    const started = { ...d, ...buildDeloadAcceptPatch(d, 'both', 'medium', now) };
    const stopped = { ...d, deload: buildDeloadDeactivatePatch(started, now) };
    expect(shouldShowDeloadRecommendation(stopped, now)).toMatchObject({ show: false, plan: { week: 8 } });
  });
});

describe('getRecentForm', () => {
  it('les 5 dernières séances, de la plus ancienne à la plus récente', () => {
    const sessions = [1, 3, 2, 5, 3, 1].map((feeling, i) => session({ date: `2026-06-0${i + 1}`, feeling: feeling as SessionLog['feeling'] }));
    expect(getRecentForm(sessions)).toEqual([false, true, false, false, true]);
  });
});

describe('getDeloadProgress', () => {
  it('sépare les séances faites en deload de celles qui restent', () => {
    const workoutTypes = ['a', 'b', 'c'].map(id => ({ id, name: id.toUpperCase(), color: '0 0% 0%', exercises: [] }));
    const active = { type: 'both' as const, intensity: 'medium' as const, pendingWorkoutTypeIds: ['b'], acceptedAt: '2026-06-22' };
    const sessions = [session({ date: '2026-06-23', workoutTypeId: 'a', isDeload: true }), session({ date: '2026-06-23', workoutTypeId: 'c' })];
    expect(getDeloadProgress(data({ workoutTypes, sessions, deload: { active } }), new Date('2026-06-24T12:00:00Z')))
      .toEqual([{ id: 'a', name: 'A', done: true }, { id: 'b', name: 'B', done: false }]);
  });
});

describe('getDeloadPreview', () => {
  const ex = (name: string, sets: number, weight: number, extra = {}) => ({ id: name, name, sets, reps: 8, weight, ...extra });
  const workoutTypes: WorkoutType[] = [{
    id: 't1', name: 'A', color: '0 0% 0%', exercises: [
      ex('Développé couché', 4, 60), ex('Pompes', 3, 0), ex('Rowing', 3, 50),
      ex('Squat', 3, 0, { method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 2 } }),
    ],
  }];

  it('deux exercices avant et après, puis le 5/3/1', () => {
    expect(getDeloadPreview(data({ workoutTypes }), 'both', 'medium')).toEqual([
      { name: 'Développé couché', before: '4 × 60', after: '2 × 52,5 kg' },
      { name: 'Pompes', before: '3', after: '2 séries' },
      { name: 'Squat 5/3/1', after: 'sa semaine 4' },
    ]);
  });

  it('part de la dernière charge faite, et saute un exercice qui ne change pas', () => {
    const sets = [{ exerciseId: 'Développé couché', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight: 80, completed: true }];
    expect(getDeloadPreview(data({ workoutTypes, sessions: [session({ date: '2026-06-01', workoutTypeId: 't1', sets })] }), 'charges', 'medium').slice(0, 2)).toEqual([
      { name: 'Développé couché', before: '4 × 80', after: '4 × 70 kg' },
      { name: 'Rowing', before: '3 × 50', after: '3 × 45 kg' },
    ]);
  });
});

describe('applyDeloadToWeight', () => {
  it('reduces a positive weight by the charges fraction, then rounds to the nearest step (2.5kg here)', () => {
    expect(applyDeloadToWeight(100, 'charges', 'light')).toBe(92.5); // 92 -> nearest 2.5
    expect(applyDeloadToWeight(100, 'charges', 'medium')).toBe(87.5); // 88 -> nearest 2.5
    expect(applyDeloadToWeight(100, 'both', 'light')).toBe(95); // 95 already on the grid
    expect(applyDeloadToWeight(100, 'both', 'medium')).toBe(87.5); // 88 -> nearest 2.5
    expect(applyDeloadToWeight(40, 'both', 'medium')).toBe(35); // demande de Lisa : 40 kg -> 35 kg
    expect(applyDeloadToWeight(40, 'both', 'light')).toBe(38);
  });

  it('leaves weight untouched for a volume-only deload', () => {
    expect(applyDeloadToWeight(100, 'volume', 'medium')).toBe(100);
  });

  it('increases assistance magnitude for a negative (assisted) weight, never reduces it', () => {
    // -20kg of assistance should become MORE negative (more assisted = easier), not less.
    // -20 - 20*0.08 = -21.6 -> rounds (1kg tier, |value|<40) to -22.
    const result = applyDeloadToWeight(-20, 'charges', 'light');
    expect(result).toBe(-22);
  });

  it('leaves 0 untouched', () => {
    expect(applyDeloadToWeight(0, 'charges', 'medium')).toBe(0);
  });
});

describe('applyDeloadToTrainingMax', () => {
  it('reduces by the charges fraction and rounds', () => {
    expect(applyDeloadToTrainingMax(100, 'charges', 'medium')).toBe(87.5); // 88 -> nearest 2.5
  });

  it('is untouched for volume type', () => {
    expect(applyDeloadToTrainingMax(100, 'volume', 'medium')).toBe(100);
  });

  it('reduces by the "both" fraction', () => {
    expect(applyDeloadToTrainingMax(100, 'both', 'medium')).toBe(87.5); // 100*(1-0.12)=88
  });

  it('reduces by the light-intensity fraction', () => {
    expect(applyDeloadToTrainingMax(100, 'charges', 'light')).toBe(92.5); // 100*(1-0.08)=92
  });
});

describe('getDeloadSetCount', () => {
  it('applies the medium table as given', () => {
    expect([1, 2, 3, 4, 5, 6].map(n => getDeloadSetCount(n, 'medium'))).toEqual([1, 1, 2, 2, 3, 4]);
  });

  it('applies the light table as given', () => {
    expect([1, 2, 3, 4, 5, 6].map(n => getDeloadSetCount(n, 'light'))).toEqual([1, 2, 2, 3, 4, 5]);
  });

  it('extrapolates beyond 6 sets using the ratio of the last tabulated step', () => {
    // medium table[6]=4 -> ratio 4/6, 8*4/6=5.33 -> rounds to 5.
    expect(getDeloadSetCount(8, 'medium')).toBe(5);
  });

  it('passes a non-positive set count through untouched (nothing to reduce)', () => {
    expect(getDeloadSetCount(0, 'medium')).toBe(0);
    expect(getDeloadSetCount(-1, 'medium')).toBe(-1);
  });
});

describe('shouldReduceSets', () => {
  it('reduces sets for a volume or both deload', () => {
    expect(shouldReduceSets('volume')).toBe(true);
    expect(shouldReduceSets('both')).toBe(true);
  });

  it('does not reduce sets for a charges-only deload', () => {
    expect(shouldReduceSets('charges')).toBe(false);
  });
});

describe('getDeloadTargetWorkoutTypes / buildDeloadAcceptPatch', () => {
  it('snapshots the currently active (non-hidden) workout types', () => {
    const workoutTypes: WorkoutType[] = [
      { id: 't1', name: 'A', color: '0 0% 0%', exercises: [] },
      { id: 't2', name: 'B', color: '0 0% 0%', exercises: [], hidden: true },
    ];
    expect(getDeloadTargetWorkoutTypes(data({ workoutTypes })).map(t => t.id)).toEqual(['t1']);
  });

  it('with two programs running in parallel, only targets workout types belonging to the active program', () => {
    const workoutTypes: WorkoutType[] = [
      { id: 't1', name: 'Force A', color: '0 0% 0%', exercises: [], programId: 'force' },
      { id: 't2', name: 'Force B', color: '0 0% 0%', exercises: [], programId: 'force' },
      { id: 't3', name: 'PPL Push', color: '0 0% 0%', exercises: [], programId: 'ppl' },
    ];
    const targets = getDeloadTargetWorkoutTypes(data({ workoutTypes, activeProgramId: 'force' }));
    expect(targets.map(t => t.id)).toEqual(['t1', 't2']);
  });

  it('a workout type with no programId at all is always included, regardless of which program is active', () => {
    const workoutTypes: WorkoutType[] = [
      { id: 't1', name: 'Force A', color: '0 0% 0%', exercises: [], programId: 'force' },
      { id: 't2', name: 'Unassigned', color: '0 0% 0%', exercises: [] },
    ];
    const targets = getDeloadTargetWorkoutTypes(data({ workoutTypes, activeProgramId: 'ppl' }));
    expect(targets.map(t => t.id)).toEqual(['t2']);
  });

  it('never touches a 5/3/1 exercise\'s week/cycle at accept time — only the pending list is set', () => {
    const workoutTypes: WorkoutType[] = [{
      id: 't1', name: 'A', color: '0 0% 0%',
      exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 2 } }],
    }];
    const patch = buildDeloadAcceptPatch(data({ workoutTypes }), 'both', 'medium', new Date('2026-06-24'));
    expect(patch).not.toHaveProperty('workoutTypes');
    expect(patch.deload.active?.pendingWorkoutTypeIds).toEqual(['t1']);
  });
});

describe('buildDeloadDismissPatch', () => {
  it('snoozes for 7 days', () => {
    const patch = buildDeloadDismissPatch(data({}), new Date('2026-06-20'));
    expect(patch.dismissedUntil).toBe('2026-06-27');
  });
});

describe('buildDeloadSkipPatch', () => {
  it('stamps lastDeloadCompletedAt like a real deload, so the consecutive-weeks streak restarts', () => {
    const patch = buildDeloadSkipPatch(data({}), new Date('2026-06-20'));
    expect(patch.lastDeloadCompletedAt).toBe('2026-06-20');
  });

  it('does not touch weights/sets — no `active` deload is ever set', () => {
    const patch = buildDeloadSkipPatch(data({}), new Date('2026-06-20'));
    expect(patch.active).toBeUndefined();
  });

  it('clears any pending snooze/active state from before', () => {
    const d = data({ deload: { dismissedUntil: '2026-07-01', active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01' } } });
    const patch = buildDeloadSkipPatch(d, new Date('2026-06-20'));
    expect(patch.dismissedUntil).toBeUndefined();
    expect(patch.active).toBeUndefined();
  });
});

describe('consumeDeloadOnSessionSave', () => {
  it('shrinks the pending list when a matching workout type is saved', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1', 't2'], acceptedAt: '2026-06-20' } } });
    const result = consumeDeloadOnSessionSave(d, 't1', new Date('2026-06-21'));
    expect(result.wasDeload).toBe(true);
    expect(result.deload?.active?.pendingWorkoutTypeIds).toEqual(['t2']);
  });

  it('clears the active deload and stamps lastDeloadCompletedAt once the list is empty', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20' } } });
    const result = consumeDeloadOnSessionSave(d, 't1', new Date('2026-06-21'));
    expect(result.deload?.active).toBeUndefined();
    expect(result.deload?.lastDeloadCompletedAt).toBe('2026-06-21');
  });

  it('is a no-op for a workout type not in the pending list', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20' } } });
    const result = consumeDeloadOnSessionSave(d, 't2', new Date('2026-06-21'));
    expect(result.wasDeload).toBe(false);
    expect(result.deload?.active?.pendingWorkoutTypeIds).toEqual(['t1']);
  });

  it('avec une date de fin, chaque séance n’est en deload qu’une fois', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1', 't2'], acceptedAt: '2026-06-20', expiresAt: '2026-07-03' } } });
    const first = consumeDeloadOnSessionSave(d, 't1', new Date('2026-06-22'));
    expect(first.wasDeload).toBe(true);
    expect(first.deload?.active).toMatchObject({ pendingWorkoutTypeIds: ['t2'], expiresAt: '2026-07-03' });
    expect(consumeDeloadOnSessionSave({ ...d, deload: first.deload }, 't1', new Date('2026-06-24')).wasDeload).toBe(false);
  });

  it('still counts as deload for a session logged exactly ON expiresAt (inclusive last day)', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20', expiresAt: '2026-06-26' } } });
    const result = consumeDeloadOnSessionSave(d, 't1', new Date('2026-06-26'));
    expect(result.wasDeload).toBe(true);
    expect(result.deload?.lastDeloadCompletedAt).toBe('2026-06-26');
  });

  it('clears a manual deload once a session lands after expiresAt', () => {
    const d = data({ sessions: [session({ date: '2026-06-21', isDeload: true })], deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20', expiresAt: '2026-06-26' } } });
    const result = consumeDeloadOnSessionSave(d, 't1', new Date('2026-06-27'));
    expect(result.wasDeload).toBe(false);
    expect(result.deload?.active).toBeUndefined();
    expect(result.deload?.lastDeloadCompletedAt).toBe('2026-06-26');
  });
});

describe('durée du deload', () => {
  it('14 jours au plus, premier jour compris', () => {
    expect(buildDeloadAcceptPatch(data({}), 'both', 'medium', new Date('2026-06-20')).deload.active?.expiresAt).toBe('2026-07-03');
  });
});

describe('buildDeloadDeactivatePatch', () => {
  it('clears the active deload without stamping lastDeloadCompletedAt', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20', expiresAt: '2026-06-26' } } });
    const patch = buildDeloadDeactivatePatch(d, new Date('2026-06-21'));
    expect(patch.active).toBeUndefined();
    expect(patch.lastDeloadCompletedAt).toBeUndefined();
  });
});

describe('getActiveDeload', () => {
  it('un ancien deload sans date de fin s’arrête après 14 jours', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20' } } });
    expect(getActiveDeload(d, new Date('2026-07-03'))).toBeDefined();
    expect(getActiveDeload(d, new Date('2026-07-04'))).toBeUndefined();
  });

  it('returns the active deload when there is no expiresAt', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20' } } });
    expect(getActiveDeload(d, new Date('2026-07-01'))?.pendingWorkoutTypeIds).toEqual(['t1']);
  });

  it('returns the active manual deload while within the window', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20', expiresAt: '2026-06-26' } } });
    expect(getActiveDeload(d, new Date('2026-06-26'))).toBeDefined();
  });

  it('returns undefined once a manual deload has expired, even without a session save', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20', expiresAt: '2026-06-26' } } });
    expect(getActiveDeload(d, new Date('2026-06-27'))).toBeUndefined();
  });

  it('returns undefined when there is no active deload', () => {
    expect(getActiveDeload(data({}), new Date('2026-06-27'))).toBeUndefined();
  });
});

describe('deload : ouvert à tous, absent en mode Simple', () => {
  afterEach(() => vi.unstubAllEnvs());
  const active = { ...DEFAULT_APP_DATA, deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['a'] } } } as AppData;

  it.each(['prod', 'dev'])('version %s : le deload actif est lu', channel => {
    vi.stubEnv('VITE_APP_CHANNEL', channel);
    expect(getActiveDeload(active)).toBeDefined();
  });
  it('mode Simple : ni deload actif, ni recommandation ; il revient en Complet', () => {
    const due = data({ sessions: Array.from({ length: 7 }, (_, i) => session({ date: new Date(Date.UTC(2026, 5, 20 - i * 7)).toISOString().slice(0, 10) })) });
    const now = new Date('2026-06-27');
    expect(shouldShowDeloadRecommendation(due, now).show).toBe(true);
    expect(shouldShowDeloadRecommendation({ ...due, experienceMode: 'simple' }, now).show).toBe(false);
    expect(getActiveDeload({ ...active, experienceMode: 'simple' })).toBeUndefined();
    expect(getActiveDeload({ ...active, experienceMode: 'complete' })).toBeDefined();
  });
});
