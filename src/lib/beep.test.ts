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

  it('activé, déclare la session « playback » (seule à sonner en silencieux) et le retient ; désactivé, rend « auto »', () => {
    nav.audioSession = { type: 'auto' };
    setRingInSilentMode(true);
    expect(nav.audioSession.type).toBe('playback');
    expect(getRingInSilentMode()).toBe(true);
    nav.audioSession.type = 'auto'; // nouvelle ouverture de l'app
    getSharedAudioContext();
    expect(nav.audioSession.type).toBe('playback');
    setRingInSilentMode(false);
    expect(nav.audioSession.type).toBe('auto');
  });

  it('désactivé sans jamais avoir été activé, laisse la session audio telle quelle', () => {
    nav.audioSession = { type: 'ambient' };
    vi.resetModules();
    return import('./beep').then(m => { m.setRingInSilentMode(false); expect(nav.audioSession!.type).toBe('ambient'); });
  });

  it('ne réveille un moteur « interrupted » pas lui-même : cela coupait la musique', () => {
    const resume = vi.fn(() => Promise.resolve());
    vi.stubGlobal('AudioContext', class { state = 'interrupted'; resume = resume; close() { return Promise.resolve(); } });
    vi.resetModules();
    return import('./beep').then(m => { m.getSharedAudioContext(); expect(resume).not.toHaveBeenCalled(); });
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
