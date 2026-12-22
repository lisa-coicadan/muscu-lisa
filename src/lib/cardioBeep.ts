import type { SessionCardio } from './types';
import { cancelBeep, getSharedAudioContext, scheduleBeep } from './beep';

// Bips programmés par chrono, gardés hors de React : passer à l'historique d'un exercice démonte
// puis remonte le moteur, et un bip reprogrammé hors d'un toucher peut rester muet sur iPhone.
export const armed = new Map<string, { key: string; beeps: OscillatorNode[]; drop?: ReturnType<typeof setTimeout> }>();
export const keyOf = (c: SessionCardio) => `${c.startedAt}|${c.durationMinutes}`;

/** À appeler DANS le toucher « Démarrer », comme le chrono de repos : c'est ce qui fait sonner
 *  le bip sur iPhone, y compris en mode silencieux. Renvoie le cardio lancé. */
export function startCardio(c: SessionCardio, now = Date.now()): SessionCardio {
  const ctx = getSharedAudioContext();
  const started = { ...c, startedAt: now };
  const old = armed.get(c.id);
  if (old) { clearTimeout(old.drop); cancelBeep(old.beeps); }
  armed.set(c.id, { key: keyOf(started), beeps: ctx ? scheduleBeep(ctx.currentTime + c.durationMinutes * 60) : [] });
  return started;
}
