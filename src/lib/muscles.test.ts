import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_DATA, type AppData, type SetLog } from './types';
import { MOVEMENT_NAMES } from './exerciseNormalize';
import { MOVEMENT_MUSCLES, mostWorked, muscleTarget, muscleVolume, musclesOf } from './muscles';

const set = (exerciseName: string, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 8, weight: 50, completed: true, ...extra });
const data = (sessions: [string, SetLog[]][], workoutTypes: AppData['workoutTypes'] = []): AppData => ({
  ...DEFAULT_APP_DATA, workoutTypes,
  sessions: sessions.map(([date, sets], i) => ({ id: String(i), date, workoutTypeId: 't', workoutTypeName: 'T', sets, startTime: 0 })),
});

describe('musclesOf', () => {
  it('classe chaque mouvement reconnu par l’app', () => {
    expect(MOVEMENT_NAMES.filter(n => !MOVEMENT_MUSCLES[n])).toEqual([]);
  });
  it('reconnaît les variantes et les noms ajoutés, pas les inconnus', () => {
    expect(musclesOf('dev couché haltères')?.[0]).toEqual(['Pectoraux']);
    expect(musclesOf('Curl poignets')?.[0]).toEqual(['Avant-bras']);
    expect(musclesOf('Machin bizarre')).toBeNull();
  });
});

describe('muscleVolume', () => {
  it('compte 1 pour le principal, une demie pour le secondaire', () => {
    const v = muscleVolume(data([['2026-12-17', [set('Développé couché'), set('Développé couché')]]]), '2026-12-17', 7);
    expect(v.sets.Pectoraux).toBe(2);
    expect(v.sets.Triceps).toBe(1);
  });
  it('ignore échauffement, paliers, séries non faites et ratées très tôt, et signale les inconnus', () => {
    const v = muscleVolume(data([['2026-12-17', [
      set('Crunch'), set('Crunch', { isWarmup: true }), set('Crunch', { dropSetStage: 1 }),
      set('Crunch', { completed: false }), set('Crunch', { failed: true, reps: 2, targetReps: 10 }),
      set('Machin bizarre'),
    ]]]), '2026-12-17', 7);
    expect(v.sets.Abdos).toBe(1);
    expect(v.unknown).toEqual(['Machin bizarre']);
  });
  it('prend 7 jours glissants, et une moyenne par semaine au-delà', () => {
    const d = data([
      ['2026-09-01', [set('Crunch')]],
      ['2026-12-10', [set('Crunch')]],
      ['2026-12-11', [set('Crunch')]],
    ]);
    expect(muscleVolume(d, '2026-12-17', 7).sets.Abdos).toBe(1);
    expect(muscleVolume(d, '2026-12-17', 30).sets.Abdos).toBe(0.5);
  });
  it('compte un bloc Cluster comme une série et deux minutes EMOM comme une série', () => {
    const types: AppData['workoutTypes'] = [{ id: 't', name: 'T', color: '', exercises: [
      { id: 'Squat', name: 'Squat', sets: 1, reps: 1, method: { type: 'cluster', trainingMax: 100, miniSeries: [{ reps: 2, percentage: 0.9 }, { reps: 2, percentage: 0.9 }] } },
      { id: 'Crunch', name: 'Crunch', sets: 1, reps: 1, method: { type: 'emom', trainingMax: 0 } },
    ] } as AppData['workoutTypes'][number]];
    const v = muscleVolume(data([['2026-12-17', [set('Squat'), set('Squat'), set('Crunch'), set('Crunch')]]], types), '2026-12-17', 7);
    expect(v.sets.Quadriceps).toBe(1);
    expect(v.sets.Abdos).toBe(1);
  });
});

describe('repères', () => {
  it('suit le nombre de séances et divise par deux les petits muscles', () => {
    expect(muscleTarget('Dos', 2)).toEqual([6, 10]);
    expect(muscleTarget('Dos', 3)).toEqual([8, 12]);
    expect(muscleTarget('Dos', 5)).toEqual([10, 15]);
    expect(muscleTarget('Mollets', 3)).toEqual([4, 6]);
  });
  it('rend tous les ex æquo, et rien sans série', () => {
    const empty = muscleVolume(data([]), '2026-12-17', 7).sets;
    expect(mostWorked(empty)).toEqual([]);
    expect(mostWorked({ ...empty, Dos: 4, Fessiers: 4 })).toEqual(['Dos', 'Fessiers']);
  });
});
