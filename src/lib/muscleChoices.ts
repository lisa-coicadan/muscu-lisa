import type { AppData } from './types';

/** Garde les classements d'exercices de `current` absents de `next` ; pour le même exercice, celui de `next` compte. */
export function keepMuscleChoices<T extends Pick<AppData, 'muscleChoices'>>(next: T, current: Pick<AppData, 'muscleChoices'>): T {
  const missing = Object.keys(current.muscleChoices ?? {}).some(name => !next.muscleChoices?.[name]);
  return missing ? { ...next, muscleChoices: { ...current.muscleChoices, ...next.muscleChoices } } : next;
}
