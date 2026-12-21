import { useEffect, useRef } from 'react';
import type { SessionCardio } from '@/lib/types';
import { finishCardio, secondsLeft } from '@/lib/sessionCardio';
import { cancelBeep, getSharedAudioContext, onAudioRenewed, ringMissedBeep, scheduleBeep } from '@/lib/beep';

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
    let beeps: OscillatorNode[] = [];
    let ended = false;
    let missed = false; // moteur audio endormi pendant le compte : le bip programmé n'est plus sûr
    const plan = () => {
      cancelBeep(beeps);
      const ctx = getSharedAudioContext();
      const remaining = secondsLeft(latest.current.cardio, Date.now());
      beeps = ctx && remaining > 0 ? scheduleBeep(ctx.currentTime + remaining) : [];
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
    if (!ended) { plan(); keepAwake(); }
    const timer = setInterval(() => tick(), 500);
    const off = onAudioRenewed(plan);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      gone = true;
      clearInterval(timer);
      off();
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release().catch(() => {});
      if (!ended) cancelBeep(beeps); // arrivé à zéro : le bip doit sonner jusqu'au bout
    };
  }, [cardio.startedAt, cardio.durationMinutes]);

  return null;
};

export default SessionCardioTimer;
