import { describe, expect, it } from 'vitest';
import { exerciseTarget, lastDoneLabel, nextLogicalType } from './sessionHome';
import { SessionLog, WorkoutType } from './types';

const type = (id: string) => ({ id, name: id, color: '0 0% 0%', exercises: [] }) as WorkoutType;
const done = (workoutTypeId: string, date: string) => ({ workoutTypeId, date }) as SessionLog;
const types = [type('push'), type('pull'), type('legs')];

describe('nextLogicalType', () => {
  it('prend la séance faite il y a le plus longtemps, quel que soit l’ordre de saisie', () => {
    const sessions = [done('push', '2026-12-05'), done('pull', '2026-12-01'), done('legs', '2026-12-07'), done('pull', '2026-11-01')];
    expect(nextLogicalType(types, sessions)?.id).toBe('pull');
  });
  it('fait passer devant une séance jamais faite', () => {
    expect(nextLogicalType(types, [done('push', '2026-01-01'), done('pull', '2026-12-01')])?.id).toBe('legs');
  });
  it('suit l’ordre du programme sans historique, et rend rien sans séance', () => {
    expect(nextLogicalType(types, [])?.id).toBe('push');
    expect(nextLogicalType([], [])).toBeUndefined();
  });
});

describe('lastDoneLabel', () => {
  it.each([
    ['2026-12-08', "dernière fois aujourd'hui"],
    ['2026-12-07', 'dernière fois hier'],
    ['2026-12-03', 'dernière fois il y a 5 jours'],
  ])('%s', (date, label) => expect(lastDoneLabel([done('push', date)], 'push', '2026-12-08')).toBe(label));
  it('dit quand la séance n’a jamais été faite', () => expect(lastDoneLabel([], 'push', '2026-12-08')).toBe('jamais faite'));
});

describe('exerciseTarget', () => {
  const ex = { id: 'e', name: 'e', sets: 3, reps: 10 };
  it('écrit séries et répétitions, secondes ou maximum', () => {
    expect(exerciseTarget(ex).text).toBe('3 × 10');
    expect(exerciseTarget({ ...ex, reps: 45, timed: true }).text).toBe('3 × 45 s');
    expect(exerciseTarget({ ...ex, amrap: true }).text).toBe('3 × max');
  });
  it('remplace par la méthode', () => {
    expect(exerciseTarget({ ...ex, method: { type: '531' } as never })).toEqual({ text: '5/3/1', isMethod: true });
  });
});
