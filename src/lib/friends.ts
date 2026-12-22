// Règles de l'onglet Amis (classement, jauges, ancienneté). Aucune dépendance à React.
export type Kind = 'm' | 'c';

export interface PeriodEntry {
  name: string;
  /** Séances faites sur la période, dans l'ordre : 'm' muscu, 'c' cardio. */
  done: Kind[];
  muscuGoal: number;
  cardioGoal: number;
  /** Heure de la dernière séance de la période : à égalité, la plus ancienne passe devant. */
  since?: number;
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

/** Objectif atteint d'abord (le plus gros devant), puis la plus grande part accomplie ; à égalité, le premier arrivé. */
export function rank(entries: PeriodEntry[]): Ranked[] {
  return entries.map(progress).sort((a, b) =>
    Number(b.reached) - Number(a.reached)
    || (a.reached ? b.goal - a.goal : ratio(b) - ratio(a) || b.goal - a.goal)
    || (a.since ?? Infinity) - (b.since ?? Infinity) || 0);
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

/** Combien de séances pour passer devant la personne juste devant (tant que l'objectif n'est pas atteint). */
export function myChallenge(entries: PeriodEntry[], name: string) {
  const now = rank(entries);
  const place = now.findIndex((r) => r.name === name) + 1;
  const me = now[place - 1];
  // Pas encore de statistiques publiées (compte tout neuf).
  if (!me) return { place: 0, title: 'Pas encore de séance', detail: 'Valide une séance pour entrer dans le classement.' };
  if (me.reached) return { place, title: 'Objectif atteint', detail: place === 1 ? 'Tu mènes le classement.' : 'Bravo, il ne te reste rien à faire.' };
  const todo: Kind[] = [...Array<Kind>(me.missingMuscu).fill('m'), ...Array<Kind>(me.missingCardio).fill('c')];
  const label = (kinds: Kind[]) => {
    const m = kinds.filter((k) => k === 'm').length;
    return [m ? `${plural(m, 'séance')} de muscu` : '', kinds.length - m ? `${plural(kinds.length - m, 'sortie')} cardio` : '']
      .filter(Boolean).join(' et ');
  };
  const ahead = place > 1 ? now[place - 2].name : null;
  for (let n = 1; ahead && n <= todo.length; n++) {
    const filled = entries.map((e) => (e.name !== name ? e : { ...e, done: [...e.done, ...todo.slice(0, n)], since: Date.now() }));
    const order = rank(filled).map((r) => r.name);
    if (order.indexOf(name) < order.indexOf(ahead)) return { place, title: `Encore ${label(todo.slice(0, n))}`, detail: `pour passer devant ${ahead}.` };
  }
  return { place, title: `Encore ${label(todo)}`, detail: 'pour atteindre ton objectif.' };
}

/** Une seule unité, arrondie au supérieur : « il y a 2 h » pour 1 h 05. */
export function timeAgo(then: number, now = Date.now()): string {
  const min = (now - then) / 60000;
  if (min < 1) return 'à l’instant';
  if (min <= 59) return `il y a ${Math.ceil(min)} min`;
  const hours = min / 60;
  if (hours <= 23) return `il y a ${Math.ceil(hours)} h`;
  const days = hours / 24;
  if (days <= 6) return `il y a ${Math.ceil(days)} j`;
  if (days <= 28) return `il y a ${Math.ceil(days / 7)} sem.`;
  if (days <= 330) return `il y a ${Math.ceil(days / 30)} mois`;
  const years = Math.ceil(days / 365);
  return `il y a ${years} an${years > 1 ? 's' : ''}`;
}

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const hourOf = (d: Date) => `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : ''}`;

/** Date d'une séance dans le fil : « aujourd’hui à 17h », « hier à 17h », « lundi à 17h » (moins d'une semaine), puis « 12 déc. à 17h ».
 *  Sans heure connue, le jour seulement. */
export function postAge(date: string, at?: number, now = Date.now()): string {
  const day = at ? new Date(at) : new Date(`${date}T00:00:00`);
  const today = new Date(now);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(today) - start(day)) / 86400000);
  const when = days <= 0 ? 'aujourd’hui' : days === 1 ? 'hier' : days < 7 ? DAYS[day.getDay()] : `${day.getDate()} ${MONTHS[day.getMonth()]}`;
  return at ? `${when} à ${hourOf(day)}` : when;
}

export const lastActivityLabel = (days: number) =>
  days === 0 ? 'aujourd’hui' : days === 1 ? 'hier' : `il y a ${days} jours`;

/** Au-delà d'une semaine sans séance, le bouton « Motiver » apparaît. */
export const needsMotivation = (days: number) => days > 7;

export const MAX_PINS = 3;
export const togglePin = (pins: number[], i: number) =>
  pins.includes(i) ? pins.filter((p) => p !== i) : pins.length < MAX_PINS ? [...pins, i] : pins;
