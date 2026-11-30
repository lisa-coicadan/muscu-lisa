// Courbe d'un ressort, pour les animations du navigateur, sans bibliothèque : la fonction
// `linear()` de CSS accepte une suite de points, qu'on calcule ici.

/**
 * @param dampingRatio entre 0 et 1 exclus ; plus il est bas, plus le rebond est marqué.
 * @param response temps de réaction du ressort, en secondes (plus bas = plus vif).
 * @param duration durée de l'animation, en secondes.
 */
export function springPoints(dampingRatio: number, response: number, duration: number, steps = 40): number[] {
  const omega = (2 * Math.PI) / response;
  const damped = omega * Math.sqrt(1 - dampingRatio ** 2);
  return Array.from({ length: steps + 1 }, (_, i) => {
    if (i === steps) return 1; // arrivée exacte, sans reste d'oscillation
    const t = (duration * i) / steps;
    const envelope = Math.exp(-dampingRatio * omega * t);
    return 1 - envelope * (Math.cos(damped * t) + ((dampingRatio * omega) / damped) * Math.sin(damped * t));
  });
}

export function springEasing(dampingRatio: number, response: number, duration: number): string {
  const points = springPoints(dampingRatio, response, duration).map(v => Number(v.toFixed(4)));
  return `linear(${points.join(', ')})`;
}

/** Faux sur les navigateurs trop anciens (iPhone avant iOS 17.2) : prévoir un repli. */
export function supportsLinearEasing(): boolean {
  return typeof CSS !== 'undefined' && !!CSS.supports?.('animation-timing-function', 'linear(0, 1)');
}
