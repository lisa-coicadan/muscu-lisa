import { describe, it, expect, beforeEach } from 'vitest';
import { loadData, saveData, clearStoredData, readBackup, restoreFromBackup } from './storage';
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

  it('rotates the previous state into the backup key on every successful save', () => {
    saveData(baseData);
    const updated: AppData = { ...baseData, weeklyGoal: 5 };

    saveData(updated);

    const backup = JSON.parse(localStorage.getItem(BACKUP_KEY)!);
    expect(backup.data.weeklyGoal).toBe(baseData.weeklyGoal);
    expect(typeof backup.savedAt).toBe('string');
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

  it('restoreFromBackup replaces the current data with the last backed-up state', () => {
    saveData(baseData);
    saveData({ ...baseData, sessions: [], weeklyGoal: 99 }); // creates a backup of baseData

    const restored = restoreFromBackup();

    expect(restored?.sessions).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).sessions).toHaveLength(1);
  });
});
