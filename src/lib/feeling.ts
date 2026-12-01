import { Feeling, FeelingReason } from './types';

// La « forme » d'une séance : cinq niveaux, quelques raisons, et ce que l'app en tire
// (deload, Training Max après un échec, douleur qui revient).

export const FEELINGS: { value: Feeling; label: string }[] = [
  { value: 1, label: 'À plat' },
  { value: 2, label: 'En dessous' },
  { value: 3, label: 'Normal' },
  { value: 4, label: 'En forme' },
  { value: 5, label: 'Au top' },
];

export interface ReasonChoice { key: FeelingReason; label: string; examples: string }

const LOW_REASONS: ReasonChoice[] = [
  { key: 'recuperation', label: 'Récupération', examples: 'mal dormi, malade, gueule de bois, courbatures' },
  { key: 'douleur', label: 'Douleur', examples: 'blessure, gêne' },
  { key: 'moral', label: 'Moral', examples: 'stress, pas motivé·e' },
  { key: 'contretemps', label: 'Contretemps', examples: 'pas le temps, salle bondée' },
];

const HIGH_REASONS: ReasonChoice[] = [
  { key: 'recuperation', label: 'Récupération', examples: 'bien dormi, bien mangé' },
  { key: 'moral', label: 'Moral', examples: 'motivation' },
  { key: 'conditions', label: 'Conditions', examples: 'temps libre, salle calme' },
];

/** Les raisons proposées pour ce niveau : celles d'une bonne séance au-dessus de « Normal ». */
export const reasonChoices = (feeling: Feeling): ReasonChoice[] => (feeling >= 4 ? HIGH_REASONS : LOW_REASONS);

/** Les raisons qui gardent un sens quand on change de niveau. */
export function keepReasons(reasons: FeelingReason[], feeling: Feeling): FeelingReason[] {
  const allowed = reasonChoices(feeling).map(r => r.key);
  return reasons.filter(r => allowed.includes(r));
}

export interface FeelingRecord { feeling?: Feeling; feelingReasons?: FeelingReason[] }

export function describeReasons({ feeling, feelingReasons }: FeelingRecord): string {
  if (feeling === undefined) return '';
  return reasonChoices(feeling).filter(r => feelingReasons?.includes(r.key)).map(r => r.label).join(', ');
}

/** « En dessous · Récupération » ; pour une ancienne séance, « Difficulté 7/10 » ; sinon null. */
export function describeFeeling(record: FeelingRecord & { difficulty?: number }): string | null {
  const level = FEELINGS.find(f => f.value === record.feeling);
  if (!level) return record.difficulty ? `Difficulté ${record.difficulty}/10` : null;
  const reasons = describeReasons(record);
  return reasons ? `${level.label} · ${reasons}` : level.label;
}

// Une séance « faible » compte pour le deload. Un simple contretemps (pas le temps, salle
// bondée) ne dit rien de sa fatigue.
export function isWeakSession({ feeling, feelingReasons }: FeelingRecord): boolean {
  if (feeling === undefined || feeling > 2) return false;
  return !(feelingReasons?.length && feelingReasons.every(r => r === 'contretemps'));
}

/** Un échec a une explication quand une raison est notée sur une séance « Normal » ou moins. */
export const isExplainedSession = ({ feeling, feelingReasons }: FeelingRecord): boolean =>
  feeling !== undefined && feeling <= 3 && !!feelingReasons?.length;

export const PAIN_THRESHOLD = 3;
export const PAIN_WINDOW_DAYS = 14;

/** Séances des 14 derniers jours (jusqu'à `today` compris) où « Douleur » est cochée. */
export function countRecentPain(sessions: (FeelingRecord & { date: string })[], today: string): number {
  return sessions.filter(s => {
    // Dates diffées en UTC pur (voir deload.ts) pour ne pas dépendre du fuseau.
    const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${s.date}T00:00:00Z`)) / 86_400_000);
    return days >= 0 && days < PAIN_WINDOW_DAYS && !!s.feelingReasons?.includes('douleur');
  }).length;
}
