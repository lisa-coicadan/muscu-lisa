import { isBodyweightOptionalExercise } from './exerciseNormalize';
import type { LevelKey, MyLevel, OtherRecord } from './strengthStandards';
import { EQUIPMENT_LABELS } from './types';

/** Une couleur par niveau (triplets HSL), la même sur les cartes et sur l'image partagée. Réservées aux niveaux. */
export const LEVEL_HSL: Record<LevelKey, string> = {
  elite: '45 95% 58%', // or
  avance: '215 22% 82%', // argent
  intermediaire: '24 62% 56%', // bronze
  debutant: '208 85% 60%', // bleu acier
  novice: '240 5% 55%', // gris
};

export type LevelSort = 'niveau' | 'date';

/** Par niveau : l'ordre de `myLevels` (Élite en haut). Par date : le dernier record en haut, puis le même ordre. */
export const sortLevels = (levels: MyLevel[], by: LevelSort): MyLevel[] =>
  by === 'date' ? [...levels].sort((a, b) => b.best.date.localeCompare(a.best.date)) : levels;

/** Un record, avec ou sans niveau : la même carte pour les deux. */
export interface MyRecord extends OtherRecord { level: MyLevel | null }
/** Pas de matériel pour les tractions, dips et muscle-up : le poids du corps n'en a pas à préciser. */
export const fromLevel = (l: MyLevel): MyRecord => ({ name: l.name, tag: isBodyweightOptionalExercise(l.name) ? null : EQUIPMENT_LABELS[l.equipment], best: l.best, level: l });
export const recordKey = (r: MyRecord) => `${r.level ? 'niveau' : 'autre'}/${r.name}/${r.tag}`;
/** Retrouve un record ouvert, pour qu'il suive les corrections faites dans sa fiche. */
export const findRecord = (key: string, levels: MyLevel[] | null, others: OtherRecord[]): MyRecord | undefined =>
  [...(levels ?? []).map(fromLevel), ...others.map((o) => ({ ...o, level: null }))].find((r) => recordKey(r) === key);
