import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ session: true, rpc: vi.fn(), invoke: vi.fn(async () => ({})) }));
vi.mock('@/lib/cloudSync/client', () => ({
  cloudAccountsAvailable: () => true,
  getSupabase: async () => ({ rpc: h.rpc, functions: { invoke: h.invoke }, auth: { getSession: async () => ({ data: { session: h.session ? {} : null } }) } }),
}));
vi.mock('@/lib/cloudSync/sharedService', () => ({ hasStoredAccountSession: () => h.session }));
import { acceptInvite, agreeToInvite, captureInvite, closeInvite, pendingInvite } from './invite';

const at = (pathname: string) => ({ pathname, search: '', hash: '' });
beforeEach(() => { localStorage.clear(); h.session = true; h.rpc.mockReset(); h.invoke.mockClear(); });

describe('lien d’invitation', () => {
  it('garde le code, remet l’adresse normale, et l’app installée gardera le code', () => {
    document.head.innerHTML = '<link rel="manifest" href="/manifest.webmanifest">';
    captureInvite(at('/invitation/abcd1234efgh'));
    expect(pendingInvite()).toEqual({ code: 'abcd1234efgh', agreed: false });
    expect(window.location.pathname).toBe('/');
    expect(document.querySelector('link')!.getAttribute('href')).toBe('/invitation/abcd1234efgh/app.webmanifest');
  });
  it('une autre adresse ne retient rien', () => {
    captureInvite(at('/invitation/../x')); captureInvite(at('/'));
    expect(pendingInvite()).toBeNull();
  });
  it('lien refusé ou déjà utilisé : ne redemande plus', () => {
    captureInvite(at('/invitation/abcd1234efgh')); closeInvite(); captureInvite(at('/invitation/abcd1234efgh'));
    expect(pendingInvite()).toBeNull();
  });
  it('sans compte, l’invitation attend ; avec un compte, amis et la personne qui invite est prévenue', async () => {
    captureInvite(at('/invitation/abcd1234efgh')); agreeToInvite();
    h.session = false;
    expect(await acceptInvite()).toBe(false);
    expect(pendingInvite()).toEqual({ code: 'abcd1234efgh', agreed: true });
    h.session = true; h.rpc.mockResolvedValue({ data: 'raph', error: null });
    expect(await acceptInvite()).toBe(true);
    expect(h.rpc).toHaveBeenCalledWith('accept_invite', { invite: 'abcd1234efgh' });
    expect(h.invoke).toHaveBeenCalledWith('notify', { body: { kind: 'friend', to: 'raph' } });
    expect(pendingInvite()).toBeNull();
  });
  it('panne de réseau : l’invitation reste en attente', async () => {
    captureInvite(at('/invitation/abcd1234efgh')); h.rpc.mockResolvedValue({ data: null, error: new Error('réseau') });
    await expect(acceptInvite()).rejects.toThrow();
    expect(pendingInvite()).not.toBeNull();
  });
});
