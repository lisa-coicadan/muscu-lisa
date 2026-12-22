import { describe, it, expect, afterEach, vi } from 'vitest';
import { getSharedAudioContext } from './beep';

const nav = navigator as Navigator & { audioSession?: { type: string } };

describe('le chrono ne touche jamais à la musique', () => {
  afterEach(() => { delete nav.audioSession; vi.unstubAllGlobals(); localStorage.clear(); });

  // Changé avec l'accord de Lisa (22/12/2026) : sur iOS 27.2, le réglage par défaut met la musique en
  // pause. Le chrono demande donc « ambient » (se mêle à la musique), jamais un réglage qui la coupe.
  it('demande le son qui se mêle à la musique (« ambient »), même si un ancien réglage « sonner en silencieux » est resté', () => {
    nav.audioSession = { type: 'auto' };
    localStorage.setItem('fitness-tracker-beep-in-silent-mode', '1');
    vi.stubGlobal('AudioContext', class { state = 'running'; });
    getSharedAudioContext();
    expect(nav.audioSession.type).toBe('ambient');
  });

  it('garde le moteur audio éveillé par un son inaudible tant qu’un chrono tourne, et l’arrête au dernier chrono relâché', async () => {
    const osc = { frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
    const gain = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
    vi.stubGlobal('AudioContext', class { state = 'running'; destination = {}; createOscillator = () => osc; createGain = () => gain; });
    vi.resetModules();
    const m = await import('./beep');
    const a = m.holdAudioAwake();
    const b = m.holdAudioAwake();
    expect(osc.start).toHaveBeenCalledTimes(1);
    expect(gain.gain.value).toBeLessThan(0.01);
    a();
    expect(osc.stop).not.toHaveBeenCalled();
    b();
    expect(osc.stop).toHaveBeenCalledTimes(1);
  });

  it('réveille un moteur « suspended », mais pas un moteur « interrupted » (cela coupait la musique)', () => {
    const resume = vi.fn(() => Promise.resolve());
    vi.stubGlobal('AudioContext', class { state = 'interrupted'; resume = resume; });
    vi.resetModules();
    return import('./beep').then(m => {
      m.getSharedAudioContext();
      expect(resume).not.toHaveBeenCalled();
    });
  });
});
