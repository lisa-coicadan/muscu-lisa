import { describe, it, expect, afterEach, vi } from 'vitest';
import { getSharedAudioContext } from './beep';

const nav = navigator as Navigator & { audioSession?: { type: string } };

describe('le chrono ne touche jamais à la musique', () => {
  afterEach(() => { delete nav.audioSession; vi.unstubAllGlobals(); localStorage.clear(); });

  it('ne modifie jamais la session audio du téléphone, même si un ancien réglage « sonner en silencieux » est resté', () => {
    nav.audioSession = { type: 'auto' };
    localStorage.setItem('fitness-tracker-beep-in-silent-mode', '1');
    vi.stubGlobal('AudioContext', class { state = 'running'; });
    getSharedAudioContext();
    expect(nav.audioSession.type).toBe('auto');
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
