// Épingles choisies, gardées sur ce téléphone.
const PINS_KEY = 'friends-pins';
const DEFAULT_PINS = ['Meilleur 1RM estimé', 'Dernier record', 'Exercice favori'];
export const readPins = (): string[] => {
  try { return JSON.parse(localStorage.getItem(PINS_KEY) ?? '') as string[]; } catch { return DEFAULT_PINS; }
};
export const writePins = (pins: string[]) => {
  try { localStorage.setItem(PINS_KEY, JSON.stringify(pins)); } catch { /* stockage plein */ }
};
