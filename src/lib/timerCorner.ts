// Coin où la bulle du chrono a été posée. Gardé dans les données (AppData.timerCorner) ; la clé du téléphone sert de secours.
export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
const CORNER_STORAGE_KEY = 'fitness-tracker-timer-corner';
const CORNERS: Corner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

export function savedCorner(): Corner | undefined {
  try {
    const stored = localStorage.getItem(CORNER_STORAGE_KEY);
    if ((CORNERS as string[]).includes(stored || '')) return stored as Corner;
  } catch { /* localStorage unavailable (private browsing, etc.) */ }
  return undefined;
}

export function saveCorner(corner: Corner) {
  try { localStorage.setItem(CORNER_STORAGE_KEY, corner); } catch { /* ignore */ }
}
