import { describe, expect, it } from 'vitest';
import { repsDetail, skippedWork } from './skipped';
import type { SetLog } from './types';

const set = (exerciseId: string, completed: boolean, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId, exerciseName: exerciseId, setNumber: 1, reps: 10, weight: 20, completed, ...extra });
const plan = [{ exerciseId: 'a', name: 'Squat', reps: [10, 10, 10] }, { exerciseId: 'b', name: 'Mollets', reps: [15, 15] }];

describe('ce qui n’a pas été fait', () => {
  it('sépare l’exercice sauté des séries sautées ; l’échauffement ne compte pas', () => {
    expect(skippedWork({ plan, sets: [set('a', true), set('a', true, { isWarmup: true }), set('b', false)] })).toEqual({
      exercises: [{ name: 'Mollets', reps: [15, 15] }],
      sets: [{ exerciseId: 'a', name: 'Squat', reps: [10, 10] }],
    });
  });
  it('sans photo du prévu, ne devine rien', () => {
    expect(skippedWork({ sets: [] })).toEqual({ exercises: [], sets: [] });
  });
  it('écrit le détail', () => {
    expect([repsDetail([10, 10]), repsDetail([5, 3]), repsDetail([null])]).toEqual(['2 × 10 reps', '5 + 3 reps', '1 série']);
    expect(repsDetail([2, 2, 1, 2, 2, 1])).toBe('6 séries · 10 reps');
  });
});
