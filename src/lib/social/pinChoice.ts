// Épingles choisies : gardées dans les données (AppData.profilePins), donc dans le compte ; la clé du téléphone sert de secours.
const PINS_KEY = 'friends-pins';
const DEFAULT_PINS = ['Meilleur 1RM estimé', 'Dernier record', 'Exercice favori'];
export const savedPins = (): string[] | undefined => {
  try {
    const pins: unknown = JSON.parse(localStorage.getItem(PINS_KEY) ?? 'null');
    return Array.isArray(pins) ? pins.filter((p): p is string => typeof p === 'string') : undefined;
  } catch { return undefined; }
};
export const readPins = (): string[] => savedPins() ?? DEFAULT_PINS;
export const writePins = (pins: string[]) => {
  try { localStorage.setItem(PINS_KEY, JSON.stringify(pins)); } catch { /* stockage plein */ }
};
