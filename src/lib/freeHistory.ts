// Séance libre : retrouver un exercice dans tout l'historique, d'après ce qu'elle tape.
import type { SessionLog, SetLog, WorkoutType } from './types';
import { EQUIPMENT_LABELS } from './types';
import { comparisonKey } from './statsPage';
import { buildSetMethodResolver } from './setMethod';
import { detectEquipmentFromName, detectUnilateralFromName, foldAccents, isBodyweightOptionalExercise, movementName, normalizeExerciseName, splitEquipmentVariant } from './exerciseNormalize';
import { UNNAMED_EXERCISE } from './freeSession';

export type ExerciseTags = Pick<SetLog, 'exerciseName' | 'equipment' | 'unilateral' | 'otherMachine'>;

export interface FreeHistory {
  date: string;
  typeName: string;
  weights: number[];
  reps: number[];
  timed: boolean;
  /** La série réussie la plus lourde ; absente sans charge (au temps, poids du corps nu). */
  best?: { weight: number; reps: number };
  /** Reprise d'une séance de deload : charges déjà allégées. */
  deload?: boolean;
}

// Reconnaître un nom coûte cher, et l'écran se redessine chaque seconde.
const keys = new Map<string, string>();
const keyOf = (s: ExerciseTags): string => {
  const id = `${s.exerciseName}|${s.equipment ?? ''}|${s.unilateral ?? ''}|${s.otherMachine ? 'autre' : ''}`;
  if (!keys.has(id)) {
    // Un matériel écrit dans le nom (« Curl haltères ») vaut le même matériel choisi dans le menu.
    keys.set(id, comparisonKey({
      ...s,
      equipment: s.equipment ?? detectEquipmentFromName(s.exerciseName),
      unilateral: s.unilateral ?? (detectUnilateralFromName(s.exerciseName) || undefined),
    } as SetLog));
  }
  return keys.get(id)!;
};
export const sameExercise = (a: ExerciseTags, b: ExerciseTags): boolean => keyOf(a) === keyOf(b);

const newestFirst = (sessions: SessionLog[]) =>
  [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.startTime - a.startTime);
const isWork = (x: SetLog) => !x.isWarmup && !x.dropSetStage;
const succeeded = (x: SetLog) => isWork(x) && x.completed && !x.failed;

/**
 * La dernière fois que cet exercice a été fait, dans n'importe quelle séance, à matériel égal.
 * Un deload, une méthode (5/3/1, Cluster, EMOM) ou un test de 1RM ne servent que s'il n'y a rien d'autre.
 */
export function freeHistory(sessions: SessionLog[], workoutTypes: WorkoutType[], set: ExerciseTags): FreeHistory | undefined {
  const key = keyOf(set);
  const methodOf = buildSetMethodResolver(workoutTypes);
  const ordered = newestFirst(sessions);
  const find = (ordinary: boolean): FreeHistory | undefined => {
    for (const s of ordered) {
      if (ordinary && s.isDeload) continue;
      const work = s.sets.filter(x => isWork(x) && keyOf(x) === key && !(ordinary && (x.isTestMax || methodOf(x))));
      if (!work.some(succeeded)) continue;
      const loaded = work.filter(x => succeeded(x) && (x.weight > 0 || isBodyweightOptionalExercise(x.exerciseName)))
        .sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
      return {
        ...(loaded ? { best: { weight: loaded.weight, reps: loaded.reps } } : {}),
        ...(s.isDeload ? { deload: true } : {}),
        date: s.date, typeName: s.workoutTypeName, weights: work.map(x => x.weight), reps: work.map(x => x.reps), timed: work.some(x => x.timed),
      };
    }
    return undefined;
  };
  return find(true) ?? find(false);
}

export interface KnownExercise extends ExerciseTags { label: string }

/** « Développé couché Haltères » : le matériel est ajouté s'il n'est pas déjà dans le nom. */
export const exerciseLabel = ({ exerciseName, equipment, unilateral }: ExerciseTags): string => [
  exerciseName,
  equipment && detectEquipmentFromName(exerciseName) !== equipment ? EQUIPMENT_LABELS[equipment] : '',
  unilateral && !detectUnilateralFromName(exerciseName) ? 'unilatéral' : '',
].filter(Boolean).join(' ');

/** Tous les exercices déjà faits, le plus récent d'abord, un par matériel. */
export function knownExercises(sessions: SessionLog[]): KnownExercise[] {
  const found = new Map<string, KnownExercise>();
  newestFirst(sessions).forEach(s => s.sets.forEach(x => {
    // Fait sur une autre machine : même exercice, une seule proposition.
    const tags: ExerciseTags = { exerciseName: x.exerciseName, equipment: x.equipment, unilateral: x.unilateral };
    if (!succeeded(x) || x.exerciseName === UNNAMED_EXERCISE || found.has(keyOf(tags))) return;
    found.set(keyOf(tags), { ...tags, label: exerciseLabel(tags) });
  }));
  return [...found.values()];
}

const fold = (s: string) => foldAccents(s).replace(/[^a-z0-9]+/g, ' ').trim();

/** Même nom, aux accents, majuscules et ponctuation près. */
export const sameName = (a: string, b: string): boolean => fold(a) === fold(b);

/** Ce qui correspond à la saisie : sans accents ni majuscules, mots entamés ou abréviation (« dc »). */
export function searchExercises(known: KnownExercise[], query: string, limit = 5): KnownExercise[] {
  const words = fold(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const movement = movementName(query);
  const scored = known.flatMap(k => {
    const own = fold(k.label);
    const all = ` ${own} ${fold(normalizeExerciseName(k.exerciseName))}`;
    if (words.every(w => all.includes(` ${w}`))) return [{ k, rank: own.startsWith(words[0]) ? 0 : 1 }];
    return movement && movementName(k.exerciseName) === movement ? [{ k, rank: 2 }] : [];
  });
  return scored.sort((a, b) => a.rank - b.rank).slice(0, limit).map(x => x.k);
}

/**
 * Un nom tapé en entier : l'exercice connu qui lui correspond. Sans matériel précisé, c'est le
 * dernier utilisé qui est repris. Inconnu : seulement ce que le nom dit lui-même.
 */
export function recognizeExercise(known: KnownExercise[], name: string): ExerciseTags {
  const typed: ExerciseTags = { exerciseName: name, equipment: detectEquipmentFromName(name), unilateral: detectUnilateralFromName(name) || undefined };
  const { base } = splitEquipmentVariant(name);
  const match = known.find(k => fold(k.label) === fold(name))
    ?? known.find(k => (typed.equipment
      ? sameExercise(k, typed)
      : !!k.unilateral === !!typed.unilateral && splitEquipmentVariant(k.exerciseName).base === base));
  if (!match) return typed;
  const written = detectEquipmentFromName(match.exerciseName);
  // Le même nom écrit sans accents ni majuscules reprend l'orthographe connue.
  const exerciseName = fold(match.label) === fold(name) || fold(match.exerciseName) === fold(name) ? match.exerciseName : name;
  return { exerciseName, equipment: match.equipment ?? (written === typed.equipment ? undefined : written), unilateral: match.unilateral };
}

/**
 * Récap, détail et amis : la séance d'avant à laquelle l'exercice se compare. Même choix que pour
 * la charge préremplie : une séance ordinaire d'abord, une méthode ou un deload à défaut.
 */
export function lastTimeFor(earlier: SessionLog[], set: ExerciseTags, workoutTypes: WorkoutType[]): SessionLog | undefined {
  const methodOf = buildSetMethodResolver(workoutTypes);
  const has = (s: SessionLog, ordinary: boolean) => s.sets.some(x => succeeded(x) && keyOf(x) === keyOf(set) && !(ordinary && (x.isTestMax || methodOf(x))));
  const ordered = newestFirst(earlier);
  return ordered.find(s => !s.isDeload && has(s, true)) ?? ordered.find(s => has(s, false));
}

/** « 17 déc. (Push) » */
export const sessionRef = (s: { date: string; workoutTypeName: string }): string =>
  `${new Date(`${s.date}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} (${s.workoutTypeName})`;
