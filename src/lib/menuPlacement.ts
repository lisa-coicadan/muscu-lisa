// Où poser le pop-up « ⋯ » pour qu'il montre tout son contenu sans défiler. D'abord sous le
// bouton, sinon au-dessus ; s'il ne tient ni l'un ni l'autre, il remonte par-dessus le bouton.
export const MENU_MARGIN = { top: 60, bottom: 96 }; // encoche en haut, barre d'onglets en bas
const GAP = 4;

export interface MenuPlacement {
  side: 'top' | 'bottom';
  /** Distance au bouton ; négative quand le pop-up le recouvre. */
  offset: number;
  /** Seul cas où il défile encore : un contenu plus haut que l'écran. */
  maxHeight: number;
}

export function menuPlacement(button: { top: number; bottom: number }, height: number, screenHeight: number): MenuPlacement {
  const maxHeight = screenHeight - MENU_MARGIN.top - MENU_MARGIN.bottom;
  const below = screenHeight - MENU_MARGIN.bottom - button.bottom - GAP;
  const above = button.top - GAP - MENU_MARGIN.top;
  if (height <= below) return { side: 'bottom', offset: GAP, maxHeight };
  if (height <= above) return { side: 'top', offset: GAP, maxHeight };
  return { side: 'bottom', offset: GAP + below - Math.min(height, maxHeight), maxHeight };
}
