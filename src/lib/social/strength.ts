// « Qui est le plus fort ? » : comparer deux personnes de genre et de poids différents.
import type { Gender } from '@/lib/types';
import { EXERCISE_SHARES, LEVEL_ORDER, OLD_THRESHOLDS, levelThresholds, medianCompetitor, type CompetitionLift, type StandardMovement } from '@/lib/strengthStandards';
import { isBodyweightOptionalExercise, splitEquipmentVariant } from '@/lib/exerciseNormalize';
import { musclesOf, type Muscle } from '@/lib/muscles';

/** Place dans nos niveaux, avec des virgules : 2,5 = à mi-chemin entre Intermédiaire et Avancé. `kg` : 1RM, ou lest ajouté. */
export function levelScore(gender: Gender, movement: StandardMovement, kg: number, bodyweightKg: number): number {
  // Novice n'a pas de minimum : en dessous de Débutant, la suite continue avec le même écart que Débutant → Intermédiaire.
  const t = levelThresholds(gender, movement, bodyweightKg)! as number[];
  let i = 1;
  while (i < LEVEL_ORDER.length - 2 && kg >= t[i + 1]) i++;
  return i + (kg - t[i]) / (t[i + 1] - t[i]);
}

/**
 * Valeurs envoyées au serveur, volontairement peu précises : un ami qui bricolerait ses propres valeurs pour deviner
 * les miennes ne remonterait qu'à un poids approximatif. Le niveau s'arrondit en dessous, pour ne jamais en passer un.
 */
export const roughLevel = (score: number) => Math.floor(score * 4 + 1e-9) / 4;
/** Note sur 100, de 5 en 5 : Novice 10, Débutant 30, Intermédiaire 50, Avancé 70, Élite 90. */
export const levelNote = (score: number) => Math.min(100, Math.max(0, roughLevel(score) * 20 + 10));
export const roughLoad = (score: number) => Number((1.05 ** Math.round(Math.log(score) / Math.log(1.05))).toPrecision(4));

const LOWER: Muscle[] = ['Fessiers', 'Quadriceps', 'Ischios', 'Adducteurs', 'Mollets', 'Lombaires'];
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

// Poids du corps : à gabarit égal l'écart se mesure sur la charge totale (corps + lest), du niveau Intermédiaire à Élite.
// Une femme pèse en moyenne moins lourd (environ 60 contre 75 kg), ce que `size` compte déjà en partie.
const LIGHTER = (60 / 75) ** (1 / 3);
const bodyGap = (m: StandardMovement) => mean([2, 3, 4].map((i) => (1 + OLD_THRESHOLDS.F[m][i]) / (1 + OLD_THRESHOLDS.H[m][i])));

/**
 * La force ne grandit pas aussi vite que le poids : à 100 kg on ne soulève pas deux fois plus qu'à 50. Diviser par le poids
 * avantageait donc les plus légers. Au poids du corps (corps + lest), on divise par poids^(2/3), la règle habituelle.
 */
export const size = (bodyweightKg: number) => bodyweightKg ** (2 / 3);

/**
 * À la barre, aux haltères, à la Smith : on divise par ce que soulève le compétiteur du milieu, au même genre et au même poids.
 * Ramené à l'échelle d'un homme de 80 kg, la même qu'avant : un ami dont l'app n'est pas à jour reste à peu près comparable.
 */
const liftSize = (gender: Gender, lift: CompetitionLift, bodyweightKg: number) =>
  medianCompetitor(gender, lift, bodyweightKg) / medianCompetitor('H', lift, 80) * size(80);
export const womenGap = (lift: CompetitionLift, bodyweightKg: number) => medianCompetitor('F', lift, bodyweightKg) / medianCompetitor('H', lift, bodyweightKg);

/**
 * Note à gabarit et genre égaux. C'est un rapport : 20 % de plus veut dire 20 % de charge en plus, à la barre, à la Smith,
 * aux haltères ou au poids du corps. `total` : charge vraiment soulevée (corps compris pour tractions, dips, pompes).
 * `null` : muscles inconnus, rien à dire.
 */
export function fairScore(gender: Gender, bodyweightKg: number, exercise: string, total: number, choices?: Parameters<typeof musclesOf>[1]): number | null {
  if (!(bodyweightKg > 0) || !(total > 0)) return null;
  const body: StandardMovement | null = !isBodyweightOptionalExercise(exercise) ? null
    : (['Tractions lestées', 'Muscle up'] as const).find((m) => m === splitEquipmentVariant(exercise).base) ?? 'Dips lestés';
  if (body) return total / size(bodyweightKg) / (gender === 'F' ? bodyGap(body) * LIGHTER : 1);
  const main = musclesOf(exercise, choices)?.[0] ?? [];
  // Exercice sans repère : le squat pour le bas du corps, le couché pour le haut.
  const lift = EXERCISE_SHARES[splitEquipmentVariant(exercise).base.replace(/ unilatéral$/, '')]?.of
    ?? (!main.length ? null : main.filter((m) => LOWER.includes(m)).length * 2 >= main.length ? 'Squat' : 'Développé couché');
  return lift && total / liftSize(gender, lift, bodyweightKg);
}
