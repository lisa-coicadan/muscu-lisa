// ESSAI TEMPORAIRE, seulement dans « Muscu DEV » (22/12/2026) : chercher un bip qui sonne en mode
// silencieux sans toucher à la musique. Hors Muscu DEV, ou sur « 1 », rien ne change.
// Essai n°3 (après celui de Lisa : seul l'élément audio sonne en silencieux, mais il coupe la musique
// et le bip était trop fort) : 1 = bip actuel (Web Audio) · 2 = élément audio, bip doux · 3 = élément
// audio, bip doux, session « transient » demandée juste au moment du bip.
export const SOUND_TRIAL_KEY = 'muscu-dev-essai-son-3';
export const SOUND_TRIALS = ['1', '2', '3'] as const;

const isDev = () => import.meta.env.VITE_APP_CHANNEL === 'dev';
export const getSoundTrial = (): string => {
  if (!isDev()) return '1';
  try { return localStorage.getItem(SOUND_TRIAL_KEY) || '1'; } catch { return '1'; }
};
export const setSoundTrial = (t: string) => {
  try { localStorage.setItem(SOUND_TRIAL_KEY, t); } catch { /* ignore */ }
};

// Fichier WAV fabriqué ici (8 bits, mono) : 2 bips doux (sinus 1000 Hz, volume réduit), ou du silence.
const wav = (silent: boolean): string => {
  const rate = 22050;
  const secs = silent ? 1 : 0.5;
  const n = Math.floor(rate * secs);
  const buf = new Uint8Array(44 + n);
  const dv = new DataView(buf.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
  str(36, 'data'); dv.setUint32(40, n, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const local = t % 0.25;
    const env = !silent && local < 0.15 ? Math.min(1, local / 0.01, (0.15 - local) / 0.02) : 0;
    buf[44 + i] = Math.round(128 + 45 * env * Math.sin(2 * Math.PI * 1000 * t));
  }
  let bin = '';
  buf.forEach(b => { bin += String.fromCharCode(b); });
  return `data:audio/wav;base64,${btoa(bin)}`;
};

type SessionNav = Navigator & { audioSession?: { type: string } };
let sessionTouched = false;
const setSession = (type: string) => {
  const s = (navigator as SessionNav).audioSession;
  if (!s) return;
  if (type === 'auto' && !sessionTouched) return;
  try { s.type = type; sessionTouched = type !== 'auto'; } catch { /* refusé */ }
};

let beepEl: HTMLAudioElement | null = null;
let silentEl: HTMLAudioElement | null = null;

/** Le bip de fin passe-t-il par l'élément audio (essais 2 et 3) plutôt que par Web Audio ? */
export const trialUsesElement = () => ['2', '3'].includes(getSoundTrial());

/** À appeler dans le toucher « Démarrer » : iOS n'autorise le son que pendant un toucher. */
export const trialOnStart = () => {
  const t = getSoundTrial();
  if (t === '1') return;
  setSession('auto');
  if (t === '2' || t === '3') {
    beepEl ??= new Audio(wav(false));
    const el = beepEl;
    el.muted = true;
    el.play().then(() => { el.pause(); el.currentTime = 0; el.muted = false; }).catch(() => { el.muted = false; });
  }
  if (t === '4') {
    silentEl ??= new Audio(wav(true));
    silentEl.loop = true;
    silentEl.play().catch(() => {});
  }
};

/** Fin du repos. */
export const trialOnEnd = () => {
  const t = getSoundTrial();
  if (t === '3') setSession('transient');
  if ((t === '2' || t === '3') && beepEl) {
    beepEl.currentTime = 0; beepEl.muted = false;
    beepEl.play().catch(() => {});
    if (t === '3') setTimeout(() => setSession('auto'), 1500);
  }
  if (t === '4') setTimeout(trialStop, 2000);
};

export const trialStop = () => { silentEl?.pause(); };
