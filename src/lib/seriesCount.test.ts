import { describe, expect, it } from 'vitest';
import { countSeries, sessionMethodOf } from './seriesCount';
import { sessionShareCard } from './sessionShareCard';
import { sessionPost } from './social/publish';
import { DEFAULT_APP_DATA, SessionLog, SetLog, WorkoutType } from './types';

const mini = [{ reps: 2, percentage: 0.8 }, { reps: 2, percentage: 0.8 }, { reps: 2, percentage: 0.8 }];
const types: WorkoutType[] = [{ id: 'wt', name: 'Full body', color: '262 83% 66%', exercises: [
  { id: 'a', name: 'Squat', sets: 4, reps: 5 },
  { id: 'b', name: 'Développé couché', sets: 10, reps: 3, method: { type: 'emom', trainingMax: 50 } },
  { id: 'c', name: 'Rowing barre', sets: 4, reps: 6, method: { type: 'cluster', trainingMax: 60, miniSeries: mini } },
] }];
const rows = (id: string, name: string, n: number, extra: Partial<SetLog> = {}): SetLog[] =>
  Array.from({ length: n }, (_, i) => ({ exerciseId: id, exerciseName: name, setNumber: i + 1, reps: 3, weight: 40, completed: true, ...extra }));
const squat = rows('a', 'Squat', 4);
const emom = rows('b', 'Développé couché', 10);
const cluster = rows('c', 'Rowing barre', 12);
const count = (sets: SetLog[], settings?: SessionLog['methodSettings']) => countSeries(sets, sessionMethodOf(types, settings));

describe('nombre de séries', () => {
  it('séries classiques : une par une, ratées comprises', () => {
    expect(count(squat)).toBe(4);
    expect(count([...squat, ...rows('a', 'Squat', 1, { failed: true })])).toBe(5);
  });
  it('un EMOM de 10 minutes compte pour 1', () => expect(count(emom)).toBe(1));
  it('un Cluster compte ses séries, pas ses mini-séries, même la dernière incomplète', () => {
    expect(count(cluster)).toBe(4);
    expect(count(cluster.slice(0, 10))).toBe(4);
    expect(count(cluster.slice(0, 9))).toBe(3);
  });
  it('deux EMOM différents comptent pour 2', () => {
    expect(countSeries([...emom, ...rows('d', 'Dips', 10)], () => ({ type: 'emom', trainingMax: 1 }))).toBe(2);
  });
  it('une série non faite ne compte pas', () => expect(count([...squat, ...rows('a', 'Squat', 1, { completed: false })])).toBe(4));
  it('ni l’échauffement ni un palier de drop set ne comptent à part', () => {
    expect(count([...rows('a', 'Squat', 2, { isWarmup: true }), ...squat, ...rows('a', 'Squat', 2, { dropSetStage: 1 })])).toBe(4);
  });
  it('un EMOM fait en séries normales ce jour-là se compte une par une', () => {
    expect(count(rows('b', 'Développé couché', 3, { methodUsed: 'none' }))).toBe(3);
  });
  it('suit les réglages de Cluster corrigés sur la séance', () => {
    expect(count(cluster, { c: { type: 'cluster', trainingMax: 60, miniSeries: mini.slice(0, 2) } })).toBe(6);
  });
  it('un échauffement avant un Cluster ne décale rien, même quand une série est ajoutée', () => {
    const added = rows('c', 'Rowing barre', 3).map((s, i) => ({ ...s, setNumber: 14 + i }));
    expect(count([...rows('c', 'Rowing barre', 1, { isWarmup: true }), ...cluster, ...added])).toBe(5);
  });
  it('une mini-série sautée dans chaque série : toujours 4 séries', () => {
    expect(count(cluster.map((s, i) => ({ ...s, completed: i % 3 !== 2 })))).toBe(4);
  });
  it('rien de fait : 0', () => expect(count([])).toBe(0));
});

it('l’image et le fil Amis donnent le même nombre pour la même séance', () => {
  const session: SessionLog = { id: 's', date: '2026-12-22', workoutTypeId: 'wt', workoutTypeName: 'Full body', startTime: 0, duration: 55, sets: [...squat, ...emom, ...cluster] };
  expect(sessionShareCard({ session, sessions: [], workoutTypes: types, simple: false }).sets).toBe(9);
  expect(sessionPost(session, { ...DEFAULT_APP_DATA, workoutTypes: types, sessions: [session] }).sets).toBe(9);
});
