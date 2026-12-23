// « Série en cours » (le bas de l'écran de séance) : son réglage gardé d'une séance à
// l'autre, et les règles de ses boutons − et +. Préférences d'écran, comme le coin du chrono :
// leur propre clé, jamais dans AppData (ni sauvegarde, ni compte).
import type { ExerciseEquipment, SetLog } from './types';
import { suggestEquipment } from './equipment';
import { isAllowedReps } from './missedReps';
import { isBodyweightOptionalExercise } from './exerciseNormalize';

const AUTO_REST_KEY = 'fitness-tracker-auto-rest';

const read = (key: string): boolean => {
  try { return localStorage.getItem(key) !== 'off'; } catch { return true; }
};
const write = (key: string, on: boolean) => {
  try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* stockage indisponible */ }
};

/** Repos lancé à la validation d'une série, tant qu'elle ne l'a pas coupé. */
export const loadAutoRest = () => read(AUTO_REST_KEY);
export const saveAutoRest = (on: boolean) => write(AUTO_REST_KEY, on);

const DEFAULT_STEP = 2.5;
/** À partir de cette charge, on change les disques de 5 en 5. */
const HEAVY_KG = 80;
const ALWAYS_HEAVY = /hip[\s-]*th?rust|presse?\s+(à|a)\s+cuisse|leg\s*press/i;

/** Ce qu'ajoute un toucher : 2 kg aux haltères, 5 kg sur les charges lourdes, 2,5 kg sinon. */
export function weightStepOf(set: Pick<SetLog, 'exerciseName' | 'weight'>, equipment: ExerciseEquipment | undefined, direction: 1 | -1): number {
  if (isBodyweightOptionalExercise(set.exerciseName)) return DEFAULT_STEP;
  if ((equipment ?? suggestEquipment(set.exerciseName)) === 'halteres') return 2;
  // En redescendant de 80, on retombe sur 77,5 : le même chemin qu'à l'aller.
  const heavy = direction > 0 ? set.weight >= HEAVY_KG : set.weight > HEAVY_KG;
  return heavy || ALWAYS_HEAVY.test(set.exerciseName) ? 5 : DEFAULT_STEP;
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
