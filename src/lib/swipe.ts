import { project } from './momentum';

// Position d'un panneau pendant le glissement de fermeture (voir useSwipeToClose). Vers la
// droite (le sens qui ferme) il suit le doigt ; dans l'autre sens il cède un peu, de moins
// en moins, au lieu de bloquer net.
export const SWIPE_RESISTANCE_MAX = 24;

export function swipeOffset(dx: number): number {
  if (dx >= 0) return dx;
  return -Math.min(SWIPE_RESISTANCE_MAX, Math.sqrt(-dx) * 3);
}

// Distance à partir de laquelle un glissement lent ferme la page.
export const SWIPE_CLOSE_DISTANCE = 80;
const SWIPE_DECELERATION = 0.99;

// La décision se prend sur le point où le geste allait, pas sur celui où le doigt s'est
// levé : un petit coup sec ferme, et un retour rapide vers la gauche annule.
export function shouldSwipeClose(dx: number, velocityX: number): boolean {
  return dx > 0 && dx + project(velocityX, SWIPE_DECELERATION) > SWIPE_CLOSE_DISTANCE;
}
