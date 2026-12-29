// L'année en points : un jour = un point (page « Mon année » du Calendrier et image « Année »).
// Même compte que l'objectif du mois : chaque séance, et le cardio qui compte dans l'objectif.
import type { AppData } from './types';
import { cardioGoalDates } from './sessionCardio';

export type YearFilter = 'all' | 'strength' | 'cardio';
export interface YearDay { strength: number; cardio: number; deload?: boolean; planned?: 'strength' | 'cardio' }
export type YearDays = Record<string, YearDay>;

type YearData = Pick<AppData, 'sessions' | 'cardioSessions' | 'plannedSessions'>;

export function yearDays(data: YearData, year: number, today: string, simple: boolean): YearDays {
  const days: YearDays = {};
  const inYear = (date: string) => date.startsWith(`${year}-`);
  const at = (date: string) => (days[date] ??= { strength: 0, cardio: 0 });
  data.sessions.filter(s => inYear(s.date)).forEach(s => {
    at(s.date).strength++;
    // Le mode Simple ne parle jamais de deload.
    if (s.isDeload && !simple) at(s.date).deload = true;
  });
  cardioGoalDates(data).filter(inYear).forEach(date => { at(date).cardio++; });
  (data.plannedSessions ?? []).filter(p => inYear(p.date) && p.date >= today && !days[p.date])
    .forEach(p => { at(p.date).planned = p.cardio ? 'cardio' : 'strength'; });
  return days;
}

/** Ne garde que la muscu ou que le cardio ; un jour qui n'a plus rien disparaît. */
export function filterYear(days: YearDays, filter: YearFilter): YearDays {
  if (filter === 'all') return days;
  const kept: YearDays = {};
  Object.entries(days).forEach(([date, d]) => {
    const day: YearDay = filter === 'strength'
      ? { strength: d.strength, cardio: 0, ...(d.deload && { deload: true }) }
      : { strength: 0, cardio: d.cardio };
    if (d.planned === filter) day.planned = d.planned;
    if (day.strength || day.cardio || day.planned) kept[date] = day;
  });
  return kept;
}

export function yearTotals(days: YearDays) {
  const all = Object.values(days);
  const strength = all.reduce((n, d) => n + d.strength, 0);
  const cardio = all.reduce((n, d) => n + d.cardio, 0);
  return { strength, cardio, total: strength + cardio, trainedDays: all.filter(d => d.strength || d.cardio).length };
}

/** Jours déjà passés cette année, aujourd'hui compris ; rien pour une année finie. */
export function elapsedDays(year: number, today: string): number | null {
  if (!today.startsWith(`${year}-`)) return null;
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.UTC(year, 0, 1)) / 86_400_000) + 1;
}

/** De la première séance à aujourd'hui. */
export function yearRange(data: YearData, today: string): { first: number; last: number } {
  const last = Number(today.slice(0, 4));
  const years = [...data.sessions, ...(data.cardioSessions ?? [])].map(s => Number(s.date.slice(0, 4))).filter(y => y > 1900);
  return { first: years.reduce((a, b) => Math.min(a, b), last), last };
}

export function datesOfYear(year: number): string[] {
  const dates: string[] = [];
  for (let t = Date.UTC(year, 0, 1); new Date(t).getUTCFullYear() === year; t += 86_400_000) dates.push(new Date(t).toISOString().slice(0, 10));
  return dates;
}

/** Position d'un jour dans la grille de l'année : colonne = semaine, ligne = jour (0 = lundi). */
export function yearCell(date: string): { col: number; row: number } {
  const day = Date.parse(`${date}T00:00:00Z`);
  const first = Date.UTC(Number(date.slice(0, 4)), 0, 1);
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const n = Math.round((day - first) / 86_400_000) + offset;
  return { col: Math.floor(n / 7), row: n % 7 };
}

export const yearColumns = (year: number): number => yearCell(`${year}-12-31`).col + 1;

/** Colonnes de chaque mois : un mois commence à sa première semaine entière, sauf janvier. */
export function monthColumns(year: number): { start: number; end: number }[] {
  const starts = Array.from({ length: 12 }, (_, m) => {
    const { col, row } = yearCell(`${year}-${String(m + 1).padStart(2, '0')}-01`);
    return m > 0 && row > 0 ? col + 1 : col;
  });
  return starts.map((start, m) => ({ start, end: starts[m + 1] ?? yearColumns(year) }));
}
