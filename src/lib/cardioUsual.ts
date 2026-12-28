// Allure moyenne des 3 ou 5 sorties précédentes du même sport, quelle que soit leur distance (choix de Lisa).
import type { CardioActivityType, CardioSession } from './types';

export type UsualCount = 3 | 5;
// L'écart réel fait 2 ou 3 pixels : il est agrandi pour se voir. Les vrais chiffres sont dans le détail.
const ZOOM = 5;

export interface UsualPace {
  session: CardioSession;
  /** min/km, comme partout. */
  pace: number;
  /** Allure moyenne des 3 ou 5 sorties d'avant ; null s'il en manque. */
  usual: number | null;
  /** Secondes gagnées sur la moyenne, par km (par 100 m en natation) : positif = plus vite. */
  gain: number | null;
  /** Hauteurs des deux barres, en minutes : égales à l'allure moyenne. */
  bars: { duration: number; distance: number };
}

/** `chronological` : sorties d'un seul sport, avec leur distance, de la plus ancienne à la plus récente. */
export function withUsualPace(chronological: { session: CardioSession; pace: number }[], type: CardioActivityType | null, count: UsualCount): UsualPace[] {
  const seconds = (pace: number) => Math.round(pace * 60 * (type === 'Natation' ? 0.1 : 1));
  return chronological.map(({ session, pace }, i) => {
    const before = chronological.slice(Math.max(0, i - count), i).map(p => p.session);
    const duration = session.durationMinutes;
    if (before.length < count) return { session, pace, usual: null, gain: null, bars: { duration, distance: duration } };
    const usual = before.reduce((a, s) => a + s.durationMinutes, 0) / before.reduce((a, s) => a + s.distanceKm!, 0);
    const gain = seconds(usual) - seconds(pace);
    // Borné : une sortie très différente (marche, fractionné) ne doit pas écraser les autres barres.
    const gap = gain ? (session.distanceKm! * usual - duration) * ZOOM : 0;
    const distance = Math.min(Math.max(duration + gap, duration * 0.4), duration * 1.6);
    return { session, pace, usual, gain, bars: { duration, distance } };
  });
}
