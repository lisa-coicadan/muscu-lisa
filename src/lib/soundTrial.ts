// ESSAI TEMPORAIRE, seulement dans « Muscu DEV » (22/12/2026). Constat de Lisa : le bip programmé
// ne part qu'au toucher suivant, donc l'iPhone endort le moteur audio pendant le repos. Chaque
// essai garde le moteur éveillé (un son inaudible très grave tourne pendant le repos) et demande
// à l'iPhone un type de son différent. Hors Muscu DEV, rien de tout ça ne s'exécute.
// 1 = réglage par défaut · 2 = « ambient » · 3 = « transient » · 4 = « playback ».
import { resetSharedAudioContext } from './beep';

export const SOUND_TRIAL_KEY = 'muscu-dev-essai-son-4';
export const SOUND_TRIALS = ['1', '2', '3', '4'] as const;
const SESSION: Record<string, string> = { '1': 'auto', '2': 'ambient', '3': 'transient', '4': 'playback' };

const isDev = () => import.meta.env.VITE_APP_CHANNEL === 'dev';
export const getSoundTrial = (): string | null => {
  if (!isDev()) return null;
  try { return localStorage.getItem(SOUND_TRIAL_KEY); } catch { return null; }
};
export const setSoundTrial = (t: string) => {
  try { localStorage.setItem(SOUND_TRIAL_KEY, t); } catch { /* ignore */ }
};

type SessionNav = Navigator & { audioSession?: { type: string } };
const session = () => (navigator as SessionNav).audioSession;

/** Avant de réveiller le moteur audio, dans le toucher. Change le type de son si besoin. */
export const trialBeforeAudio = () => {
  const t = getSoundTrial();
  const s = session();
  if (!t || !s) return;
  const wanted = SESSION[t];
  if (s.type === wanted) return;
  try { s.type = wanted; } catch { return; }
  resetSharedAudioContext(); // l'ancien moteur reste muet après un changement de type
};

let keepAlive: { osc: OscillatorNode; gain: GainNode } | null = null;

/** Son inaudible (25 Hz, très faible) pendant le repos, pour que l'iPhone n'endorme pas le moteur. */
export const trialKeepAlive = (ctx: AudioContext | null) => {
  if (!getSoundTrial() || !ctx) return;
  trialStop();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 25;
  gain.gain.value = 0.002;
  osc.connect(gain); gain.connect(ctx.destination);
  osc.start();
  keepAlive = { osc, gain };
};

export const trialOnEnd = () => { if (keepAlive) setTimeout(trialStop, 1500); };

export const trialStop = () => {
  if (!keepAlive) return;
  try { keepAlive.osc.stop(); keepAlive.osc.disconnect(); keepAlive.gain.disconnect(); } catch { /* déjà arrêté */ }
  keepAlive = null;
};

/** Ligne d'état affichée sous les chiffres : état du moteur et type de son de l'iPhone. */
export const audioDiag = (ctx: AudioContext | null): string =>
  `moteur : ${ctx ? ctx.state : 'aucun'} · type : ${session()?.type ?? 'inconnu'}`;
