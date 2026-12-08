import { describe, it, expect } from 'vitest';
import { formatRepsOrTime } from './timedExercise';
import { computeSetTonnage, computeBodyweightAdjustedE1RM } from './tonnage';

const base = { exerciseName: 'Gainage', weight: 20, reps: 45 };

describe('timed exercises', () => {
  it('shows seconds for a timed set and plain reps otherwise', () => {
    expect(formatRepsOrTime({ reps: 45, timed: true })).toBe('45 s');
    expect(formatRepsOrTime({ reps: 8 })).toBe('8');
  });
  it('a timed set adds no tonnage and no 1RM (reps are seconds)', () => {
    expect(computeSetTonnage({ ...base, timed: true }, 70)).toBe(0);
    expect(computeBodyweightAdjustedE1RM({ ...base, timed: true }, 70)).toBe(0);
  });
  it('a normal set is unchanged', () => {
    expect(computeSetTonnage({ exerciseName: 'Squat', weight: 100, reps: 5 }, 70)).toBe(500);
  });
});

describe('repsUnit', () => {
  it('« sec » pour un exercice au temps, « reps » sinon, « rep » pour une seule', async () => {
    const { repsUnit } = await import('./timedExercise');
    expect(repsUnit({ timed: true })).toBe('sec');
    expect(repsUnit({ reps: 8 })).toBe('reps');
    expect(repsUnit({ timed: false, reps: 1 })).toBe('rep');
  });
});
