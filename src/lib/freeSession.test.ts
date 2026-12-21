import { describe, expect, it } from 'vitest';
import { FREE_SESSION, freeHistory, freeSetsToSave, isFreeSession } from './freeSession';
import type { SessionLog, SetLog } from './types';

const set = (exerciseName: string, weight: number, more: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 8, weight, completed: true, ...more });
const session = (date: string, sets: SetLog[], more: Partial<SessionLog> = {}): SessionLog =>
  ({ id: date, date, workoutTypeId: 'push', workoutTypeName: 'Push', startTime: 0, sets, ...more });

describe('séance libre', () => {
  it('se reconnaît à son identifiant', () => {
    expect(isFreeSession({ workoutTypeId: FREE_SESSION.id })).toBe(true);
    expect(isFreeSession({ workoutTypeId: 'push' })).toBe(false);
  });

  it('reprend la dernière fois, toutes séances confondues, sans accent ni majuscule', () => {
    const past = [session('2026-12-17', [set('Développé militaire', 32), set('Développé militaire', 30)]), session('2026-12-01', [set('Développé militaire', 28)], { workoutTypeId: 'libre' })];
    expect(freeHistory(past, [], { exerciseName: 'dev militaire' })).toMatchObject({ date: '2026-12-17', typeName: 'Push', weights: [32, 30], reps: [8, 8] });
  });

  it('ne mélange pas les matériels', () => {
    const past = [session('2026-12-17', [set('Rowing', 24, { equipment: 'halteres' })]), session('2026-12-10', [set('Rowing', 60, { equipment: 'barre' })])];
    expect(freeHistory(past, [], { exerciseName: 'Rowing', equipment: 'barre' })?.weights).toEqual([60]);
  });

  it('ignore deload, méthode et test de 1RM, sauf s’il n’y a rien d’autre', () => {
    const special = [
      session('2026-12-20', [set('Squat', 100, { isTestMax: true })]),
      session('2026-12-19', [set('Squat', 90, { methodUsed: '531' })]),
      session('2026-12-18', [set('Squat', 50)], { isDeload: true }),
    ];
    expect(freeHistory([...special, session('2026-12-01', [set('Squat', 70)])], [], { exerciseName: 'Squat' })?.weights).toEqual([70]);
    expect(freeHistory(special, [], { exerciseName: 'Squat' })?.weights).toEqual([100]);
  });

  it('reconnaît un exercice au temps, même sans charge', () => {
    expect(freeHistory([session('2026-12-17', [set('Gainage', 0, { reps: 45, timed: true })])], [], { exerciseName: 'gainage' })).toMatchObject({ timed: true, reps: [45] });
  });

  it('n’enregistre que les séries validées et nommées', () => {
    const ok = set('Curl', 10);
    expect(freeSetsToSave([ok, set('Curl', 10, { completed: false }), set('Nouvel exercice', 0)], 'Nouvel exercice')).toEqual([ok]);
    expect(freeSetsToSave([set('Curl', 5, { isWarmup: true })], 'Nouvel exercice')).toEqual([]);
  });
});
