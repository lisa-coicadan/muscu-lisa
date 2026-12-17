// Règles de l'onglet Amis (classement, jauges, ancienneté). Aucune dépendance à React.
export type Kind = 'm' | 'c';

export interface PeriodEntry {
  name: string;
  /** Séances faites sur la période, dans l'ordre : 'm' muscu, 'c' cardio. */
  done: Kind[];
  muscuGoal: number;
  cardioGoal: number;
}

export interface Ranked extends PeriodEntry {
  muscu: number;
  cardio: number;
  total: number;
  goal: number;
  reached: boolean;
  missingMuscu: number;
  missingCardio: number;
}

export function progress(e: PeriodEntry): Ranked {
  const muscu = e.done.filter((k) => k === 'm').length;
  const cardio = e.done.length - muscu;
  const missingMuscu = Math.max(0, e.muscuGoal - muscu);
  const missingCardio = Math.max(0, e.cardioGoal - cardio);
  return {
    ...e, muscu, cardio, total: e.done.length, goal: e.muscuGoal + e.cardioGoal,
    missingMuscu, missingCardio, reached: missingMuscu === 0 && missingCardio === 0,
  };
}

// Part de l'objectif accomplie : le surplus d'un type ne compense pas l'autre.
const ratio = (r: Ranked) => (r.goal ? (r.goal - r.missingMuscu - r.missingCardio) / r.goal : 0);

/** Objectif atteint d'abord (le plus gros devant), puis la plus grande part accomplie. */
export function rank(entries: PeriodEntry[]): Ranked[] {
  return entries.map(progress).sort((a, b) =>
    Number(b.reached) - Number(a.reached)
    || (a.reached ? b.goal - a.goal : ratio(b) - ratio(a) || b.goal - a.goal));
}

export function groupTotals(ranked: Ranked[]) {
  const goal = ranked.reduce((n, r) => n + r.goal, 0);
  const missing = ranked.reduce((n, r) => n + r.missingMuscu + r.missingCardio, 0);
  const lagging = ranked.filter((r) => !r.reached)
    .map((r) => ({ name: r.name, missing: r.missingMuscu + r.missingCardio }))
    .sort((a, b) => b.missing - a.missing);
  return { goal, done: goal - missing, missing, lagging };
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Ce qu'il manque à `name`, et qui passe derrière une fois l'objectif atteint. */
export function myChallenge(entries: PeriodEntry[], name: string) {
  const now = rank(entries);
  const place = now.findIndex((r) => r.name === name) + 1;
  const me = now[place - 1];
  if (me.reached) return { place, title: 'Objectif atteint', detail: place === 1 ? 'Tu mènes le classement.' : 'Bravo, il ne te reste rien à faire.' };
  const parts = [
    me.missingMuscu ? `${plural(me.missingMuscu, 'séance')} de muscu` : '',
    me.missingCardio ? `${plural(me.missingCardio, 'sortie')} cardio` : '',
  ].filter(Boolean);
  const filled: PeriodEntry[] = entries.map((e) => (e.name !== name ? e : {
    ...e, done: [...e.done, ...Array<Kind>(me.missingMuscu).fill('m'), ...Array<Kind>(me.missingCardio).fill('c')],
  }));
  const after = rank(filled).findIndex((r) => r.name === name);
  const passed = after < place - 1 ? now[after].name : null;
  return {
    place,
    title: `Encore ${parts.join(' et ')}`,
    detail: passed ? `pour atteindre ton objectif et passer devant ${passed}.` : 'pour atteindre ton objectif.',
  };
}

export function timeAgo(then: number, now = Date.now()): string {
  const min = Math.floor((now - then) / 60000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  if (min < 1440) return `il y a ${Math.floor(min / 60)} h`;
  return `il y a ${Math.floor(min / 1440)} j`;
}

export const lastActivityLabel = (days: number) =>
  days === 0 ? 'aujourd’hui' : days === 1 ? 'hier' : `il y a ${days} jours`;

/** Au-delà d'une semaine sans séance, le bouton « Motiver » apparaît. */
export const needsMotivation = (days: number) => days > 7;

export const MAX_PINS = 3;
export const togglePin = (pins: number[], i: number) =>
  pins.includes(i) ? pins.filter((p) => p !== i) : pins.length < MAX_PINS ? [...pins, i] : pins;
