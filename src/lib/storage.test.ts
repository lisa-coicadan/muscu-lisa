import { describe, it, expect, beforeEach } from 'vitest';
import { loadData, saveData, clearStoredData, readBackup, restoreFromBackup, updateData } from './storage';
import { AppData } from './types';

const STORAGE_KEY = 'fitness-tracker-data';
const BACKUP_KEY = 'fitness-tracker-data-backup';

const baseData: AppData = {
  workoutTypes: [{ id: 'w1', name: 'Legs', color: '330 81% 60%', exercises: [] }],
  sessions: [{ id: 's1', date: '2026-08-01', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0 }],
  weeklyGoal: 4,
  setupComplete: true,
  restDuration: 90,
  bodyWeightLogs: [],
};

describe('loadData — legacy 5/3/1 migration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns defaults on a fresh install (no stored data)', () => {
    const data = loadData();
    expect(data.workoutTypes).toEqual([]);
    expect(data.squatSessionId).toBeUndefined();
    expect(data.fiveThreeOne).toBeUndefined();
  });

  it('migrates a legacy global 5/3/1 config into a real exercise, preserving TM/cycle/week', () => {
    const legacy = {
      workoutTypes: [
        { id: '3', name: 'jambes (squat)', color: '330 81% 60%', exercises: [{ id: 'e1', name: 'RDL barre', sets: 3, reps: 8 }] },
      ],
      sessions: [],
      fiveThreeOne: { trainingMax: 90, currentCycle: 2, currentWeek: 3, startDate: '2026-03-08' },
      squatSessionId: '3',
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();

    expect(data.squatSessionId).toBeUndefined();
    expect(data.fiveThreeOne).toBeUndefined();

    const type = data.workoutTypes.find(t => t.id === '3')!;
    const migrated = type.exercises.find(e => e.method?.type === '531');
    expect(migrated).toBeDefined();
    expect(migrated!.method).toEqual({ type: '531', trainingMax: 90, currentCycle: 2, currentWeek: 3, increment: 2.5 });
    expect(migrated!.name).toBe('5/3/1 Squat');

    // The pre-existing exercise in that session must be untouched
    expect(type.exercises.find(e => e.id === 'e1')).toMatchObject({ name: 'RDL barre', sets: 3, reps: 8 });
  });

  it('is idempotent — does not duplicate the migrated exercise on a second load', () => {
    const legacy = {
      workoutTypes: [{ id: '3', name: 'Legs', color: '330 81% 60%', exercises: [] }],
      sessions: [],
      fiveThreeOne: { trainingMax: 90, currentCycle: 1, currentWeek: 1, startDate: '2026-03-08' },
      squatSessionId: '3',
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const first = loadData();
    saveData(first);
    const second = loadData();

    const type = second.workoutTypes.find(t => t.id === '3')!;
    expect(type.exercises.filter(e => e.method?.type === '531')).toHaveLength(1);
  });

  it('is idempotent for real: legacy fields still present AND the exercise was already migrated (app reopened before the first saveData() stripped them, or a JSON restored from an old backup) — must not duplicate the 5/3/1 exercise', () => {
    const legacy = {
      workoutTypes: [{
        id: '3', name: 'jambes (squat)', color: '330 81% 60%',
        exercises: [
          // The migration already ran once and inserted this — but squatSessionId/fiveThreeOne
          // below were never cleared from disk (e.g. the tab was closed before saveData() ran).
          { id: '531-squat', name: '5/3/1 Squat', sets: 3, reps: 1, method: { type: '531', trainingMax: 92.5, currentCycle: 2, currentWeek: 3, increment: 2.5 } },
          { id: 'e1', name: 'RDL barre', sets: 3, reps: 8 },
        ],
      }],
      sessions: [],
      fiveThreeOne: { trainingMax: 90, currentCycle: 2, currentWeek: 3, startDate: '2026-03-08' },
      squatSessionId: '3',
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();

    const type = data.workoutTypes.find(t => t.id === '3')!;
    expect(type.exercises.filter(e => e.method?.type === '531')).toHaveLength(1);
    // The pre-existing migrated exercise must be preserved as-is, not replaced by a fresh one.
    expect(type.exercises.find(e => e.id === '531-squat')!.method).toMatchObject({ trainingMax: 92.5, currentCycle: 2, currentWeek: 3 });
    expect(type.exercises.find(e => e.id === 'e1')).toMatchObject({ name: 'RDL barre' });
    // Legacy fields are stripped regardless.
    expect(data.squatSessionId).toBeUndefined();
    expect(data.fiveThreeOne).toBeUndefined();
  });

  it('strips legacy fields without crashing when squatSessionId points to a missing workout type', () => {
    const legacy = {
      workoutTypes: [],
      sessions: [],
      fiveThreeOne: { trainingMax: 90, currentCycle: 1, currentWeek: 1, startDate: '2026-03-08' },
      squatSessionId: 'does-not-exist',
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();
    expect(data.squatSessionId).toBeUndefined();
    expect(data.fiveThreeOne).toBeUndefined();
    expect(data.workoutTypes).toEqual([]);
  });

  it('leaves already-modern data (no legacy fields) untouched', () => {
    const modern: AppData = {
      workoutTypes: [{
        id: 'w1', name: 'Legs', color: '330 81% 60%',
        exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } }],
      }],
      sessions: [],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(modern));

    const data = loadData();
    // migrateToPrograms assigns a default programId to legacy workoutTypes; strip it for the comparison.
    expect(data.workoutTypes.map(({ programId, ...rest }) => rest)).toEqual(modern.workoutTypes);
    expect(data.programs?.length).toBe(1);
    expect(data.activeProgramId).toBe(data.programs![0].id);
  });
});

describe('loadData — migrateForceExerciseAcknowledgement', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('is acknowledged by default on a fresh install (no stored data)', () => {
    const data = loadData();
    expect(data.forceExerciseSelectionAcknowledged).toBe(true);
  });

  it('is NOT acknowledged for pre-existing data that predates the field', () => {
    const legacy: AppData = {
      workoutTypes: [], sessions: [], weeklyGoal: 4, setupComplete: true,
      restDuration: 90, bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();
    expect(data.forceExerciseSelectionAcknowledged).toBe(false);
  });

  it('is idempotent — once true, stays true on a second load', () => {
    const legacy: AppData = {
      workoutTypes: [], sessions: [], weeklyGoal: 4, setupComplete: true,
      restDuration: 90, bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const first = loadData();
    saveData({ ...first, forceExerciseSelectionAcknowledged: true });
    const second = loadData();

    expect(second.forceExerciseSelectionAcknowledged).toBe(true);
  });
});

describe('loadData — pruneExpiredPlannedSessions', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('removes a planned session whose date has passed, keeps today and future ones', () => {
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const stored: AppData = {
      workoutTypes: [],
      sessions: [],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
      plannedSessions: [
        { id: 'p1', date: yesterday, workoutTypeId: 'w1' },
        { id: 'p2', date: today, workoutTypeId: 'w1' },
        { id: 'p3', date: tomorrow, workoutTypeId: 'w1' },
      ],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));

    const data = loadData();

    expect(data.plannedSessions?.map(p => p.id)).toEqual(['p2', 'p3']);
  });

  it('is a no-op when nothing has expired', () => {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const stored: AppData = {
      workoutTypes: [],
      sessions: [],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
      plannedSessions: [{ id: 'p1', date: tomorrow, workoutTypeId: 'w1' }],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));

    const data = loadData();

    expect(data.plannedSessions).toHaveLength(1);
  });
});

describe('saveData — accidental wipe protection', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('refuses to overwrite when sessions AND workoutTypes both go from non-empty to empty', () => {
    saveData(baseData);
    const emptied: AppData = { ...baseData, sessions: [], workoutTypes: [] };

    saveData(emptied);

    const stillStored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stillStored.sessions).toHaveLength(1);
    expect(stillStored.workoutTypes).toHaveLength(1);
  });

  it('allows saving real data over an already-empty install (nothing to lose)', () => {
    // No prior saveData call — STORAGE_KEY is empty, exactly like a fresh install.
    saveData(baseData);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.sessions).toHaveLength(1);
  });

  it('does not block a legitimate deletion that only empties one of the two fields', () => {
    saveData(baseData);
    const onlySessionsCleared: AppData = { ...baseData, sessions: [] };

    saveData(onlySessionsCleared);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.sessions).toHaveLength(0);
    expect(stored.workoutTypes).toHaveLength(1);
  });

  it('rotates the previous state into the backup key on every successful save, preserving every field', () => {
    saveData(baseData);
    const updated: AppData = { ...baseData, weeklyGoal: 5, workoutTypes: [] };

    saveData(updated);

    const backup = JSON.parse(localStorage.getItem(BACKUP_KEY)!);
    // A full comparison, not just weeklyGoal — a future regression that backs up a
    // partial object (e.g. drops workoutTypes) would slip through a spot-check on a
    // field that happens to survive, but not this.
    expect(backup.data).toEqual(baseData);
    expect(typeof backup.savedAt).toBe('string');
  });

  it('refuses to overwrite when only workoutTypes had real data and both go empty (sessions were already empty)', () => {
    // The wipe guard is `hadRealData = sessions>0 OR workoutTypes>0` — this exercises the
    // workoutTypes-alone branch, distinct from the "both non-empty" case above: right after
    // onboarding (types configured, not a single session logged yet), deleting every
    // workout type must still be caught, not just the "had sessions too" case.
    const configuredNoSessionsYet: AppData = { ...baseData, sessions: [] };
    saveData(configuredNoSessionsYet);
    const emptied: AppData = { ...configuredNoSessionsYet, workoutTypes: [] };

    saveData(emptied);

    const stillStored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stillStored.workoutTypes).toHaveLength(1);
  });

  it('clearStoredData() lets a deliberate full reset through despite the wipe check', () => {
    saveData(baseData);

    clearStoredData();
    saveData({ ...baseData, sessions: [], workoutTypes: [] });

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.sessions).toHaveLength(0);
    expect(stored.workoutTypes).toHaveLength(0);
  });
});

describe('readBackup / restoreFromBackup', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('readBackup returns null when nothing has been backed up yet', () => {
    expect(readBackup()).toBeNull();
  });

  it('restoreFromBackup returns null and changes nothing when there is no backup', () => {
    saveData(baseData);

    const result = restoreFromBackup();

    expect(result).toBeNull();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).sessions).toHaveLength(1);
  });

  it('restoreFromBackup replaces the current data with the last backed-up state, in full', () => {
    saveData(baseData);
    saveData({ ...baseData, sessions: [], weeklyGoal: 99 }); // creates a backup of baseData

    const restored = restoreFromBackup();

    // Full comparison — a restore that dropped or corrupted some other field (e.g.
    // workoutTypes) would still pass a sessions-count-only check.
    expect(restored).toEqual(baseData);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(baseData);
  });

  it('readBackup returns null (rather than throwing) when the backup entry itself is corrupted JSON', () => {
    localStorage.setItem(BACKUP_KEY, '{not valid json');
    expect(readBackup()).toBeNull();
    expect(restoreFromBackup()).toBeNull();
  });
});

describe('loadData — migrateToPrograms', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('falls back to the first program when activeProgramId points to a program that no longer exists', () => {
    const legacy: AppData = {
      programs: [{ id: 'p1', name: 'Force' }, { id: 'p2', name: 'Hypertrophie' }],
      activeProgramId: 'does-not-exist',
      workoutTypes: [{ id: 'w1', name: 'Legs', color: '330 81% 60%', exercises: [], programId: 'p1' }],
      sessions: [],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();

    expect(data.activeProgramId).toBe('p1');
  });

  it('creates empty programs (not a default "Mon programme") for partial, interrupted-onboarding data still mid-setup', () => {
    // Distinct from a true fresh install (no `raw` at all, handled by loadData's own early
    // return) — this is a crash/close mid-onboarding, where a partial AppData already made
    // it to localStorage with setupComplete still false and no workout types yet. She
    // should land back in the setup wizard cleanly, not get an auto-created program.
    const partial: AppData = {
      workoutTypes: [], sessions: [], weeklyGoal: 4, setupComplete: false,
      restDuration: 90, bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(partial));

    const data = loadData();

    expect(data.programs).toEqual([]);
    expect(data.activeProgramId).toBeNull();
  });

  it('re-attaches an orphan workoutType (missing programId) to the active program', () => {
    const legacy: AppData = {
      programs: [{ id: 'p1', name: 'Force' }],
      activeProgramId: 'p1',
      workoutTypes: [
        { id: 'w1', name: 'Legs', color: '330 81% 60%', exercises: [] }, // orphan: no programId
        { id: 'w2', name: 'Push', color: '189 94% 55%', exercises: [], programId: 'p1' },
      ],
      sessions: [],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();

    expect(data.workoutTypes.find(t => t.id === 'w1')!.programId).toBe('p1');
    expect(data.workoutTypes.find(t => t.id === 'w2')!.programId).toBe('p1');
  });
});

describe('loadData — migrateSessionProgramNames', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('backfills programName (and programId) only on sessions missing it, leaving sessions that already have one untouched', () => {
    const legacy = {
      programs: [{ id: 'p1', name: 'Force' }],
      activeProgramId: 'p1',
      workoutTypes: [{ id: 'w1', name: 'Legs', color: '330 81% 60%', exercises: [], programId: 'p1' }],
      sessions: [
        { id: 's1', date: '2026-01-01', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0 }, // missing programName
        { id: 's2', date: '2026-01-02', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0, programName: 'Ancien nom déjà figé' },
      ],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();

    const s1 = data.sessions.find(s => s.id === 's1')!;
    const s2 = data.sessions.find(s => s.id === 's2')!;
    expect(s1.programId).toBe('p1');
    expect(s1.programName).toBe('Force');
    expect(s2.programName).toBe('Ancien nom déjà figé'); // untouched
  });

  it('is idempotent — a backfilled programName is a permanent snapshot, not recomputed on later loads even if the program is renamed', () => {
    const legacy = {
      programs: [{ id: 'p1', name: 'Force' }],
      activeProgramId: 'p1',
      workoutTypes: [{ id: 'w1', name: 'Legs', color: '330 81% 60%', exercises: [], programId: 'p1' }],
      sessions: [
        { id: 's1', date: '2026-01-01', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0 },
      ],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const first = loadData();
    expect(first.sessions[0].programName).toBe('Force');
    saveData(first);

    // Program renamed after the session was already backfilled.
    saveData({ ...first, programs: [{ id: 'p1', name: 'Force 2.0' }] });
    const second = loadData();

    expect(second.sessions[0].programName).toBe('Force'); // snapshot preserved, not re-derived
  });
});

describe('loadData — migrateRpeScale', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('doubles 1-5 RPE values to 1-10 on sessions and cardioSessions, and sets the rpeScaleV2 flag', () => {
    const legacy = {
      workoutTypes: [],
      sessions: [
        { id: 's1', date: '2026-01-01', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0, difficulty: 3 },
        { id: 's2', date: '2026-01-02', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0 }, // no difficulty logged
      ],
      cardioSessions: [
        { id: 'c1', date: '2026-01-01', activityType: 'Course à pied', durationMinutes: 30, difficulty: 4 },
      ],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();

    expect(data.sessions.find(s => s.id === 's1')!.difficulty).toBe(6);
    expect(data.sessions.find(s => s.id === 's2')!.difficulty).toBeUndefined();
    expect(data.cardioSessions![0].difficulty).toBe(8);
    expect(data.rpeScaleV2).toBe(true);
  });

  it('does not double a second time once rpeScaleV2 is already set', () => {
    const already: AppData = {
      workoutTypes: [],
      sessions: [{ id: 's1', date: '2026-01-01', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0, difficulty: 6 }],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
      rpeScaleV2: true,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(already));

    const data = loadData();

    expect(data.sessions.find(s => s.id === 's1')!.difficulty).toBe(6);
  });
});

describe('loadData — fixRpeOverflow', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('halves a difficulty value above 10 back into range, on sessions and cardioSessions', () => {
    const legacy: AppData = {
      workoutTypes: [],
      sessions: [{ id: 's1', date: '2026-01-01', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0, difficulty: 20 }],
      cardioSessions: [{ id: 'c1', date: '2026-01-01', activityType: 'Course à pied', durationMinutes: 30, difficulty: 16 }],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
      rpeScaleV2: true, // already on v2 so migrateRpeScale doesn't double this further
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();

    expect(data.sessions.find(s => s.id === 's1')!.difficulty).toBe(10);
    expect(data.cardioSessions![0].difficulty).toBe(8);
  });

  it('leaves a value of exactly 10 untouched (boundary — not > 10)', () => {
    const legacy: AppData = {
      workoutTypes: [],
      sessions: [{ id: 's1', date: '2026-01-01', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0, difficulty: 10 }],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
      rpeScaleV2: true,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();

    expect(data.sessions.find(s => s.id === 's1')!.difficulty).toBe(10);
  });

  it('recovers a value that was already on /10 before migrateRpeScale ran (doubled to 20, then corrected back to 10)', () => {
    const legacy: AppData = {
      workoutTypes: [],
      sessions: [{ id: 's1', date: '2026-01-01', workoutTypeId: 'w1', workoutTypeName: 'Legs', sets: [], startTime: 0, difficulty: 10 }],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [],
      // rpeScaleV2 not set: migrateRpeScale doubles 10 -> 20, then fixRpeOverflow must halve it back to 10.
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const data = loadData();

    expect(data.sessions.find(s => s.id === 's1')!.difficulty).toBe(10);
    expect(data.rpeScaleV2).toBe(true);
  });
});

describe('loadData / saveData — corrupted JSON resilience', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loadData falls back to defaults when the stored value is not valid JSON, without throwing', () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json');

    const data = loadData();

    expect(data.workoutTypes).toEqual([]);
    expect(data.sessions).toEqual([]);
    expect(data.forceExerciseSelectionAcknowledged).toBe(true);
  });

  it('saveData still writes the new data when the previously stored value is corrupted JSON (nothing reliable to back up, but the write must go through)', () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json');

    saveData(baseData);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.sessions).toHaveLength(1);
    expect(readBackup()).toBeNull(); // no valid "previous" state existed to rotate into the backup
  });
});

describe('updateData', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loads current data, applies the updater, persists the result, and returns it', () => {
    saveData(baseData);

    const result = updateData(data => ({ ...data, weeklyGoal: 6 }));

    expect(result.weeklyGoal).toBe(6);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.weeklyGoal).toBe(6);
  });
});

describe('loadData — une nouvelle installation note déjà son RPE sur 10', () => {
  beforeEach(() => localStorage.clear());

  it('ne double pas les RPE saisis avant la première réouverture', () => {
    // Premier lancement : configuration puis séances notées, sans relancer l'app.
    const premier = loadData();
    const seance = (id: string, difficulty: number) =>
      ({ id, date: '2026-09-01', workoutTypeId: 't', workoutTypeName: 'A', startTime: 0, sets: [], difficulty });
    saveData({
      ...premier,
      setupComplete: true,
      workoutTypes: [{ id: 't', name: 'A', color: '', exercises: [] }],
      sessions: [seance('a', 4), seance('b', 7)],
      cardioSessions: [{ id: 'c', date: '2026-09-01', activityType: 'Vélo', durationMinutes: 30, difficulty: 3 }],
    });

    const relu = loadData();
    expect(relu.sessions.map(s => s.difficulty)).toEqual([4, 7]);
    expect(relu.cardioSessions![0].difficulty).toBe(3);
  });

  it('fait de même après un stockage illisible', () => {
    localStorage.setItem('fitness-tracker-data', '{abîmé');
    expect(loadData().rpeScaleV2).toBe(true);
  });
});

describe('méthode enregistrée avec les séries (methodUsed)', () => {
  beforeEach(() => localStorage.clear());
  const serie = (more: object) => ({ exerciseId: 'e', exerciseName: 'Tractions lestées', setNumber: 1, reps: 5, weight: 5, completed: true, ...more });
  const avec = (sets: object[]): AppData => ({ ...baseData, sessions: [{ ...baseData.sessions[0], sets: sets as AppData['sessions'][0]['sets'] }] });

  it('survit à un enregistrement puis un rechargement, sur chaque série', () => {
    saveData(avec([serie({ methodUsed: 'none' }), serie({ methodUsed: 'emom', setNumber: 2 }), serie({ isTestMax: true, setNumber: 3 })]));
    const sets = loadData().sessions[0].sets;
    expect(sets.map(s => s.methodUsed)).toEqual(['none', 'emom', undefined]);
    expect(sets[2].isTestMax).toBe(true);
  });

  it('n’est jamais ajouté aux anciennes séances au chargement', () => {
    saveData(avec([serie({})]));
    expect('methodUsed' in loadData().sessions[0].sets[0]).toBe(false);
  });

  it('passe par l’export et l’import d’une sauvegarde', async () => {
    const { buildBackupFile, parseBackupFile } = await import('./backupFile');
    const fichier = buildBackupFile(avec([serie({ methodUsed: 'cluster' })]));
    const texte = await new Promise<string>(resolve => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsText(fichier); });
    const lu = await parseBackupFile({ text: async () => texte } as unknown as File);
    expect(lu.sessions[0].sets[0].methodUsed).toBe('cluster');
  });
});
