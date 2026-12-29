import { beforeEach, describe, expect, it, vi } from 'vitest';

const profile = vi.fn();
const getSession = vi.fn();
vi.mock('./cloudSync/client', async orig => ({
  ...await orig<object>(),
  cloudAccountsAvailable: () => true,
  getSupabase: async () => ({ auth: { getSession }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: profile }) }) }) }),
}));
import { refreshPseudo, savedPseudo } from './myPseudo';

const login = (id: string) => {
  localStorage.setItem('fitness-tracker-cloud-auth', JSON.stringify({ user: { id } }));
  getSession.mockResolvedValue({ data: { session: { user: { id } } } });
};
beforeEach(() => { localStorage.clear(); profile.mockReset(); getSession.mockReset(); });

describe('mon pseudo sur les images', () => {
  it('lu dans le compte puis gardé pour le hors réseau', async () => {
    login('lea');
    profile.mockResolvedValue({ data: { pseudo: 'lea' } });
    expect(await refreshPseudo()).toBe('lea');
    profile.mockRejectedValue(new Error('hors réseau'));
    expect(await refreshPseudo()).toBe('lea');
    expect(savedPseudo()).toBe('lea');
  });
  it('jamais celui d’un autre compte', async () => {
    login('lea');
    profile.mockResolvedValue({ data: { pseudo: 'lea' } });
    await refreshPseudo();
    login('raph');
    expect(savedPseudo()).toBeUndefined();
  });
  it('sans compte : rien, et aucune demande', async () => {
    expect(await refreshPseudo()).toBeUndefined();
    expect(getSession).not.toHaveBeenCalled();
  });
});
