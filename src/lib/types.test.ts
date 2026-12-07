import { describe, it, expect } from 'vitest';
import { calculate1RM, resolveProgramName } from './types';

describe('calculate1RM', () => {
  it('applies the Epley formula, rounded to 1 decimal', () => {
    expect(calculate1RM(100, 5)).toBe(116.7); // 100 * (1 + 5/30)
    expect(calculate1RM(100, 1)).toBe(100); // une répétition : la charge elle-même
  });

  it('returns 0 for non-positive weight or reps', () => {
    expect(calculate1RM(0, 5)).toBe(0);
    expect(calculate1RM(100, 0)).toBe(0);
    expect(calculate1RM(-10, 5)).toBe(0);
    expect(calculate1RM(100, -1)).toBe(0);
  });
});

describe('resolveProgramName', () => {
  it('resolves the current program name live, via workoutTypeId -> programId -> program', () => {
    const data = {
      workoutTypes: [{ id: 'wt1', name: 'Push', color: '0 0% 0%', exercises: [], programId: 'p1' }],
      programs: [{ id: 'p1', name: 'Powerbuilding' }],
    };
    const session = { workoutTypeId: 'wt1', programName: 'Ancien nom figé' };
    expect(resolveProgramName(session, data)).toBe('Powerbuilding');
  });

  it('falls back to the session\'s frozen programName when the workout type has been deleted', () => {
    const data = { workoutTypes: [], programs: [{ id: 'p1', name: 'Powerbuilding' }] };
    const session = { workoutTypeId: 'wt1', programName: 'Ancien nom figé' };
    expect(resolveProgramName(session, data)).toBe('Ancien nom figé');
  });

  it('falls back to the session\'s frozen programName when the referenced program has been deleted', () => {
    const data = {
      workoutTypes: [{ id: 'wt1', name: 'Push', color: '0 0% 0%', exercises: [], programId: 'p1' }],
      programs: [],
    };
    const session = { workoutTypeId: 'wt1', programName: 'Ancien nom figé' };
    expect(resolveProgramName(session, data)).toBe('Ancien nom figé');
  });

  it('falls back to the frozen programName when the workout type still exists but has no programId (pre-migration state)', () => {
    const data = {
      workoutTypes: [{ id: 'wt1', name: 'Push', color: '0 0% 0%', exercises: [] }],
      programs: [{ id: 'p1', name: 'Powerbuilding' }],
    };
    const session = { workoutTypeId: 'wt1', programName: 'Ancien nom figé' };
    expect(resolveProgramName(session, data)).toBe('Ancien nom figé');
  });
});
