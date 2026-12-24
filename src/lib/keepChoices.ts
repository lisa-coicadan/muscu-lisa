import type { AppData } from './types';

/** Choix faits à la main que l'app ne retire jamais en silence : leur absence d'un côté est une perte, pas une suppression.
 *  Revenir à l'initiale s'enregistre (icône vide) au lieu d'effacer le champ. */
export const NEVER_REMOVED = ['muscleChoices', 'profileIcon', 'profileColor'] as const;
type Kept = Pick<AppData, typeof NEVER_REMOVED[number]>;

/** Garde les choix de `current` absents de `next` (exercices classés, icône de profil) ; s'ils existent des deux côtés, ceux de `next` comptent. */
export function keepChoices<T extends Kept>(next: T, current: Kept): T {
  const kept: Kept = {};
  if (Object.keys(current.muscleChoices ?? {}).some(name => !next.muscleChoices?.[name])) kept.muscleChoices = { ...current.muscleChoices, ...next.muscleChoices };
  if (next.profileIcon === undefined && current.profileIcon !== undefined) kept.profileIcon = current.profileIcon;
  if (next.profileColor === undefined && current.profileColor !== undefined) kept.profileColor = current.profileColor;
  return Object.keys(kept).length ? { ...next, ...kept } : next;
}
