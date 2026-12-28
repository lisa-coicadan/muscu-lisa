// Petits calculs de la fiche exercice : couleur d'un RPE, évolution du record, ancienneté.
// Purs (aucune dépendance React) comme le reste de src/lib.

export type RpeTone = 'easy' | 'medium' | 'hard';

/** Facile à 6 (ou moins), moyen à 7 et 8, difficile à partir de 9. */
export function rpeTone(rpe: number): RpeTone {
  if (rpe < 7) return 'easy';
  if (rpe < 9) return 'medium';
  return 'hard';
}

/** Couleurs des points RPE : vert, jaune, rouge clair (moins foncé que « Raté »). */
export const RPE_TONE_COLOR: Record<RpeTone, string> = {
  easy: 'hsl(145 85% 50%)',
  medium: 'hsl(38 92% 52%)',
  hard: 'hsl(4 85% 68%)',
};

export const RPE_TONE_LABEL: Record<RpeTone, string> = { easy: 'facile', medium: 'moyen', hard: 'difficile' };

/** Un nombre à la française : 116.7 → « 116,7 ». */
export const formatKgNumber = (value: number): string => String(Math.round(value * 10) / 10).replace('.', ',');

const dayNumber = (isoDate: string): number => {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

/** Jour local de `today`, ramené à une date ISO (jamais d'heure : pas de décalage de fuseau). */
export const toIsoDay = (today: Date): string =>
  `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

export function agoLabel(isoDate: string, today: Date): string {
  const days = Math.round(dayNumber(toIsoDay(today)) - dayNumber(isoDate));
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return 'hier';
  return `il y a ${days} jours`;
}

/**
 * Le record d'une liste et la dernière fois qu'il a été fait. L'égaler le rajeunit : même 1RM estimé, ou même
 * charge et mêmes répétitions (au poids du corps, le 1RM estimé bouge un peu avec la pesée du jour).
 */
export function latestRecord<T extends { date: string; weight?: number; reps?: number }>(list: T[], value: (item: T) => number): { best: T; latest: T; equals: T[] } | null {
  if (!list.length) return null;
  const best = list.reduce((a, x) => (value(x) > value(a) ? x : a));
  const equals = list.filter(x => value(x) === value(best) || (x.weight !== undefined && x.weight === best.weight && x.reps === best.reps));
  return { best, latest: equals.reduce((a, x) => (x.date > a.date ? x : a), best), equals };
}

export interface RecordPoint { date: string; e1rm: number }

export interface RecordDelta {
  delta: number;
  /** « window » : mesuré sur la période ; « first » : pas de séance avant la période, depuis la première. */
  since: 'window' | 'first';
}

/**
 * De combien le record a monté sur les `days` derniers jours : meilleur 1RM estimé
 * d'aujourd'hui moins le meilleur d'avant la période. Rien tant qu'il n'a pas progressé.
 */
export function recordDelta(points: RecordPoint[], today: Date, days = 91): RecordDelta | null {
  if (points.length === 0) return null;
  const todayDay = dayNumber(toIsoDay(today));
  const best = Math.max(...points.map(p => p.e1rm));
  const before = points.filter(p => todayDay - dayNumber(p.date) > days);
  let baseline: number;
  let since: RecordDelta['since'];
  if (before.length > 0) {
    baseline = Math.max(...before.map(p => p.e1rm));
    since = 'window';
  } else {
    const first = points.reduce((a, p) => (p.date < a.date ? p : a), points[0]);
    baseline = first.e1rm;
    since = 'first';
  }
  const delta = Math.round((best - baseline) * 10) / 10;
  return delta > 0 ? { delta, since } : null;
}

/** Un tonnage lisible : 4250 → « 4 250 kg » (espace insécable, jamais coupé en fin de ligne). */
export const formatTonnage = (kg: number): string =>
  `${String(Math.round(kg)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}\u00a0kg`;

export interface TonnageTrend {
  current: number;
  previous: number;
  /** Évolution en %, arrondie à l'entier. */
  deltaPct: number;
}

/**
 * Tonnage des 7 derniers jours contre les 7 jours d'avant (aujourd'hui compris dans les
 * premiers). Des fenêtres glissantes plutôt que des semaines civiles : en milieu de semaine,
 * une semaine civile à moitié faite paraîtrait toujours en baisse. Rien si l'une des deux
 * fenêtres est vide : pas de pourcentage à inventer.
 */
export function tonnageTrend(points: { date: string; tonnage: number }[], today: Date): TonnageTrend | null {
  const now = dayNumber(toIsoDay(today));
  let current = 0;
  let previous = 0;
  points.forEach(p => {
    const age = now - dayNumber(p.date);
    if (age >= 0 && age < 7) current += p.tonnage;
    else if (age >= 7 && age < 14) previous += p.tonnage;
  });
  if (current <= 0 || previous <= 0) return null;
  return { current, previous, deltaPct: Math.round(((current - previous) / previous) * 100) };
}
