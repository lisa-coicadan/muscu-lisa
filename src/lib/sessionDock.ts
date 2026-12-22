// « Série en cours » (le bas de l'écran de séance) : ses deux réglages gardés d'une séance à
// l'autre, et les règles de ses boutons − et +. Préférences d'écran, comme le coin du chrono :
// leur propre clé, jamais dans AppData (ni sauvegarde, ni compte).
import type { SetLog } from './types';
import { isAllowedReps } from './missedReps';
import { isBodyweightOptionalExercise } from './exerciseNormalize';

const DOCK_KEY = 'fitness-tracker-session-dock';
const AUTO_REST_KEY = 'fitness-tracker-auto-rest';

const read = (key: string): boolean => {
  try { return localStorage.getItem(key) !== 'off'; } catch { return true; }
};
const write = (key: string, on: boolean) => {
  try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* stockage indisponible */ }
};

/** Remontée tant qu'elle ne l'a pas baissée. */
export const loadDockOpen = () => read(DOCK_KEY);
export const saveDockOpen = (on: boolean) => write(DOCK_KEY, on);
/** Repos lancé à la validation d'une série, tant qu'elle ne l'a pas coupé. */
export const loadAutoRest = () => read(AUTO_REST_KEY);
export const saveAutoRest = (on: boolean) => write(AUTO_REST_KEY, on);

export const WEIGHT_STEP = 2.5;

/** La valeur d'après un toucher sur − ou +, ou undefined quand elle n'est pas permise. */
export function stepField(set: SetLog, field: 'weight' | 'reps', direction: 1 | -1): number | undefined {
  if (field === 'reps') {
    const reps = set.reps + direction;
    return reps < 0 || !isAllowedReps(set, reps) ? undefined : reps;
  }
  const weight = Math.round((set.weight + direction * WEIGHT_STEP) * 100) / 100;
  // Sous zéro, c'est une aide (élastique, machine) : seulement au poids du corps.
  if (weight >= 0 || isBodyweightOptionalExercise(set.exerciseName)) return weight;
  return set.weight > 0 ? 0 : undefined;
}

/** Repos par défaut : par pas de 15 s, entre 15 s et 10 min. */
export const stepRest = (seconds: number, direction: 1 | -1): number =>
  Math.min(600, Math.max(15, (direction > 0 ? Math.floor(seconds / 15) + 1 : Math.ceil(seconds / 15) - 1) * 15));

export const formatClock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Une série et ses drop sets, qui se valident ensemble (`index` peut être l'un d'eux). */
export function cascadeOf(sets: SetLog[], index: number): number[] {
  let anchor = index;
  while (anchor > 0 && sets[anchor].dropSetStage) anchor--;
  const all = [anchor];
  for (let i = anchor + 1; i < sets.length && sets[i].dropSetStage && sets[i].exerciseId === sets[anchor].exerciseId; i++) all.push(i);
  return all;
}
