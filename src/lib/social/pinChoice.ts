// Épingles du profil : retirées de l'app (Lisa, 31/12/2026). Le choix reste gardé sans être montré, pour ne rien effacer.
// Gardées dans les données (AppData.profilePins), donc dans le compte ; la clé du téléphone sert de secours.
const PINS_KEY = 'friends-pins';
export const savedPins = (): string[] | undefined => {
  try {
    const pins: unknown = JSON.parse(localStorage.getItem(PINS_KEY) ?? 'null');
    return Array.isArray(pins) ? pins.filter((p): p is string => typeof p === 'string') : undefined;
  } catch { return undefined; }
};
