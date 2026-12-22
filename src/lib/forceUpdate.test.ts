import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forceUpdate } from './forceUpdate';

const unregister = vi.fn(async () => true);
const remove = vi.fn(async () => true);
const reload = vi.fn();

describe('forcer la mise à jour', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('navigator', { serviceWorker: { getRegistrations: async () => [{ unregister }] } });
    vi.stubGlobal('caches', { keys: async () => ['copie'], delete: remove });
    vi.stubGlobal('location', { reload });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('avec du réseau, efface la copie et recharge', async () => {
    vi.stubGlobal('fetch', async () => new Response('<meta name="app-build-id" content="1" />'));
    expect(await forceUpdate()).toBe(true);
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('copie');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['sans réseau', async () => { throw new Error('hors ligne'); }],
    ['site en panne', async () => new Response('erreur', { status: 503 })],
    ['page de connexion d’un Wi-Fi', async () => new Response('Bienvenue sur le Wi-Fi')],
  ])('%s : n’efface rien, pour que l’app s’ouvre encore', async (_, fetcher) => {
    vi.stubGlobal('fetch', fetcher);
    expect(await forceUpdate()).toBe(false);
    expect(unregister).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
