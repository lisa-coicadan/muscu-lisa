import type { AppData, CardioSession } from './types';
import { addDays } from './statsPage';

/** Une course lue sur la montre, telle que la fonction en ligne « garmin » la rend. */
export type GarminRun = Pick<CardioSession, 'id' | 'date' | 'durationMinutes' | 'distanceKm' | 'avgHr' | 'maxHr'>;

/** Au premier passage, on ne remonte que d'une semaine : les courses plus anciennes sont déjà notées ou voulues absentes. */
const FIRST_DAYS = 7;
const CLOSE = 0.15;
const gap = (a: number, b: number) => Math.abs(a - b) / Math.max(a, b);

type Effort = { durationMinutes: number; distanceKm?: number; treadmill?: boolean };
/** Écart entre la course de la montre et une course notée ; null si ce n'est pas la même.
 *  La montre estime mal la distance sur un tapis : là, seule la durée compte. */
function distanceTo(run: GarminRun, noted: Effort): number | null {
  const time = gap(run.durationMinutes, noted.durationMinutes);
  const length = run.distanceKm && noted.distanceKm && !noted.treadmill ? gap(run.distanceKm, noted.distanceKm) : 0;
  return time <= CLOSE && length <= CLOSE ? time + length : null;
}

/** Ajoute les nouvelles courses de la montre. Rend `data` tel quel (même objet) s'il n'y a rien à changer. */
export function addGarminRuns(data: AppData, runs: GarminRun[], today: string): AppData {
  // Séance en cours : son tapis n'est pas encore enregistré, on ne pourrait pas voir le doublon.
  if (data.draftSession) return data;
  const since = data.garmin?.since ?? addDays(today, -FIRST_DAYS);
  const seen = new Set(data.garmin?.seen);
  const cardio = data.cardioSessions ?? [];
  const here = new Set(cardio.map((c) => c.id));
  // Notées à la main : une course du Calendrier, ou du tapis en fin de séance de muscu.
  const noted: (Effort & { date: string })[] = [
    ...cardio.filter((c) => c.source !== 'garmin' && c.activityType === 'Course à pied'),
    ...data.sessions.flatMap((s) => (s.cardio ?? []).filter((c) => c.machine === 'Tapis').map((c) => ({ ...c, date: s.date, treadmill: true }))),
  ];
  const fresh = runs.filter((r) => r.date >= since && !seen.has(r.id) && !here.has(r.id));
  if (!fresh.length) return data;
  // Les paires les plus proches d'abord ; une course notée ne remplace qu'une seule course de la montre.
  const pairs = fresh.flatMap((run) => noted.flatMap((n) => {
    const d = n.date === run.date ? distanceTo(run, n) : null;
    return d === null ? [] : [{ run, n, d }];
  })).sort((a, b) => a.d - b.d);
  const known = new Set<GarminRun>(), used = new Set<Effort>();
  for (const { run, n } of pairs) if (!known.has(run) && !used.has(n)) { known.add(run); used.add(n); }
  const added = fresh.filter((r) => !known.has(r)).map((r): CardioSession => ({ ...r, activityType: 'Course à pied', source: 'garmin' }));
  return {
    ...data,
    ...(added.length ? { cardioSessions: [...cardio, ...added] } : {}),
    garmin: { since, seen: [...seen, ...fresh.map((r) => r.id)].slice(-200) },
  };
}

/** Ce que mes amis peuvent voir : sans les courses de la montre. */
export const withoutGarmin = (data: AppData): AppData =>
  data.cardioSessions?.some((c) => c.source === 'garmin')
    ? { ...data, cardioSessions: data.cardioSessions.filter((c) => c.source !== 'garmin') }
    : data;
