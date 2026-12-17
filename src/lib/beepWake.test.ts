// Fichier à part : le module pose des écouteurs sur la page, un seul exemplaire doit exister.
import { describe, it, expect, afterEach, vi } from 'vitest';

describe('son après être sorti de l’app', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('repart d’un moteur neuf au toucher suivant, et seulement après être sorti', async () => {
    let created = 0;
    const close = vi.fn(() => Promise.resolve());
    vi.stubGlobal('AudioContext', class { state = 'running'; close = close; constructor() { created++; } });
    vi.resetModules();
    const m = await import('./beep');
    m.wakeAudioForTap();
    m.wakeAudioForTap();
    expect(created).toBe(1);
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    delete (document as unknown as { visibilityState?: string }).visibilityState;
    const renewed = vi.fn();
    m.onAudioRenewed(renewed);
    // Un simple toucher suffit, sans relancer de chrono.
    document.dispatchEvent(new Event('pointerdown'));
    expect(close).toHaveBeenCalledTimes(1);
    expect(created).toBe(2);
    expect(renewed).toHaveBeenCalledTimes(1);
  });
});
