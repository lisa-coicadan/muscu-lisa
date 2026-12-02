// Petits calculs de la fiche exercice : couleur d'un RPE, évolution du record, ancienneté.
// Purs (aucune dépendance React) comme le reste de src/lib.

export type RpeTone = 'easy' | 'medium' | 'hard';

/** Facile jusqu'à 7, moyen de 7,5 à 8,5, difficile à partir de 9. */
export function rpeTone(rpe: number): RpeTone {
  if (rpe <= 7) return 'easy';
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
