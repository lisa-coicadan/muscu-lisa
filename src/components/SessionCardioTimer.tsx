import { useEffect, useRef } from 'react';
import type { SessionCardio } from '@/lib/types';
import { finishCardio, secondsLeft } from '@/lib/sessionCardio';
import { cancelBeep, getSharedAudioContext, holdAudioAwake, releaseSoon, ringMissedBeep, scheduleBeep } from '@/lib/beep';
import { armed, keyOf } from '@/lib/cardioBeep';

interface Props {
  cardio: SessionCardio;
  onChange: (c: SessionCardio) => void;
}

// Le moteur du chrono cardio, sans rien à l'écran : fin à l'heure réelle, même bip que le chrono de repos, écran gardé allumé.
// Séparé de la carte pour tourner aussi quand l'historique d'un exercice est ouvert (comme RestTimer).
const SessionCardioTimer = ({ cardio, onChange }: Props) => {
  const latest = useRef({ cardio, onChange });
  latest.current = { cardio, onChange };

  useEffect(() => {
    const id = latest.current.cardio.id;
    const key = keyOf(latest.current.cardio);
    const kept = armed.get(id);
    if (kept) clearTimeout(kept.drop);
    // Bips déjà programmés par le toucher (ou par ce même chrono avant un changement d'écran) : on les garde.
    const reuse = kept?.key === key;
    if (kept && !reuse) cancelBeep(kept.beeps);
    let beeps: OscillatorNode[] = reuse ? kept.beeps : [];
    const store = () => armed.set(id, { key, beeps });
    let ended = false;
    let missed = false; // moteur audio endormi pendant le compte : le bip programmé n'est plus sûr
    let release = () => {}; // moteur audio gardé éveillé tant que le chrono tourne (sinon l'iPhone l'endort)
    const plan = () => {
      cancelBeep(beeps);
      const ctx = getSharedAudioContext();
      const remaining = secondsLeft(latest.current.cardio, Date.now());
      beeps = ctx && remaining > 0 ? scheduleBeep(ctx.currentTime + remaining) : [];
      store();
      missed = false;
    };
    const tick = (first = false) => {
      if (ended) return;
      const { cardio: c, onChange: change } = latest.current;
      const now = Date.now();
      const ctx = getSharedAudioContext();
      if (ctx && ctx.state !== 'running' && document.visibilityState === 'visible') missed = true;
      if (secondsLeft(c, now) > 0) return;
      ended = true;
      // Fin découverte en retard (écran verrouillé, autre app) : on sonne maintenant.
      // Pas à l'ouverture de l'app, où la fin peut dater de plusieurs heures.
      const late = now - (c.startedAt! + c.durationMinutes * 60_000) > 2000;
      if (!first && (late || missed)) {
        cancelBeep(beeps);
        ringMissedBeep();
      }
      // Même signal que le chrono de repos, vibration comprise là où le téléphone la permet.
      if (!first) { try { navigator.vibrate?.([200, 100, 200]); } catch { /* vibration refusée */ } }
      releaseSoon(release);
      release = () => {};
      change(finishCardio(c, now));
    };

    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
    let lock: { release(): Promise<void> } | null = null;
    let gone = false;
    const keepAwake = () => {
      nav.wakeLock?.request('screen').then(s => {
        if (gone) s.release().catch(() => {});
        else lock = s;
      }).catch(() => {}); // refusé (mode économie d'énergie…) : le chrono reste juste
    };
    // Le système relâche l'écran dès qu'on quitte l'app : on le redemande au retour.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      tick();
      if (!ended) { plan(); keepAwake(); }
    };

    tick(true);
    if (!ended) { if (reuse) store(); else plan(); keepAwake(); release = holdAudioAwake(); }
    const timer = setInterval(() => tick(), 500);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      gone = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release().catch(() => {});
      release();
      if (ended) { armed.delete(id); return; } // arrivé à zéro : le bip doit sonner jusqu'au bout
      // Démonté sans être fini : arrêté, retiré… ou simple changement d'écran, où il est remonté
      // tout de suite. On n'annule le bip que s'il n'est pas repris aussitôt.
      const entry = armed.get(id);
      if (entry) entry.drop = setTimeout(() => { cancelBeep(entry.beeps); armed.delete(id); }, 0);
    };
  }, [cardio.startedAt, cardio.durationMinutes]);

  return null;
};

export default SessionCardioTimer;
