import { describe, it, expect } from 'vitest';
import {
  getConsecutiveTrainingWeeks,
  getFatigueCriterion,
  getTonnageStagnationCriterion,
  getFiveThreeOneCurrentWeek,
  evaluateDeloadCriteria,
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
  buildManualDeloadPatch,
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

describe('getConsecutiveTrainingWeeks', () => {
  it('counts trailing consecutive weeks with at least one session', () => {
    // Mondays: 2026-06-01, 06-08, 06-15, 06-22 (4 consecutive weeks)
    const sessions = [
      session({ date: '2026-06-02' }),
      session({ date: '2026-06-09' }),
      session({ date: '2026-06-16' }),
      session({ date: '2026-06-23' }),
    ];
    expect(getConsecutiveTrainingWeeks(sessions, undefined)).toBe(4);
  });

  it('stops at a gap week', () => {
    const sessions = [
      session({ date: '2026-06-02' }), // week of 06-01
      session({ date: '2026-06-23' }), // week of 06-22, gap in between
    ];
    expect(getConsecutiveTrainingWeeks(sessions, undefined)).toBe(1);
  });

  it('only counts sessions after the given date', () => {
    const sessions = [
      session({ date: '2026-05-01' }),
      session({ date: '2026-06-02' }),
      session({ date: '2026-06-09' }),
    ];
    expect(getConsecutiveTrainingWeeks(sessions, '2026-05-15')).toBe(2);
  });

  it('returns 0 with no sessions', () => {
    expect(getConsecutiveTrainingWeeks([], undefined)).toBe(0);
  });
});

describe('getFatigueCriterion', () => {
  const now = new Date('2026-06-20T12:00:00');

  it('triggers avgTrue with >=4 rated sessions in the last 14 days averaging >=7.8', () => {
    const sessions = [
      session({ date: '2026-06-19', difficulty: 8 }),
      session({ date: '2026-06-17', difficulty: 8 }),
      session({ date: '2026-06-15', difficulty: 7.5 }),
      session({ date: '2026-06-10', difficulty: 7.7 }),
    ];
    const result = getFatigueCriterion(sessions, now);
    expect(result.avgTrue).toBe(true);
    expect(result.avgValue).toBeCloseTo(7.8, 1);
  });

  it('does not trigger avgTrue with fewer than 4 rated sessions', () => {
    const sessions = [
      session({ date: '2026-06-19', difficulty: 10 }),
      session({ date: '2026-06-17', difficulty: 10 }),
      session({ date: '2026-06-15', difficulty: 10 }),
    ];
    expect(getFatigueCriterion(sessions, now).avgTrue).toBe(false);
  });

  it('triggers consecutiveTrue with the 3 most recent rated sessions all >= 8.5', () => {
    const sessions = [
      session({ date: '2026-06-01', difficulty: 3 }),
      session({ date: '2026-06-10', difficulty: 9 }),
      session({ date: '2026-06-15', difficulty: 8.5 }),
      session({ date: '2026-06-19', difficulty: 9.5 }),
    ];
    expect(getFatigueCriterion(sessions, now).consecutiveTrue).toBe(true);
  });

  it('does not trigger consecutiveTrue if any of the last 3 is below 8.5', () => {
    const sessions = [
      session({ date: '2026-06-10', difficulty: 9 }),
      session({ date: '2026-06-15', difficulty: 5 }),
      session({ date: '2026-06-19', difficulty: 9.5 }),
    ];
    expect(getFatigueCriterion(sessions, now).consecutiveTrue).toBe(false);
  });

  it('breaks a same-day tie by startTime when picking the 3rd of the "3 most recent" sessions', () => {
    // Two sessions share the newest date (both take slots 1-2 regardless of order between
    // them). Two more share an OLDER date — the 3rd slot must go to whichever of that pair
    // was logged LATER in the day, not whichever was inserted first in the array.
    const sessions = [
      session({ date: '2026-06-19', difficulty: 9 }),
      session({ date: '2026-06-19', difficulty: 9 }),
      session({ date: '2026-06-15', startTime: new Date('2026-06-15T08:00:00').getTime(), difficulty: 9 }),
      session({ date: '2026-06-15', startTime: new Date('2026-06-15T18:00:00').getTime(), difficulty: 3 }),
    ];
    // The 3rd slot goes to the 18:00 session (difficulty 3) — below 8.5, so the streak breaks.
    // A tie-break bug that fell back to array/insertion order would instead pick the 08:00
    // session (difficulty 9) and wrongly report consecutiveTrue: true.
    expect(getFatigueCriterion(sessions, now).consecutiveTrue).toBe(false);
  });

  it('does not trigger avgTrue at exactly 7.7 (just under the 7.8 threshold), with 4 valid sessions', () => {
    const sessions = [
      session({ date: '2026-06-19', difficulty: 8 }),
      session({ date: '2026-06-17', difficulty: 8 }),
      session({ date: '2026-06-15', difficulty: 7.5 }),
      session({ date: '2026-06-10', difficulty: 7.3 }),
    ];
    const result = getFatigueCriterion(sessions, now);
    expect(result.avgValue).toBe(7.7);
    expect(result.avgTrue).toBe(false);
  });
});

describe('getFatigueCriterion — 14-day window boundary (FATIGUE_WINDOW_DAYS)', () => {
  const now = new Date('2026-06-20T12:00:00');

  it('includes a session exactly 13 days old', () => {
    const sessions = [
      session({ date: '2026-06-19', difficulty: 8 }),
      session({ date: '2026-06-18', difficulty: 8 }),
      session({ date: '2026-06-17', difficulty: 8 }),
      session({ date: '2026-06-07', difficulty: 8 }), // 13 days before now
    ];
    expect(getFatigueCriterion(sessions, now).avgValue).toBe(8);
  });

  it('excludes a session exactly 14 days old, leaving avgValue null (only 3 count)', () => {
    const sessions = [
      session({ date: '2026-06-19', difficulty: 8 }),
      session({ date: '2026-06-18', difficulty: 8 }),
      session({ date: '2026-06-17', difficulty: 8 }),
      session({ date: '2026-06-06', difficulty: 8 }), // 14 days before now
    ];
    expect(getFatigueCriterion(sessions, now).avgValue).toBeNull();
  });
});

describe('getTonnageStagnationCriterion', () => {
  const now = new Date('2026-06-29T12:00:00');
  const set = (weight: number, reps: number) => ({ exerciseId: 'e1', exerciseName: 'Squat', setNumber: 1, reps, weight, completed: true });

  it('detects stagnation when tonnage change is within +-2%, and reports the percentage', () => {
    const sessions = [
      session({ date: '2026-06-25', sets: [set(100, 10)] }), // window A: 1000
      session({ date: '2026-06-11', sets: [set(101, 10)] }), // window B: 1010 (~-1%)
    ];
    const result = getTonnageStagnationCriterion(sessions, [], now);
    expect(result.stagnant).toBe(true);
    expect(result.pctChange).toBe(-1);
  });

  it('does not detect stagnation with a real change', () => {
    const sessions = [
      session({ date: '2026-06-25', sets: [set(150, 10)] }),
      session({ date: '2026-06-11', sets: [set(100, 10)] }),
    ];
    const result = getTonnageStagnationCriterion(sessions, [], now);
    expect(result.stagnant).toBe(false);
    expect(result.pctChange).toBe(50);
  });

  it('returns false with a null pctChange when there is no data in the prior window', () => {
    const sessions = [session({ date: '2026-06-25', sets: [set(100, 10)] })];
    const result = getTonnageStagnationCriterion(sessions, [], now);
    expect(result.stagnant).toBe(false);
    expect(result.pctChange).toBeNull();
  });

  it('is stagnant at exactly +2% (on the threshold)', () => {
    const sessions = [
      session({ date: '2026-06-24', sets: [set(1020, 1)] }), // day 5 -> window A: 1020
      session({ date: '2026-06-09', sets: [set(1000, 1)] }), // day 20 -> window B: 1000
    ];
    const result = getTonnageStagnationCriterion(sessions, [], now);
    expect(result.pctChange).toBe(2);
    expect(result.stagnant).toBe(true);
  });

  it('is no longer stagnant at +2.1% (just past the threshold)', () => {
    const sessions = [
      session({ date: '2026-06-24', sets: [set(1021, 1)] }), // day 5 -> window A: 1021
      session({ date: '2026-06-09', sets: [set(1000, 1)] }), // day 20 -> window B: 1000
    ];
    const result = getTonnageStagnationCriterion(sessions, [], now);
    expect(result.pctChange).toBe(2.1);
    expect(result.stagnant).toBe(false);
  });

  it('counts day 13 in window A, not window B', () => {
    const sessions = [
      session({ date: '2026-06-16', sets: [set(500, 1)] }), // day 13 -> window A
      session({ date: '2026-06-09', sets: [set(1000, 1)] }), // day 20 -> window B
    ];
    const result = getTonnageStagnationCriterion(sessions, [], now);
    expect(result.pctChange).toBe(-50); // (500-1000)/1000
  });

  it('counts day 14 in window B, not window A', () => {
    const sessions = [
      session({ date: '2026-06-15', sets: [set(500, 1)] }), // day 14 -> window B, not A
      session({ date: '2026-06-09', sets: [set(1000, 1)] }), // day 20 -> window B
    ];
    const result = getTonnageStagnationCriterion(sessions, [], now);
    expect(result.pctChange).toBe(-100); // window A empty (0), window B = 500+1000=1500
  });

  it('counts day 27 in window B', () => {
    const sessions = [
      session({ date: '2026-06-24', sets: [set(200, 1)] }), // day 5 -> window A
      session({ date: '2026-06-02', sets: [set(500, 1)] }), // day 27 -> window B
    ];
    const result = getTonnageStagnationCriterion(sessions, [], now);
    expect(result.pctChange).toBe(-60); // (200-500)/500
  });

  it('excludes day 28 entirely (past window B), leaving pctChange null when nothing else is in window B', () => {
    const sessions = [
      session({ date: '2026-06-24', sets: [set(200, 1)] }), // day 5 -> window A
      session({ date: '2026-06-01', sets: [set(500, 1)] }), // day 28 -> outside both windows
    ];
    const result = getTonnageStagnationCriterion(sessions, [], now);
    expect(result.pctChange).toBeNull();
  });
});

describe('getFiveThreeOneCurrentWeek', () => {
  it('finds the week from the first 531 exercise', () => {
    const workoutTypes: WorkoutType[] = [{
      id: 't1', name: 'A', color: '0 0% 0%',
      exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 3 } }],
    }];
    expect(getFiveThreeOneCurrentWeek(workoutTypes)).toBe(3);
  });

  it('returns null with no 531 exercise', () => {
    const workoutTypes: WorkoutType[] = [{ id: 't1', name: 'A', color: '0 0% 0%', exercises: [] }];
    expect(getFiveThreeOneCurrentWeek(workoutTypes)).toBeNull();
  });
});

describe('evaluateDeloadCriteria reasons', () => {
  it('states the fatigue-avg window explicitly, not just the value', () => {
    const now = new Date('2026-06-29T12:00:00');
    const sessions = [
      session({ date: '2026-06-25', difficulty: 8 }),
      session({ date: '2026-06-22', difficulty: 8 }),
      session({ date: '2026-06-19', difficulty: 7.5 }),
      session({ date: '2026-06-16', difficulty: 8.5 }),
    ];
    const { reasons } = evaluateDeloadCriteria(data({ sessions }), now);
    expect(reasons).toContain('Moyenne RPE des 2 dernières semaines : 8,0');
  });

  it('states the tonnage stagnation percentage explicitly, not just a generic label', () => {
    const now = new Date('2026-06-29T12:00:00');
    const set = (weight: number, reps: number) => ({ exerciseId: 'e1', exerciseName: 'Squat', setNumber: 1, reps, weight, completed: true });
    const sessions = [
      session({ date: '2026-06-25', sets: [set(100, 10)] }), // window A: 1000
      session({ date: '2026-06-11', sets: [set(101, 10)] }), // window B: 1010 (~-1%)
    ];
    const { reasons } = evaluateDeloadCriteria(data({ sessions }), now);
    expect(reasons.some(r => r.includes('%') && r.includes('Progression ralentie'))).toBe(true);
  });

  it('frames the time criterion relative to the last deload once one has happened', () => {
    const now = new Date('2026-07-20T12:00:00');
    const sessions = [
      session({ date: '2026-06-23' }), session({ date: '2026-06-30' }),
      session({ date: '2026-07-07' }), session({ date: '2026-07-14' }),
    ];
    const withoutDeload = evaluateDeloadCriteria(data({ sessions }), now);
    expect(withoutDeload.reasons).toContain('4 semaines d\'entraînement consécutives');

    const withDeload = evaluateDeloadCriteria(data({ sessions, deload: { lastDeloadCompletedAt: '2026-06-01' } }), now);
    expect(withDeload.reasons).toContain('4 semaines depuis ton dernier deload');
  });

  it('falls back to an expired manual deload\'s expiresAt when it was never consumed by a matching session, resetting the count', () => {
    // A manual deload ran 2026-06-01..2026-06-07 but she never logged a session for its
    // pending workout type before it lapsed — consumeDeloadOnSessionSave's expiry branch
    // never actually ran, so lastDeloadCompletedAt was never stamped in storage.
    const d = data({
      sessions: [
        session({ date: '2026-05-01' }), // before the deload — must NOT count
        session({ date: '2026-06-15' }), session({ date: '2026-06-22' }),
      ],
      deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01', expiresAt: '2026-06-07' } },
    });
    const { timeWeeks } = evaluateDeloadCriteria(d, new Date('2026-06-25T12:00:00'));
    expect(timeWeeks).toBe(2);
  });

  it('prefers a real, more recent lastDeloadCompletedAt over an older expired-manual-deload date', () => {
    // A manual deload expired 2026-06-07 (never consumed), but a REAL deload has completed
    // since then, on 2026-06-20 — the count must restart from the real, later date, not the
    // stale expired one, even though both are "in the past".
    const d = data({
      sessions: [
        session({ date: '2026-06-15' }), // before the real deload — must NOT count
        session({ date: '2026-06-22' }), // after the real deload — counts
      ],
      deload: {
        lastDeloadCompletedAt: '2026-06-20',
        active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01', expiresAt: '2026-06-07' },
      },
    });
    const { timeWeeks } = evaluateDeloadCriteria(d, new Date('2026-06-25T12:00:00'));
    expect(timeWeeks).toBe(1);
  });
});

describe('evaluateDeloadCriteria — time threshold boundary', () => {
  it('does not trigger `time` at exactly 3 consecutive weeks (just under the 4-week threshold)', () => {
    const sessions = [
      session({ date: '2026-06-30' }), session({ date: '2026-07-07' }), session({ date: '2026-07-14' }),
    ];
    const { time, timeWeeks } = evaluateDeloadCriteria(data({ sessions }), new Date('2026-07-20'));
    expect(timeWeeks).toBe(3);
    expect(time).toBe(false);
  });
});

describe('reconcileExpiredDeload', () => {
  it('closes out and stamps lastDeloadCompletedAt for a manual deload past its expiresAt', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01', expiresAt: '2026-06-07' } } });
    const result = reconcileExpiredDeload(d, new Date('2026-06-10'));
    expect(result?.active).toBeUndefined();
    expect(result?.lastDeloadCompletedAt).toBe('2026-06-10');
  });

  it('is a no-op while the manual deload is still within its window', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01', expiresAt: '2026-06-07' } } });
    expect(reconcileExpiredDeload(d, new Date('2026-06-05'))).toBeUndefined();
  });

  it('is a no-op for a recommendation-accept deload (no expiresAt) — consumed type-by-type instead', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-01' } } });
    expect(reconcileExpiredDeload(d, new Date('2026-07-01'))).toBeUndefined();
  });

  it('is a no-op with no active deload at all', () => {
    expect(reconcileExpiredDeload(data({}), new Date('2026-06-10'))).toBeUndefined();
  });
});

describe('shouldShowDeloadRecommendation', () => {
  it('holds back a time-only trigger until the 5/3/1 reaches week 4', () => {
    const sessions = [
      session({ date: '2026-06-02' }), session({ date: '2026-06-09' }),
      session({ date: '2026-06-16' }), session({ date: '2026-06-23' }),
    ];
    const workoutTypes: WorkoutType[] = [{
      id: 't1', name: 'A', color: '0 0% 0%',
      exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 2 } }],
    }];
    const result = shouldShowDeloadRecommendation(data({ sessions, workoutTypes }), new Date('2026-06-24'));
    expect(result.criteria.time).toBe(true);
    expect(result.show).toBe(false);
  });

  it('shows once the 5/3/1 reaches week 4', () => {
    const sessions = [
      session({ date: '2026-06-02' }), session({ date: '2026-06-09' }),
      session({ date: '2026-06-16' }), session({ date: '2026-06-23' }),
    ];
    const workoutTypes: WorkoutType[] = [{
      id: 't1', name: 'A', color: '0 0% 0%',
      exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 4 } }],
    }];
    const result = shouldShowDeloadRecommendation(data({ sessions, workoutTypes }), new Date('2026-06-24'));
    expect(result.show).toBe(true);
  });

  it('stops holding back a time-only trigger past 5 weeks, even mid-cycle (not week 4)', () => {
    // Same shape as the "holds back" test above (531 stuck at week 2, never reaching 4)
    // but with a 5th consecutive week added — this is the exact case the `timeWeeks < 5`
    // safety-net clause exists for, and the only test that actually flips it to false.
    const sessions = [
      session({ date: '2026-06-02' }), session({ date: '2026-06-09' }),
      session({ date: '2026-06-16' }), session({ date: '2026-06-23' }),
      session({ date: '2026-06-30' }),
    ];
    const workoutTypes: WorkoutType[] = [{
      id: 't1', name: 'A', color: '0 0% 0%',
      exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 2 } }],
    }];
    const result = shouldShowDeloadRecommendation(data({ sessions, workoutTypes }), new Date('2026-07-01'));
    expect(result.criteria.timeWeeks).toBe(5);
    expect(result.show).toBe(true);
  });

  it('never holds back a fatigue-driven trigger, 5/3/1 alignment or not', () => {
    const sessions = [
      session({ date: '2026-06-20', difficulty: 9 }),
      session({ date: '2026-06-21', difficulty: 9 }),
      session({ date: '2026-06-22', difficulty: 9 }),
    ];
    const workoutTypes: WorkoutType[] = [{
      id: 't1', name: 'A', color: '0 0% 0%',
      exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } }],
    }];
    const result = shouldShowDeloadRecommendation(data({ sessions, workoutTypes }), new Date('2026-06-22'));
    expect(result.criteria.fatigueConsecutive).toBe(true);
    expect(result.show).toBe(true);
  });

  it('does not show while a deload is already active', () => {
    const d = data({
      sessions: [session({ date: '2026-06-20', difficulty: 9 }), session({ date: '2026-06-21', difficulty: 9 }), session({ date: '2026-06-22', difficulty: 9 })],
      deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-22' } },
    });
    expect(shouldShowDeloadRecommendation(d, new Date('2026-06-22')).show).toBe(false);
  });

  it('shows a time-only trigger immediately when there is no 5/3/1 program at all (nothing to hold back for)', () => {
    const sessions = [
      session({ date: '2026-06-02' }), session({ date: '2026-06-09' }),
      session({ date: '2026-06-16' }), session({ date: '2026-06-23' }),
    ];
    const workoutTypes: WorkoutType[] = [{
      id: 't1', name: 'A', color: '0 0% 0%',
      exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 8, method: { type: 'cluster', trainingMax: 60 } }],
    }];
    const result = shouldShowDeloadRecommendation(data({ sessions, workoutTypes }), new Date('2026-06-24'));
    expect(result.criteria.time).toBe(true);
    expect(result.show).toBe(true);
  });

  it('never holds back a stagnation-driven trigger either, same as fatigue', () => {
    const set = (weight: number, reps: number) => ({ exerciseId: 'e1', exerciseName: 'Squat', setNumber: 1, reps, weight, completed: true });
    const now = new Date('2026-06-29T12:00:00');
    const sessions = [
      session({ date: '2026-06-25', sets: [set(100, 10)] }), // window A: 1000
      session({ date: '2026-06-11', sets: [set(101, 10)] }), // window B: 1010 (~-1%, stagnant)
    ];
    const workoutTypes: WorkoutType[] = [{
      id: 't1', name: 'A', color: '0 0% 0%',
      exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } }],
    }];
    const result = shouldShowDeloadRecommendation(data({ sessions, workoutTypes }), now);
    expect(result.criteria.stagnation).toBe(true);
    expect(result.show).toBe(true);
  });

  it('does not show while snoozed', () => {
    const d = data({
      sessions: [session({ date: '2026-06-20', difficulty: 9 }), session({ date: '2026-06-21', difficulty: 9 }), session({ date: '2026-06-22', difficulty: 9 })],
      deload: { dismissedUntil: '2026-06-25' },
    });
    expect(shouldShowDeloadRecommendation(d, new Date('2026-06-22')).show).toBe(false);
  });
});

describe('applyDeloadToWeight', () => {
  it('reduces a positive weight by the charges fraction, then rounds to the nearest step (2.5kg here)', () => {
    expect(applyDeloadToWeight(100, 'charges', 'light')).toBe(92.5); // 92 -> nearest 2.5
    expect(applyDeloadToWeight(100, 'charges', 'medium')).toBe(87.5); // 88 -> nearest 2.5
    expect(applyDeloadToWeight(100, 'both', 'light')).toBe(95); // 95 already on the grid
    expect(applyDeloadToWeight(100, 'both', 'medium')).toBe(92.5); // 92 -> nearest 2.5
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

  it('reduces by the "both" fraction (a smaller cut than charges-only)', () => {
    expect(applyDeloadToTrainingMax(100, 'both', 'medium')).toBe(92.5); // 100*(1-0.08)=92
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

  it('keeps a manual (expiresAt) deload active for every matching session inside the window, without shrinking the list', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20', expiresAt: '2026-06-26' } } });
    const result = consumeDeloadOnSessionSave(d, 't1', new Date('2026-06-22'));
    expect(result.wasDeload).toBe(true);
    expect(result.deload?.active?.pendingWorkoutTypeIds).toEqual(['t1']);
    expect(result.deload?.active?.expiresAt).toBe('2026-06-26');
  });

  it('still counts as deload for a session logged exactly ON expiresAt (inclusive last day)', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20', expiresAt: '2026-06-26' } } });
    const result = consumeDeloadOnSessionSave(d, 't1', new Date('2026-06-26'));
    expect(result.wasDeload).toBe(true);
    expect(result.deload?.active).toBeDefined();
  });

  it('clears a manual deload once a session lands after expiresAt', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20', expiresAt: '2026-06-26' } } });
    const result = consumeDeloadOnSessionSave(d, 't1', new Date('2026-06-27'));
    expect(result.wasDeload).toBe(false);
    expect(result.deload?.active).toBeUndefined();
    expect(result.deload?.lastDeloadCompletedAt).toBe('2026-06-27');
  });
});

describe('buildManualDeloadPatch', () => {
  it('sets an expiresAt covering exactly the chosen number of days (inclusive)', () => {
    const workoutTypes: WorkoutType[] = [{ id: 't1', name: 'A', color: '0 0% 0%', exercises: [] }];
    const patch = buildManualDeloadPatch(data({ workoutTypes }), 'both', 'medium', 5, new Date('2026-06-20'));
    expect(patch.deload.active?.acceptedAt).toBe('2026-06-20');
    expect(patch.deload.active?.expiresAt).toBe('2026-06-24'); // 20,21,22,23,24 = 5 days
  });

  it('never touches a 5/3/1 exercise\'s week/cycle, just like the recommendation-accept flow', () => {
    const workoutTypes: WorkoutType[] = [{
      id: 't1', name: 'A', color: '0 0% 0%',
      exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 2 } }],
    }];
    const patch = buildManualDeloadPatch(data({ workoutTypes }), 'both', 'medium', 7, new Date('2026-06-20'));
    expect(patch).not.toHaveProperty('workoutTypes');
  });

  it('treats a days value below 1 as 1 day', () => {
    const patch = buildManualDeloadPatch(data({}), 'both', 'medium', 0, new Date('2026-06-20'));
    expect(patch.deload.active?.expiresAt).toBe('2026-06-20');
  });
});

describe('buildDeloadDeactivatePatch', () => {
  it('clears the active deload without stamping lastDeloadCompletedAt', () => {
    const d = data({ deload: { active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['t1'], acceptedAt: '2026-06-20', expiresAt: '2026-06-26' } } });
    const patch = buildDeloadDeactivatePatch(d);
    expect(patch.active).toBeUndefined();
    expect(patch.lastDeloadCompletedAt).toBeUndefined();
  });
});

describe('getActiveDeload', () => {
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
