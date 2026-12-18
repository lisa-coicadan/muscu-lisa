import { describe, it, expect, vi, beforeEach } from 'vitest';

const injectMock = vi.fn();
vi.mock('@vercel/analytics', () => ({ inject: () => injectMock() }));

import { startVisitStats } from './visitStats';

describe('startVisitStats', () => {
  beforeEach(() => { injectMock.mockReset(); });

  it('branche les statistiques de visites une fois', () => {
    startVisitStats();
    expect(injectMock).toHaveBeenCalledTimes(1);
  });

  it("ne fait jamais planter l'app si les statistiques échouent", () => {
    injectMock.mockImplementation(() => { throw new Error('boom'); });
    expect(() => startVisitStats()).not.toThrow();
    expect(injectMock).toHaveBeenCalledTimes(1);
  });
});
