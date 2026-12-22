import { afterEach, describe, expect, it, vi } from 'vitest';
import { getActiveDeload } from './deload';
import { DEFAULT_APP_DATA } from './types';
import { todayIso, todayUtc } from './today';

// Date « locale » choisie à la main : le test ne dépend pas du fuseau de l'ordinateur.
const minuitVingt = () => new Date(2026, 6, 14, 0, 20);

describe('le jour du téléphone', () => {
  afterEach(() => { vi.useRealTimers(); });
  it('à 0 h 20, on est déjà le nouveau jour', () => {
    expect(todayIso(minuitVingt())).toBe('2026-07-14');
    expect(todayUtc(minuitVingt()).toISOString()).toBe('2026-07-14T12:00:00.000Z');
  });
  it('un deload fini la veille est bien fini à 0 h 20', () => {
    vi.useFakeTimers(); vi.setSystemTime(minuitVingt());
    expect(getActiveDeload({ ...DEFAULT_APP_DATA, deload: { active: { type: 'volume', intensity: 'leger', pendingWorkoutTypeIds: ['a'], acceptedAt: '2026-07-07', expiresAt: '2026-07-13' } } } as never)).toBeUndefined();
  });
});
