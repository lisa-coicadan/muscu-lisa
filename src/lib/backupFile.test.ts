import { describe, it, expect } from 'vitest';
import { parseBackupFile } from './backupFile';

// jsdom's File/Blob doesn't implement .text() — parseBackupFile only needs that one
// method, so patch it directly rather than pulling in a full polyfill for the suite.
const jsonFile = (text: string): File => {
  const file = new File([text], 'backup.json', { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(text) });
  return file;
};

const validExport = JSON.stringify({
  __app: 'fittrack',
  __version: 1,
  data: {
    workoutTypes: [{ id: 't1', name: 'Legs', color: '189 94% 55%', exercises: [] }],
    sessions: [],
  },
});

describe('parseBackupFile', () => {
  it('extracts data from the wrapped export format ({ __app, data })', async () => {
    const imported = await parseBackupFile(jsonFile(validExport));
    expect(imported.workoutTypes).toHaveLength(1);
    expect(imported.sessions).toEqual([]);
  });

  it('also accepts a bare AppData object (no wrapper)', async () => {
    const bare = JSON.stringify({ workoutTypes: [], sessions: [] });
    const imported = await parseBackupFile(jsonFile(bare));
    expect(imported.workoutTypes).toEqual([]);
  });

  it('strips a leading BOM before parsing', async () => {
    const imported = await parseBackupFile(jsonFile('﻿' + validExport));
    expect(imported.workoutTypes).toHaveLength(1);
  });

  it('surfaces the JSON.parse error message on invalid JSON (e.g. smart quotes from Notes/Mail)', async () => {
    const corrupted = validExport.replace('"__app"', '“__app”');
    await expect(parseBackupFile(jsonFile(corrupted))).rejects.toThrow(/JSON illisible/);
  });

  it('rejects valid JSON that has no recognizable workoutTypes/sessions', async () => {
    await expect(parseBackupFile(jsonFile(JSON.stringify({ foo: 'bar' }))))
      .rejects.toThrow(/Structure inattendue/);
  });

  it('rejects when the { data } envelope is present but data itself has no workoutTypes/sessions', async () => {
    await expect(parseBackupFile(jsonFile(JSON.stringify({ __app: 'fittrack', data: { foo: 'bar' } }))))
      .rejects.toThrow(/Structure inattendue/);
  });

  it('rejects a { data: null } envelope instead of crashing (typeof null === "object" is the near-miss here)', async () => {
    await expect(parseBackupFile(jsonFile(JSON.stringify({ __app: 'fittrack', data: null }))))
      .rejects.toThrow(/Structure inattendue/);
  });

  it('rejects when workoutTypes/sessions are present but not arrays (wrong shape, not just missing)', async () => {
    await expect(parseBackupFile(jsonFile(JSON.stringify({ workoutTypes: {}, sessions: 'oops' }))))
      .rejects.toThrow(/Structure inattendue/);
  });

  it('round-trips a fully-populated AppData through the wrapped export format without dropping or altering any field', async () => {
    // Every field added to types.ts over time, not just the two the shape-check looks at —
    // a future validation/allowlist change to parseBackupFile that silently drops a field
    // would be caught here, not just the minimal fixtures above.
    const richData = {
      workoutTypes: [{
        id: 't1', name: 'Push', color: '189 94% 55%',
        exercises: [{ id: 'e1', name: 'Développé couché', sets: 3, reps: 5, dropSet: { stepPercentage: 0.15, stepReps: 2 } }],
        programId: 'p1',
      }],
      sessions: [{ id: 's1', date: '2026-08-01', workoutTypeId: 't1', workoutTypeName: 'Push', sets: [], startTime: 0 }],
      weeklyGoal: 4,
      setupComplete: true,
      restDuration: 90,
      bodyWeightLogs: [{ date: '2026-08-01', weight: 61.5 }],
      programs: [{ id: 'p1', name: 'Force' }],
      activeProgramId: 'p1',
      gender: 'F',
      cardioSessions: [{ id: 'c1', date: '2026-08-01', activityType: 'Course à pied', durationMinutes: 30 }],
      cardioWeeklyGoal: 2,
      plannedSessions: [{ id: 'pl1', date: '2026-09-01', workoutTypeId: 't1' }],
      trueOneRepMaxes: [{ id: 'tr1', date: '2026-08-01', exerciseName: 'Squat', weight: 90 }],
      forceExercises: ['Squat'],
      forceExerciseSelectionAcknowledged: true,
      rpeScaleV2: true,
      deload: { lastDeloadCompletedAt: '2026-07-01' },
    };
    const wrapped = jsonFile(JSON.stringify({ __app: 'fittrack', __version: 1, data: richData }));

    const imported = await parseBackupFile(wrapped);

    expect(imported).toEqual(richData);
  });
});
