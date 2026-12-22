// Shared Web Audio beep used by RestTimer and EmomTimer.

// Persistent AudioContext — created once on first user gesture.
// Web Audio API by default mixes with background media (Spotify/Apple Music on iOS)
// as long as we never touch an HTMLAudioElement.
let sharedCtx: AudioContext | null = null;
// Décision de Lisa : le chrono ne touche JAMAIS à la musique, donc jamais à la session audio
// de l'iPhone (aucun navigator.audioSession). Conséquence : le bip suit l'interrupteur silencieux.
// ESSAI TEMPORAIRE, seulement dans « Muscu DEV » (22/12/2026) : retrouver le réglage qui sonne
// en mode silencieux sans couper la musique. Absent ou « auto » : comportement normal, inchangé.
export const SOUND_TRIAL_KEY = 'muscu-dev-essai-son';
export const SOUND_TRIALS = ['auto', 'ambient', 'transient', 'playback'] as const;
export const getSoundTrial = (): string => {
  try { return localStorage.getItem(SOUND_TRIAL_KEY) || 'auto'; } catch { return 'auto'; }
};
let trialApplied = 'auto';
export const setSoundTrial = (type: string) => {
  try { localStorage.setItem(SOUND_TRIAL_KEY, type); } catch { /* ignore */ }
};
const applySoundTrial = () => {
  const wanted = getSoundTrial();
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (!session || wanted === trialApplied) return;
  try { session.type = wanted; } catch { return; }
  trialApplied = wanted;
  // Changer de session laisse l'ancien moteur muet sur iOS : on en recrée un.
  if (sharedCtx) { const old = sharedCtx; sharedCtx = null; old.close?.().catch?.(() => {}); }
};

export const getSharedAudioContext = (): AudioContext | null => {
  try {
    if (import.meta.env.VITE_APP_CHANNEL === 'dev') applySoundTrial();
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

/** Bip de fin découvert en retard (téléphone verrouillé, autre app) : on le joue tout de suite. */
export const ringMissedBeep = () => {
  const ctx = getSharedAudioContext();
  if (ctx) scheduleBeep(ctx.currentTime);
};

// Cancels oscillators scheduled via scheduleBeep, whether or not they've started yet.
export const cancelBeep = (oscillators: OscillatorNode[]) => {
  oscillators.forEach(osc => {
    try { osc.stop(); } catch { /* already stopped/ended */ }
  });
};
