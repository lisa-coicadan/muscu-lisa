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

describe('essai du son (Muscu DEV seulement)', () => {
  afterEach(() => { delete nav.audioSession; vi.unstubAllGlobals(); vi.unstubAllEnvs(); localStorage.clear(); });

  it('ne change rien en production, même avec un essai enregistré', async () => {
    nav.audioSession = { type: 'auto' };
    localStorage.setItem('muscu-dev-essai-son', 'playback');
    vi.stubEnv('VITE_APP_CHANNEL', 'prod');
    vi.stubGlobal('AudioContext', class { state = 'running'; });
    vi.resetModules();
    (await import('./beep')).getSharedAudioContext();
    expect(nav.audioSession.type).toBe('auto');
  });

  it('dans Muscu DEV, applique le réglage choisi avant de créer le moteur audio', async () => {
    nav.audioSession = { type: 'auto' };
    localStorage.setItem('muscu-dev-essai-son', 'transient');
    vi.stubEnv('VITE_APP_CHANNEL', 'dev');
    vi.stubGlobal('AudioContext', class { state = 'running'; });
    vi.resetModules();
    (await import('./beep')).getSharedAudioContext();
    expect(nav.audioSession.type).toBe('transient');
  });
});
