// « Série en cours » (le bas de l'écran de séance) : son réglage gardé d'une séance à
// l'autre, et les règles de ses boutons − et +. Le chrono automatique est gardé dans les données
// (AppData.autoRest), donc dans le compte ; la clé du téléphone sert de secours.
import type { ExerciseEquipment, SetLog } from './types';
import { isHeavyLoad, suggestEquipment } from './equipment';
import { isAllowedReps } from './missedReps';
import { isBodyweightOptionalExercise } from './exerciseNormalize';

const AUTO_REST_KEY = 'fitness-tracker-auto-rest';

const read = (key: string): boolean | undefined => {
  try { const v = localStorage.getItem(key); return v === null ? undefined : v !== 'off'; } catch { return undefined; }
};
const write = (key: string, on: boolean) => {
  try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* stockage indisponible */ }
};

/** Repos lancé à la validation d'une série, tant qu'elle ne l'a pas coupé. */
export const savedAutoRest = () => read(AUTO_REST_KEY);
export const loadAutoRest = () => savedAutoRest() ?? true;
export const saveAutoRest = (on: boolean) => write(AUTO_REST_KEY, on);

const DEFAULT_STEP = 2.5;

/** Ce qu'ajoute un toucher : 2 kg aux haltères, 5 kg sur les charges lourdes, 2,5 kg sinon. */
export function weightStepOf(set: Pick<SetLog, 'exerciseName' | 'weight'>, equipment: ExerciseEquipment | undefined, direction: 1 | -1): number {
  if (isBodyweightOptionalExercise(set.exerciseName)) return DEFAULT_STEP;
  if ((equipment ?? suggestEquipment(set.exerciseName)) === 'halteres') return 2;
  // En redescendant de 80, on retombe sur 77,5 : le même chemin qu'à l'aller.
  return isHeavyLoad(set.exerciseName, direction > 0 ? set.weight : set.weight - 0.01) ? 5 : DEFAULT_STEP;
}

/** La valeur d'après un toucher sur − ou +, ou undefined quand elle n'est pas permise. */
export function stepField(set: SetLog, field: 'weight' | 'reps', direction: 1 | -1, step = DEFAULT_STEP): number | undefined {
  if (field === 'reps') {
    const reps = set.reps + direction;
    return reps < 0 || !isAllowedReps(set, reps) ? undefined : reps;
  }
  const weight = Math.round((set.weight + direction * step) * 100) / 100;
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
