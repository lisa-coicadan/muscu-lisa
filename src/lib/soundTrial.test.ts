import { describe, it, expect, afterEach, vi } from 'vitest';

const nav = navigator as Navigator & { audioSession?: { type: string } };

describe('essai du son (Muscu DEV seulement)', () => {
  afterEach(() => { delete nav.audioSession; vi.unstubAllEnvs(); localStorage.clear(); vi.resetModules(); });

  it('ne change rien hors Muscu DEV, même avec un essai enregistré', async () => {
    vi.stubEnv('VITE_APP_CHANNEL', 'prod');
    localStorage.setItem('muscu-dev-essai-son-4', '4');
    nav.audioSession = { type: 'auto' };
    const m = await import('./soundTrial');
    m.trialBeforeAudio();
    const ctx = { createOscillator: vi.fn() } as unknown as AudioContext;
    m.trialKeepAlive(ctx);
    expect(nav.audioSession.type).toBe('auto');
    expect(ctx.createOscillator).not.toHaveBeenCalled();
  });

  it('dans Muscu DEV, l’essai 3 demande « transient » et garde le moteur éveillé pendant le repos', async () => {
    vi.stubEnv('VITE_APP_CHANNEL', 'dev');
    localStorage.setItem('muscu-dev-essai-son-4', '3');
    nav.audioSession = { type: 'auto' };
    const m = await import('./soundTrial');
    m.trialBeforeAudio();
    expect(nav.audioSession.type).toBe('transient');
    const osc = { frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
    const gain = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
    const ctx = { createOscillator: () => osc, createGain: () => gain, destination: {} } as unknown as AudioContext;
    m.trialKeepAlive(ctx);
    expect(osc.start).toHaveBeenCalled();
    expect(gain.gain.value).toBeLessThan(0.01);
    m.trialStop();
    expect(osc.stop).toHaveBeenCalled();
  });
});
