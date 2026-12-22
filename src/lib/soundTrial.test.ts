import { describe, it, expect, afterEach, vi } from 'vitest';

const nav = navigator as Navigator & { audioSession?: { type: string } };

describe('essai du son (Muscu DEV seulement)', () => {
  afterEach(() => { delete nav.audioSession; vi.unstubAllEnvs(); localStorage.clear(); vi.resetModules(); });

  it('ne change rien hors Muscu DEV, même avec un essai enregistré', async () => {
    vi.stubEnv('VITE_APP_CHANNEL', 'prod');
    localStorage.setItem('muscu-dev-essai-son-3', '3');
    nav.audioSession = { type: 'auto' };
    const m = await import('./soundTrial');
    expect(m.getSoundTrial()).toBe('1');
    expect(m.trialUsesElement()).toBe(false);
    m.trialOnStart();
    expect(nav.audioSession.type).toBe('auto');
  });

  it('dans Muscu DEV, l’essai 3 joue le bip par un élément audio et ne demande « transient » qu’au moment du bip', async () => {
    vi.stubEnv('VITE_APP_CHANNEL', 'dev');
    localStorage.setItem('muscu-dev-essai-son-3', '3');
    nav.audioSession = { type: 'auto' };
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const m = await import('./soundTrial');
    expect(m.trialUsesElement()).toBe(true);
    m.trialOnStart();
    expect(nav.audioSession.type).toBe('auto');
    m.trialOnEnd();
    expect(nav.audioSession.type).toBe('transient');
    expect(play).toHaveBeenCalledTimes(2);
    play.mockRestore();
  });
});
