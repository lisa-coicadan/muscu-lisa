// « D'habitude » : l'allure des dernières sorties du même sport, quelle que soit leur distance (choix de Lisa).
import type { CardioActivityType, CardioSession } from './types';

const LAST = 5;
const NEEDED = 3;
// L'écart réel fait 2 ou 3 pixels : il est agrandi pour se voir. Les vrais chiffres sont dans le détail.
const ZOOM = 5;

export interface UsualPace {
  session: CardioSession;
  /** min/km, comme partout. */
  pace: number;
  /** Allure des 3 à 5 sorties d'avant ; null s'il y en a moins de 3. */
  usual: number | null;
  /** Nombre de sorties d'avant prises en compte. */
  count: number;
  /** Secondes gagnées sur l'habitude, par km (par 100 m en natation) : positif = plus vite. */
  gain: number | null;
  /** Hauteurs des deux barres, en minutes : égales à l'allure d'habitude. */
  bars: { duration: number; distance: number };
}

/** `chronological` : sorties d'un seul sport, avec leur distance, de la plus ancienne à la plus récente. */
export function withUsualPace(chronological: { session: CardioSession; pace: number }[], type: CardioActivityType | null): UsualPace[] {
  const seconds = (pace: number) => Math.round(pace * 60 * (type === 'Natation' ? 0.1 : 1));
  return chronological.map(({ session, pace }, i) => {
    const before = chronological.slice(Math.max(0, i - LAST), i).map(p => p.session);
    const duration = session.durationMinutes;
    if (before.length < NEEDED) return { session, pace, usual: null, count: before.length, gain: null, bars: { duration, distance: duration } };
    const usual = before.reduce((a, s) => a + s.durationMinutes, 0) / before.reduce((a, s) => a + s.distanceKm!, 0);
    const gain = seconds(usual) - seconds(pace);
    // Borné : une sortie très différente (marche, fractionné) ne doit pas écraser les autres barres.
    const gap = gain ? (session.distanceKm! * usual - duration) * ZOOM : 0;
    const distance = Math.min(Math.max(duration + gap, duration * 0.4), duration * 1.6);
    return { session, pace, usual, count: before.length, gain, bars: { duration, distance } };
  });
}
