// Vitesse et élan d'un geste : partagé par le glissement de fermeture (useSwipeToClose)
// et le minuteur réduit (RestTimer).

export interface MotionSample {
  x: number;
  y: number;
  t: number; // en millisecondes (event.timeStamp)
}

// Seuls les derniers instants comptent : un doigt qui s'arrête avant de se lever a une
// vitesse nulle, même s'il allait vite juste avant.
export const VELOCITY_WINDOW_MS = 100;

/** Vitesse au moment du lâcher, en pixels par seconde. Le dernier échantillon est le lâcher. */
export function releaseVelocity(samples: MotionSample[]): { vx: number; vy: number } {
  const last = samples[samples.length - 1];
  const first = last && samples.find(s => last.t - s.t <= VELOCITY_WINDOW_MS);
  const dt = first ? last.t - first.t : 0;
  if (dt <= 0) return { vx: 0, vy: 0 };
  return { vx: ((last.x - first.x) / dt) * 1000, vy: ((last.y - first.y) / dt) * 1000 };
}

/**
 * Distance que le geste parcourrait encore s'il continuait en ralentissant comme un
 * défilement (formule d'Apple, "Designing Fluid Interfaces"). Plus `decelerationRate` est
 * proche de 1, plus l'élan porte loin.
 */
export function project(velocity: number, decelerationRate: number): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}
