import type { LevelKey, MyLevel } from './strengthStandards';

/** Une couleur par niveau (triplets HSL), la même sur les cartes et sur l'image partagée. Réservées aux niveaux. */
export const LEVEL_HSL: Record<LevelKey, string> = {
  elite: '45 95% 58%',
  avance: '268 85% 70%',
  intermediaire: '205 85% 62%',
  debutant: '165 50% 52%',
  novice: '240 6% 62%',
};

export type LevelSort = 'niveau' | 'date';

/** Par niveau : l'ordre de `myLevels` (Élite en haut). Par date : le dernier record en haut, puis le même ordre. */
export const sortLevels = (levels: MyLevel[], by: LevelSort): MyLevel[] =>
  by === 'date' ? [...levels].sort((a, b) => b.best.date.localeCompare(a.best.date)) : levels;
