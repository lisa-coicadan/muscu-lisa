// Shared Web Audio beep used by RestTimer and EmomTimer.

// Persistent AudioContext — created once on first user gesture.
// Web Audio API by default mixes with background media (Spotify/Apple Music on iOS)
// as long as we never touch an HTMLAudioElement.
let sharedCtx: AudioContext | null = null;
// Essai (désactivé par défaut) : sur iPhone, le mode silencieux coupe le son des pages web.
// On déclare alors une session audio « playback » : seule à passer outre le silencieux, au
// prix de la musique en cours. (« transient » a été essayé : il ne sonnait plus du tout en
// silencieux sur l'iPhone de Lisa.) Réglage d'interface, rangé à part des données d'entraînement.
const SILENT_RING_KEY = 'fitness-tracker-beep-in-silent-mode';
type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

export const canRingInSilentMode = (): boolean => !!(navigator as AudioSessionNavigator).audioSession;

export const getRingInSilentMode = (): boolean => {
  try { return localStorage.getItem(SILENT_RING_KEY) === '1'; } catch { return false; }
};

// Vrai tant que CETTE page a elle-même modifié la session audio : seul cas où on doit la
// rendre à « auto ». Sinon (option jamais activée) on ne touche strictement à rien.
let sessionTouched = false;

const setAudioSessionType = (type: 'playback' | 'auto') => {
  const session = (navigator as AudioSessionNavigator).audioSession;
  if (!session) return;
  if (type === 'auto' && !sessionTouched) return;
  if (session.type === type) return;
  session.type = type;
  sessionTouched = type !== 'auto';
  // Changer de session audio laisse l'ancien moteur muet sur iOS : on en recrée un propre.
  if (sharedCtx) {
    const old = sharedCtx;
    sharedCtx = null;
    old.close?.().catch?.(() => {});
  }
};

export const setRingInSilentMode = (enabled: boolean) => {
  try { localStorage.setItem(SILENT_RING_KEY, enabled ? '1' : '0'); } catch { /* ignore */ }
  try { setAudioSessionType(enabled ? 'playback' : 'auto'); } catch { /* refusé par le navigateur */ }
};

export const getSharedAudioContext = (): AudioContext | null => {
  try {
    // Avant la création ou le réveil du moteur audio. Désactivé : on ne touche à rien.
    if (getRingInSilentMode()) setAudioSessionType('playback');
    if (!sharedCtx) {
      const AC = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
      if (!AC) return null;
      sharedCtx = new AC({ latencyHint: 'interactive' });
    }
    // Comportement d'origine, volontairement inchangé : réveiller aussi un moteur « interrupted »
    // coupait la musique dès le lancement du chrono (constaté sur iPhone).
    if (sharedCtx.state === 'suspended') sharedCtx.resume().catch(() => {});
    return sharedCtx;
  } catch {
    return null;
  }
};

// À appeler au lancement d'un chrono (donc sur un geste de l'utilisateur). Si le moteur audio
// est bloqué (« suspended » ou « interrupted » : sur iPhone il ne repart alors souvent plus de
// toute la séance), on le jette et on en crée un neuf, comme à une première ouverture de l'app.
// Un moteur en marche est gardé tel quel.
export const getUsableAudioContext = (): AudioContext | null => {
  if (sharedCtx && sharedCtx.state !== 'running') {
    const stuck = sharedCtx;
    sharedCtx = null;
    try { stuck.close?.().catch?.(() => {}); } catch { /* déjà fermé */ }
  }
  return getSharedAudioContext();
};

// Schedules 2 sharp, loud beeps in a row starting at the given AudioContext time.
// Scheduled ahead of time (rather than played from a setInterval tick) so it still
// fires on the audio clock even if iOS throttles the page's JS timers in the background.
// Square wave + high pitch for cut-through; each pulse stacks the fundamental with its
// octave (extra perceived loudness/brightness) through a shared limiter so the stack
// doesn't harshly clip. A web page can't detect or duck another app's volume (Spotify/
// Apple Music), so this is the loudest tone we can generate on our own end — the
// ceiling of what's possible without a native app.
// Returns the oscillators so a caller can cancel them (pause/reset/duration change).
const emitPulses = (
  when: number,
  pulses: { offset: number; freq: number }[],
  hold: number,
  decay: number,
): OscillatorNode[] => {
  const ctx = getSharedAudioContext();
  if (!ctx) return [];
  const limiter = ctx.createDynamicsCompressor();
  // Threshold lowered and ratio raised vs. before: the compressor kicks in earlier and
  // squeezes harder, which raises the average perceived loudness of the stacked
  // oscillators below without letting the peaks clip — this is the only real lever left
  // once individual oscillator gains are already at their max (peak: 1).
  limiter.threshold.value = -30;
  limiter.knee.value = 6;
  limiter.ratio.value = 18;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.1;
  limiter.connect(ctx.destination);

  const oscillators: OscillatorNode[] = [];
  pulses.forEach(({ offset, freq }) => {
    const start = when + offset;
    // Fundamental + octave + a sub-octave stacked for extra loudness/body, tamed by the
    // shared limiter above.
    [{ f: freq, peak: 1 }, { f: freq * 2, peak: 0.8 }, { f: freq / 2, peak: 0.5 }].forEach(({ f, peak }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = f;
      // Near-instant attack, held hold duration, then decay — hits hard and sharp
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.002);
      gain.gain.setValueAtTime(peak, start + hold);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
      osc.connect(gain);
      gain.connect(limiter);
      osc.start(start);
      osc.stop(start + decay);
      oscillators.push(osc);
    });
  });
  return oscillators;
};

export const scheduleBeep = (when: number): OscillatorNode[] =>
  emitPulses(when, [{ offset: 0, freq: 1400 }, { offset: 0.22, freq: 1400 }], 0.12, 0.2);

// Longer, distinct signal for the very end of an EMOM (vs. the per-minute beep above):
// 3 pulses instead of 2, each held longer, so it's unmistakably the "done" sound.
export const scheduleFinalBeep = (when: number): OscillatorNode[] =>
  emitPulses(
    when,
    [{ offset: 0, freq: 1400 }, { offset: 0.3, freq: 1400 }, { offset: 0.6, freq: 1400 }],
    0.25,
    0.35,
  );

// Cancels oscillators scheduled via scheduleBeep, whether or not they've started yet.
export const cancelBeep = (oscillators: OscillatorNode[]) => {
  oscillators.forEach(osc => {
    try { osc.stop(); } catch { /* already stopped/ended */ }
  });
};
