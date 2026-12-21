// Fichier à part : le module pose des écouteurs sur la page, un seul exemplaire doit exister.
import { describe, it, expect, afterEach, vi } from 'vitest';

describe('bip de fin manqué, téléphone verrouillé', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('sonne une seule fois, au premier toucher, quand l’iPhone a coupé le moteur audio', async () => {
    const start = vi.fn();
    const node = () => ({
      connect: vi.fn(), start, stop: vi.fn(), frequency: { value: 0, setValueAtTime: vi.fn() },
      gain: { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      threshold: { value: 0 }, ratio: { value: 0 }, knee: { value: 0 }, attack: { value: 0 }, release: { value: 0 },
    });
    let state = 'interrupted';
    vi.stubGlobal('AudioContext', class {
      currentTime = 0; destination = {}; state = state;
      close = () => Promise.resolve(); createOscillator = node; createGain = node; createDynamicsCompressor = node;
    });
    vi.resetModules();
    const m = await import('./beep');
    m.getSharedAudioContext();
    m.ringMissedFinalBeep();
    expect(start).not.toHaveBeenCalled();
    state = 'running';
    document.dispatchEvent(new Event('pointerdown'));
    const once = start.mock.calls.length;
    expect(once).toBeGreaterThan(0);
    m.wakeAudioForTap();
    expect(start).toHaveBeenCalledTimes(once);
  });
});
