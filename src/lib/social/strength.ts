// « Qui est le plus fort ? » : comparer deux personnes de genre et de poids différents.
import type { Gender } from '@/lib/types';
import { LEVEL_ORDER, LEVEL_THRESHOLDS, type StandardMovement } from '@/lib/strengthStandards';
import { musclesOf, type Muscle } from '@/lib/muscles';

/** Place dans nos niveaux, avec des virgules : 2,5 = à mi-chemin entre Intermédiaire et Avancé. */
export function levelScore(gender: Gender, movement: StandardMovement, ratio: number): number {
  const t = LEVEL_ORDER.map((l) => LEVEL_THRESHOLDS[gender][movement][l]);
  // Tractions, dips, muscle up : « Débutant » n'a pas de minimum. En dessous de Novice, la suite continue
  // avec le même écart que Novice → Intermédiaire.
  const start = t[0] < 0 ? 1 : 0;
  let i = start;
  while (i < t.length - 2 && ratio >= t[i + 1]) i++;
  return i + (ratio - t[i]) / (t[i + 1] - t[i]);
}

/**
 * Valeurs envoyées au serveur, volontairement peu précises : un ami qui bricolerait ses propres valeurs pour deviner
 * les miennes ne remonterait qu'à un poids approximatif. Le niveau s'arrondit en dessous, pour ne jamais en passer un.
 */
export const roughLevel = (score: number) => Math.floor(score * 4 + 1e-9) / 4;
/** Note sur 100, de 5 en 5 : Débutant 10, Novice 30, Intermédiaire 50, Avancé 70, Élite 90. */
export const levelNote = (score: number) => Math.min(100, Math.max(0, roughLevel(score) * 20 + 10));
export const roughLoad = (score: number) => Number((1.05 ** Math.round(Math.log(score) / Math.log(1.05))).toPrecision(4));

const LOWER: Muscle[] = ['Fessiers', 'Quadriceps', 'Ischios', 'Adducteurs', 'Mollets', 'Lombaires'];
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
// Écart femmes/hommes de nos propres niveaux, du Novice à l'Avancé : environ 0,59 en haut du corps, 0,78 en bas.
const gap = (movements: StandardMovement[]) => mean(movements.flatMap((m) =>
  (['novice', 'intermediaire', 'avance'] as const).map((l) => LEVEL_THRESHOLDS.F[m][l] / LEVEL_THRESHOLDS.H[m][l])));
export const WOMEN_COEF = { upper: gap(['Développé couché']), lower: gap(['Squat', 'Soulevé de terre']) };

/**
 * Exercice sans niveau : la charge rapportée au poids et au coefficient femmes/hommes. C'est un rapport, il marche
 * donc autant pour 100 kg au hip thrust que pour 6 kg aux haltères. `null` : muscles inconnus, rien à dire.
 */
export function loadScore(gender: Gender, bodyweightKg: number, exercise: string, e1rm: number, choices?: Parameters<typeof musclesOf>[1]): number | null {
  const main = musclesOf(exercise, choices)?.[0] ?? [];
  if (!main.length || !(bodyweightKg > 0) || !(e1rm > 0)) return null;
  const lower = main.filter((m) => LOWER.includes(m)).length * 2 >= main.length;
  return e1rm / bodyweightKg / (gender === 'F' ? WOMEN_COEF[lower ? 'lower' : 'upper'] : 1);
}
