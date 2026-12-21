import { describe, expect, it } from 'vitest';
import { FREE_SESSION, freeFinishBlock, freeSetsToSave, isFreeSession } from './freeSession';
import { FREE_SEGMENT, plannedRows, totalTonnage, volumeSegments } from './statsPage';
import { failedLastTimeToo } from './trainingMax';
import { fiveThreeOneMovementKey } from './531';
import { sessionPost } from './social/publish';
import { DEFAULT_APP_DATA, type AppData, type SessionLog, type SetLog } from './types';

const set = (exerciseName: string, weight: number, more: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: exerciseName, exerciseName, setNumber: 1, reps: 10, weight, completed: true, ...more });
const session = (date: string, sets: SetLog[], more: Partial<SessionLog> = {}): SessionLog =>
  ({ id: date, date, workoutTypeId: 'push', workoutTypeName: 'Push', startTime: 0, sets, ...more });
const free = { workoutTypeId: FREE_SESSION.id, workoutTypeName: FREE_SESSION.name };
const appData = (sessions: SessionLog[]): AppData => ({ ...DEFAULT_APP_DATA, sessions });

describe('séance libre : enregistrement', () => {
  it('se reconnaît à son identifiant', () => {
    expect(isFreeSession(free)).toBe(true);
    expect(isFreeSession({ workoutTypeId: 'push' })).toBe(false);
  });
  it('ne garde que les séries validées et nommées', () => {
    const ok = set('Curl', 10);
    expect(freeSetsToSave([ok, set('Curl', 10, { completed: false }), set('Nouvel exercice', 0)])).toEqual([ok]);
    expect(freeSetsToSave([set('Curl', 5, { isWarmup: true })])).toEqual([]);
  });
  it('se termine avec une série validée et tous les exercices nommés', () => {
    expect(freeFinishBlock([set('Curl', 10, { completed: false })])).toMatch(/première série validée/);
    expect(freeFinishBlock([set('Curl', 10), set('Nouvel exercice', 0, { completed: false })])).toMatch(/nom/);
    expect(freeFinishBlock([set('Curl', 10)])).toBeNull();
  });
});

describe('séance libre : statistiques', () => {
  const data = appData([session('2026-12-10', [set('Curl', 10)]), session('2026-12-17', [set('Curl', 20)], free)]);

  it('compte dans le tonnage total, sans se mêler à une courbe du programme', () => {
    const segments = volumeSegments(data);
    expect(segments.map(s => [s.key, s.points.length])).toEqual([[FREE_SEGMENT, 1], ['push', 1]]);
    expect(totalTonnage(segments, 'all', '2026-12-21')?.total).toBe(300);
  });
  it('ne compte pas dans « prévu / réalisé »', () => {
    expect(plannedRows(data.sessions, 'all', '2026-12-21').total).toBe(1);
  });
  it('un échec en séance libre ne fait pas baisser le Training Max', () => {
    const failed = [set('Squat', 80, { failed: true })];
    const key = fiveThreeOneMovementKey({ name: 'Squat' } as never);
    const now = session('2026-12-20', failed);
    expect(failedLastTimeToo([session('2026-12-10', failed)], now, key)).toBe(true);
    expect(failedLastTimeToo([session('2026-12-10', failed, free)], now, key)).toBe(false);
  });
});

describe('séance libre : amis', () => {
  it('compare chaque exercice à sa dernière fois, jamais la séance entière', () => {
    const now = session('2026-12-20', [set('Curl', 22), set('Dips machine', 30)], free);
    const post = sessionPost(now, appData([session('2026-12-17', [set('Curl', 20)]), session('2026-12-18', [set('Squat', 90)], free), now]));
    expect(post.title).toBe('Séance libre');
    expect(post.compare).toBeNull();
    expect(post.blocks!.flatMap(b => b.items).map(i => i.pct)).toEqual([9.7, undefined]);
  });
});
