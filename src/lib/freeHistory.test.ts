import { describe, expect, it } from 'vitest';
import { freeHistory, knownExercises, lastTimeFor, recognizeExercise, searchExercises } from './freeHistory';
import type { SessionLog, SetLog } from './types';

const set = (exerciseName: string, weight: number, more: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 8, weight, completed: true, ...more });
const session = (date: string, sets: SetLog[], more: Partial<SessionLog> = {}): SessionLog =>
  ({ id: date, date, workoutTypeId: 'push', workoutTypeName: 'Push', startTime: 0, sets, ...more });

describe('séance libre : historique', () => {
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

  it('un matériel écrit dans le nom vaut le même matériel choisi dans le menu', () => {
    const past = [session('2026-12-17', [set('Curl haltères', 12)])];
    expect(freeHistory(past, [], { exerciseName: 'Curl', equipment: 'halteres' })?.weights).toEqual([12]);
  });
});

describe('séance libre : noms proposés', () => {
  const past = [
    session('2026-12-17', [set('Développé couché', 24, { equipment: 'halteres' }), set('Curl', 10)]),
    session('2026-12-03', [set('Développé couché', 45, { equipment: 'barre' }), set('Raté', 10, { failed: true }), set('Nouvel exercice', 5)]),
  ];
  const known = knownExercises(past);
  const labels = (q: string) => searchExercises(known, q).map(k => k.label);

  it('liste chaque exercice réussi, un par matériel, le plus récent d’abord', () => {
    expect(known.map(k => k.label)).toEqual(['Développé couché Haltères', 'Curl', 'Développé couché Barre']);
  });
  it('trouve sans accent, en abrégé, et rien pour une saisie vide', () => {
    expect(labels('dev cou')).toEqual(['Développé couché Haltères', 'Développé couché Barre']);
    expect(labels('DC')).toEqual(['Développé couché Haltères', 'Développé couché Barre']);
    expect(labels('barre')).toEqual(['Développé couché Barre']);
    expect(labels('  ')).toEqual([]);
    expect(labels('zumba')).toEqual([]);
  });
  it('un nom gardé reprend le dernier matériel utilisé, sauf s’il en précise un', () => {
    expect(recognizeExercise(known, 'dev couché')).toMatchObject({ exerciseName: 'dev couché', equipment: 'halteres' });
    expect(recognizeExercise(known, 'dev couché barre')).toMatchObject({ equipment: 'barre' });
    expect(recognizeExercise(known, 'Zumba')).toEqual({ exerciseName: 'Zumba', equipment: undefined, unilateral: undefined });
  });
  it('compare à la dernière séance ordinaire qui contient l’exercice, sinon à ce qui existe', () => {
    expect(lastTimeFor(past, set('Développé couché', 50, { equipment: 'barre' }), [])?.date).toBe('2026-12-03');
    const method = session('2026-12-18', [set('Curl', 30, { methodUsed: '531' })]);
    const deload = session('2026-12-19', [set('Curl', 5)], { isDeload: true });
    expect(lastTimeFor([deload, method, past[0]], set('Curl', 10), [])?.date).toBe('2026-12-17');
    expect(lastTimeFor([method], set('Curl', 10), [])?.date).toBe('2026-12-18');
  });
});
