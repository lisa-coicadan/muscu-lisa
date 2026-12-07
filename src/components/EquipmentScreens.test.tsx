import { describe, it, expect } from 'vitest';
import { buildWorkoutTypes } from '@/lib/onboardingProgram';

describe('matériel au démarrage', () => {
  it('au démarrage : suggestion enregistrée, « Je ne sais pas » respecté', () => {
    const draft = (equipment?: null) => [{ name: 'S', rejected: [], cardio: [], exercises: [{ name: 'Développé couché', sets: 3, reps: 8, equipment }] }];
    expect(buildWorkoutTypes(draft(), 'simple', 'p')[0].exercises[0].equipment).toBe('barre');
    expect(buildWorkoutTypes(draft(null), 'simple', 'p')[0].exercises[0].equipment).toBeUndefined();
  });
});
