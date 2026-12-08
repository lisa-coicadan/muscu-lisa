import { describe, it, expect } from 'vitest';
import { getRpeLevel, ratesSetsFor } from './rpeLevel';

describe('rpeLevel', () => {
  it('préréglage selon le mode', () => {
    expect(getRpeLevel({})).toBe('force');
    expect(getRpeLevel({ experienceMode: 'simple' })).toBe('none');
  });
  it('un choix fait n’est pas écrasé par le mode', () => {
    expect(getRpeLevel({ experienceMode: 'simple', rpeLevel: 'all' })).toBe('all');
  });
  it('notes par série selon le choix', () => {
    const force = { forceExercises: ['Squat'] };
    expect(ratesSetsFor(force, 'Squat')).toBe(true);
    expect(ratesSetsFor(force, 'Curl')).toBe(false);
    expect(ratesSetsFor({ ...force, rpeLevel: 'best' }, 'Squat')).toBe(false);
    expect(ratesSetsFor({ ...force, rpeLevel: 'all' }, 'Curl')).toBe(true);
    expect(ratesSetsFor({ ...force, rpeLevel: 'none' }, 'Squat')).toBe(false);
  });
});
