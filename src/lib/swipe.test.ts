import { describe, it, expect } from 'vitest';
import { shouldSwipeClose, swipeOffset, SWIPE_RESISTANCE_MAX } from './swipe';
import hookSource from '../hooks/useSwipeToClose.ts?raw';

describe('swipeOffset — résistance au glissement de fermeture', () => {
  it('suit le doigt dans le sens de la fermeture', () => {
    expect(swipeOffset(0)).toBe(0);
    expect(swipeOffset(120)).toBe(120);
  });

  it('cède moins que le doigt dans le mauvais sens', () => {
    expect(swipeOffset(-25)).toBe(-15);
    expect(swipeOffset(-49)).toBe(-21);
  });

  it('ne dépasse jamais la limite', () => {
    expect(swipeOffset(-1000)).toBe(-SWIPE_RESISTANCE_MAX);
  });

  it('est appliquée par le geste, dans les deux sens', () => {
    expect(hookSource).toContain('setDragX(swipeOffset(dx))');
    expect(hookSource).toContain('Math.abs(dx) > 10');
  });
});

describe('shouldSwipeClose — distance et vitesse', () => {
  it('ferme après un glissement lent de plus de 80 px, pas avant', () => {
    expect(shouldSwipeClose(81, 0)).toBe(true);
    expect(shouldSwipeClose(80, 0)).toBe(false);
  });

  it('ferme sur un petit coup sec', () => {
    expect(shouldSwipeClose(25, 800)).toBe(true);
  });

  it('ne ferme pas sur un petit geste mou', () => {
    expect(shouldSwipeClose(25, 200)).toBe(false);
  });

  it('annule quand le doigt repart vite vers la gauche', () => {
    expect(shouldSwipeClose(120, -600)).toBe(false);
  });

  it('ne ferme jamais à gauche du point de départ', () => {
    expect(shouldSwipeClose(-20, 2000)).toBe(false);
  });
});
