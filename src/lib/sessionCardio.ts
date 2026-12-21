// Cardio fait à la fin d'une séance de muscu (10 min d'escaliers après les jambes…). Rangé DANS la
// séance : une seule séance ce jour-là, sa durée le comprend déjà, et rien de ce qui se calcule
// sur les séries (tonnage, 1RM, muscles, séries faites) ne le voit. Module pur, sans React.
import type { AppData, CardioSession, SessionCardio, SessionLog, SessionMachine } from './types';
import { formatCardioDuration, formatKm } from './cardio';
import { formatLoad } from './formatLoad';

/** Mesure facultative : une distance (en km ou en mètres) ou un niveau, selon la machine. */
export const MACHINES: { type: SessionMachine; phrase: string; field?: 'km' | 'm' | 'level' }[] = [
  { type: 'Tapis', phrase: 'de tapis', field: 'km' },
  { type: 'Escaliers', phrase: 'd’escaliers', field: 'level' },
  { type: 'Rameur', phrase: 'de rameur', field: 'm' },
  { type: 'Vélo', phrase: 'de vélo', field: 'km' },
  { type: 'Elliptique', phrase: 'd’elliptique', field: 'level' },
  { type: 'Autre', phrase: 'de cardio' },
];
const machineOf = (type: SessionMachine) => MACHINES.find(m => m.type === type) ?? MACHINES[MACHINES.length - 1];
export const machineField = (type: SessionMachine) => machineOf(type).field;

/** À partir de cette durée, le cardio d'une séance compte comme une activité dans l'objectif cardio. */
export const GOAL_MINUTES = 20;

export const machineLabel = (c: Pick<SessionCardio, 'machine' | 'customLabel'>): string =>
  (c.machine === 'Autre' && c.customLabel) || (c.machine === 'Autre' ? 'Cardio' : c.machine);

const sameMachine = (a: SessionCardio, b: SessionCardio) => machineLabel(a).toLowerCase() === machineLabel(b).toLowerCase();

export const cardioMinutes = (list: Pick<SessionCardio, 'durationMinutes'>[] | undefined): number =>
  (list ?? []).reduce((n, c) => n + c.durationMinutes, 0);

export const countsForCardioGoal = (session: Pick<SessionLog, 'cardio'>): boolean =>
  cardioMinutes(session.cardio) >= GOAL_MINUTES;

/** Dates de tout ce qui compte dans l'objectif cardio : les sorties, et une fois chaque séance qui finit par assez de cardio. */
export const cardioGoalDates = (data: Pick<AppData, 'sessions' | 'cardioSessions'>): string[] =>
  [...(data.cardioSessions ?? []), ...data.sessions.filter(countsForCardioGoal)].map(s => s.date);

/** « 10 min d’escaliers », ou le total quand il y a plusieurs machines. */
export function cardioPhrase(list: Omit<SessionCardio, 'id'>[] | undefined): string | null {
  if (!list?.length) return null;
  const only = list.length === 1 ? list[0] : null;
  const what = only?.machine === 'Autre' && only.customLabel ? `(${only.customLabel})` : only ? machineOf(only.machine).phrase : 'de cardio';
  return `${formatCardioDuration(cardioMinutes(list))} ${what}`;
}

/** « dont 10 min d’escaliers » : « dont » seulement si la durée de la séance le contient vraiment. */
export function includedCardio(list: SessionCardio[] | undefined, sessionMinutes: number | undefined): string | null {
  const phrase = cardioPhrase(list);
  return phrase && (sessionMinutes ?? 0) >= cardioMinutes(list) ? `dont ${phrase}` : phrase;
}

/** « Niveau 7 », « 1,8 km », « 2 000 m » ; null si rien n'est noté. */
export function cardioDetail(c: SessionCardio): string | null {
  if (c.level) return `Niveau ${c.level}`;
  if (!c.distanceKm) return null;
  return machineField(c.machine) === 'm' ? `${formatLoad(Math.round(c.distanceKm * 1000))} m` : formatKm(c.distanceKm);
}

/** Le même appareil, la dernière fois. `sessions` : celles d'avant, la plus récente d'abord. */
export function lastSameMachine(sessions: SessionLog[], c: SessionCardio): SessionCardio | null {
  for (const s of sessions) {
    const found = s.cardio?.find(x => sameMachine(x, c));
    if (found) return found;
  }
  return null;
}

/** « +2 min vs dernière ». Plus long n'est pas forcément mieux : aucun jugement. */
export function vsLast(c: SessionCardio, last: SessionCardio | null): string | null {
  if (!last) return null;
  const diff = Math.round((c.durationMinutes - last.durationMinutes) * 60) / 60;
  if (!diff) return 'comme la dernière fois';
  return `${diff > 0 ? '+' : '−'}${formatCardioDuration(Math.abs(diff))} vs dernière`;
}

// ---- Pendant la séance ----------------------------------------------------------------

/** Secondes restantes du chrono, d'après l'heure réelle (survit à la mise en veille). */
export const secondsLeft = (c: SessionCardio, now: number): number => {
  const total = Math.round(c.durationMinutes * 60);
  return c.startedAt ? Math.min(total, Math.max(0, total - Math.floor((now - c.startedAt) / 1000))) : total;
};

/** Marque le cardio comme fait. Chrono arrêté avant la fin : on garde le temps réellement passé, à la minute près.
 *  Mené au bout : la durée choisie, sans arrondi. */
export function finishCardio(c: SessionCardio, now: number): SessionCardio {
  const { startedAt, ...rest } = c;
  if (!startedAt) return { ...rest, done: true };
  const left = secondsLeft(c, now);
  if (left <= 0) return { ...rest, done: true };
  const spent = Math.round(c.durationMinutes * 60) - left;
  return { ...rest, durationMinutes: Math.max(1, Math.round(spent / 60)), done: true };
}

/** Ce qui part dans la séance enregistrée : seulement ce qui est fait, sans l'état du chrono. */
export function savedCardio(list: SessionCardio[], now: number): SessionCardio[] | undefined {
  const done = list.filter(c => c.done || c.startedAt).map(c => {
    const { done: _done, startedAt: _startedAt, ...rest } = c.done ? c : finishCardio(c, now);
    return rest;
  });
  return done.length ? done : undefined;
}

/** « Proposer à chaque séance » : garde (ou retire) cet appareil dans le modèle de la séance.
 *  Jamais la distance : c'est un résultat du jour, elle serait enregistrée sans avoir été parcourue. */
export function keepInTemplate(template: SessionCardio[] | undefined, c: SessionCardio, keep: boolean): SessionCardio[] | undefined {
  const { done: _done, startedAt: _startedAt, id: _id, distanceKm: _distanceKm, ...clean } = c;
  const others = (template ?? []).filter(x => !sameMachine(x, c));
  const next = keep ? [...others, { ...clean, id: machineLabel(c) }] : others;
  return next.length ? next : undefined;
}
/** Le cardio proposé au départ de la séance (un modèle enregistré avant la règle peut porter une distance). */
export const fromTemplate = (template: SessionCardio[] | undefined, stamp: number): SessionCardio[] =>
  (template ?? []).map(({ distanceKm: _distanceKm, ...c }, i) => ({ ...c, id: `cardio-${stamp}-${i}` }));
export const isInTemplate = (template: SessionCardio[] | undefined, c: SessionCardio): boolean =>
  !!template?.some(x => sameMachine(x, c));

// ---- Statistiques ---------------------------------------------------------------------

export type CardioEntry = CardioSession & { finisher?: boolean };

/** Le cardio des séances de muscu, sous la forme d'activités « Autre » : sans allure, donc jamais
 *  mélangé à celle de la course (un tapis après les jambes ne fait pas un record). */
export const finisherEntries = (sessions: SessionLog[]): CardioEntry[] =>
  sessions.flatMap(s => (s.cardio ?? []).map((c, i) => ({
    id: `${s.id}#${i}`, date: s.date, activityType: 'Autre' as const, customActivityLabel: machineLabel(c),
    durationMinutes: c.durationMinutes, distanceKm: c.distanceKm, finisher: true,
  })));
