import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forceUpdate } from './forceUpdate';

const unregister = vi.fn(async () => true);
const remove = vi.fn(async () => true);
const reload = vi.fn();
const listeners: (() => void)[] = [];
const worker = { state: 'installing', addEventListener: (_: string, f: () => void) => { listeners.push(f); } };
const register = vi.fn(async (..._: unknown[]) => ({ installing: worker }));

describe('forcer la mise à jour', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listeners.length = 0;
    worker.state = 'installing';
    vi.stubGlobal('navigator', { serviceWorker: { getRegistrations: async () => [{ unregister }], register } });
    vi.stubGlobal('caches', { keys: async () => ['copie'], delete: remove });
    vi.stubGlobal('location', { reload });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  const online = () => vi.stubGlobal('fetch', async () => new Response('<meta name="app-build-id" content="1" />'));

  it('avec du réseau, efface la copie, réinstalle puis recharge, sans perdre l’abonnement aux notifications', async () => {
    online();
    const forced = forceUpdate();
    await vi.waitFor(() => expect(listeners).toHaveLength(1));
    expect(remove).toHaveBeenCalledWith('copie');
    expect(register).toHaveBeenCalledWith(expect.stringMatching(/^\/sw\.js\?force=\d+$/), { scope: '/' });
    expect(reload).not.toHaveBeenCalled();
    worker.state = 'activated';
    listeners[0]();
    expect(await forced).toBe(true);
    // Désinscrire effacerait l'abonnement : l'app redemanderait d'activer les notifications.
    expect(unregister).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('réseau coupé pendant la réinstallation : tout est refait à la prochaine ouverture, l’app reste utilisable hors ligne', async () => {
    online();
    const forced = forceUpdate();
    await vi.waitFor(() => expect(listeners).toHaveLength(1));
    worker.state = 'redundant';
    listeners[0]();
    expect(await forced).toBe(true);
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('réinstallation impossible : recharge quand même', async () => {
    online();
    register.mockRejectedValueOnce(new Error('refusé'));
    expect(await forceUpdate()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['sans réseau', async () => { throw new Error('hors ligne'); }],
    ['site en panne', async () => new Response('erreur', { status: 503 })],
    ['page de connexion d’un Wi-Fi', async () => new Response('Bienvenue sur le Wi-Fi')],
  ])('%s : n’efface rien, pour que l’app s’ouvre encore', async (_, fetcher) => {
    vi.stubGlobal('fetch', fetcher);
    expect(await forceUpdate()).toBe(false);
    expect(register).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
