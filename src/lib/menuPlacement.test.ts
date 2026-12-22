import { describe, expect, it } from 'vitest';
import { MENU_MARGIN, menuPlacement } from './menuPlacement';

const SCREEN = 844;
const button = (top: number) => ({ top, bottom: top + 44 });

describe('menuPlacement', () => {
  it('sous le bouton quand tout y tient', () => {
    expect(menuPlacement(button(150), 400, SCREEN)).toMatchObject({ side: 'bottom', offset: 4 });
  });

  it('au-dessus quand la place manque en bas', () => {
    expect(menuPlacement(button(600), 400, SCREEN)).toMatchObject({ side: 'top', offset: 4 });
  });

  it('bouton au milieu : recouvre le bouton et reste entier entre les marges', () => {
    for (let top = MENU_MARGIN.top; top < 700; top += 20) {
      const height = 493; // dix exercices
      const { side, offset, maxHeight } = menuPlacement(button(top), height, SCREEN);
      const start = side === 'bottom' ? top + 44 + offset : top - offset - height;
      expect(maxHeight).toBeGreaterThanOrEqual(height);
      expect(start).toBeGreaterThanOrEqual(MENU_MARGIN.top);
      expect(start + height).toBeLessThanOrEqual(SCREEN - MENU_MARGIN.bottom);
    }
  });

  it('plus haut que l’écran : prend toute la hauteur permise', () => {
    const { offset, maxHeight } = menuPlacement(button(400), 2000, SCREEN);
    expect(444 + offset).toBe(MENU_MARGIN.top);
    expect(maxHeight).toBe(SCREEN - MENU_MARGIN.top - MENU_MARGIN.bottom);
  });
});
