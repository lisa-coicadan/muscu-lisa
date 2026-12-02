import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { canRingInSilentMode, getRingInSilentMode, getSharedAudioContext, setRingInSilentMode } from './beep';

const nav = navigator as Navigator & { audioSession?: { type: string } };

describe('essai « sonner en mode silencieux »', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { delete nav.audioSession; vi.unstubAllGlobals(); });

  it('est désactivé de base et ne touche alors à aucun réglage audio', () => {
    nav.audioSession = { type: 'auto' };
    vi.stubGlobal('AudioContext', class { state = 'running'; close() { return Promise.resolve(); } });
    expect(getRingInSilentMode()).toBe(false);
    getSharedAudioContext();
    expect(nav.audioSession.type).toBe('auto');
  });

  it('activé, déclare la session « transient » (baisse la musique au lieu de la couper) et le retient ; désactivé, rend « auto »', () => {
    nav.audioSession = { type: 'auto' };
    setRingInSilentMode(true);
    expect(nav.audioSession.type).toBe('transient');
    expect(getRingInSilentMode()).toBe(true);
    nav.audioSession.type = 'auto'; // nouvelle ouverture de l'app
    getSharedAudioContext();
    expect(nav.audioSession.type).toBe('transient');
    setRingInSilentMode(false);
    expect(nav.audioSession.type).toBe('auto');
  });

  it('ne passe jamais en « playback », qui couperait la musique', () => {
    nav.audioSession = { type: 'auto' };
    setRingInSilentMode(true);
    expect(nav.audioSession.type).not.toBe('playback');
  });

  it('désactivé sans jamais avoir été activé, laisse la session audio telle quelle', () => {
    nav.audioSession = { type: 'ambient' };
    vi.resetModules();
    return import('./beep').then(m => { m.setRingInSilentMode(false); expect(nav.audioSession!.type).toBe('ambient'); });
  });

  it('réveille un moteur audio « interrupted » (cas iOS), pas seulement « suspended »', () => {
    const resume = vi.fn(() => Promise.resolve());
    vi.stubGlobal('AudioContext', class { state = 'interrupted'; resume = resume; close() { return Promise.resolve(); } });
    vi.resetModules();
    return import('./beep').then(m => { m.getSharedAudioContext(); expect(resume).toHaveBeenCalled(); });
  });

  it('se signale indisponible là où le navigateur ne le permet pas, sans erreur', () => {
    expect(canRingInSilentMode()).toBe(false);
    expect(() => setRingInSilentMode(true)).not.toThrow();
  });

  it('ne touche pas aux données d’entraînement', () => {
    localStorage.setItem('fitness-tracker-data', '{"a":1}');
    setRingInSilentMode(true);
    expect(localStorage.getItem('fitness-tracker-data')).toBe('{"a":1}');
  });
});
