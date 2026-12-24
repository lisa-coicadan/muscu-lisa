import { formatLoad } from './formatLoad';
// Pace/duration helpers for cardio sessions — CardioSession.durationMinutes is stored as
// a float (whole minutes + seconds/60), computed from separate min/sec form fields, so
// these format it back into a readable "Xmin YY" string rather than fractional minutes.

import type { CardioActivityType } from './types';

export function calculatePaceMinPerKm(durationMinutes: number, distanceKm: number | undefined): number | null {
  if (!distanceKm || distanceKm <= 0 || durationMinutes <= 0) return null;
  return durationMinutes / distanceKm;
}

// Distance is always stored in km (CardioSession.distanceKm), but natation is
// conventionally tracked in meters (pool lengths) — this only changes display,
// never the stored unit.
export function formatCardioDistance(distanceKm: number, activityType: CardioActivityType): string {
  if (activityType === 'Natation') {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return formatKm(distanceKm);
}

/** « 5,2 km » : virgule à la française, 2 décimales au plus (une moyenne peut tomber sur 5,3333…).
 *  Sans toLocaleString, pour la même raison que formatLoad (séparateur des milliers). */
export function formatKm(distanceKm: number): string {
  const [whole, decimals] = String(Math.round(distanceKm * 100) / 100).split('.');
  return `${formatLoad(Number(whole))}${decimals ? `,${decimals}` : ''} km`;
}

function toMinutesAndSeconds(totalMinutes: number): { m: number; s: number } {
  const totalSeconds = Math.round(totalMinutes * 60);
  return { m: Math.floor(totalSeconds / 60), s: totalSeconds % 60 };
}

/** « 45 min », « 27min30 », puis en heures dès 60 minutes : « 1h », « 1h 12min » (demande de Lisa). */
export function formatCardioDuration(totalMinutes: number): string {
  const { m: total, s } = toMinutesAndSeconds(totalMinutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const seconds = s === 0 ? '' : s.toString().padStart(2, '0');
  if (h === 0) return seconds ? `${m}min${seconds}` : `${m} min`;
  return m === 0 && !seconds ? `${h}h` : `${h}h ${m}min${seconds}`;
}

/** Durée d'une séance de muscu, écrite comme le cardio ; « — » si elle n'est pas connue. */
export const formatSessionDuration = (minutes: number | undefined): string =>
  (minutes ? formatCardioDuration(Math.round(minutes)) : '—');

export function formatPace(paceMinPerKm: number): string {
  const { m, s } = toMinutesAndSeconds(paceMinPerKm);
  return `${m}min${s.toString().padStart(2, '0')}/km`;
}

/** Allure dans l'unité du sport : aux 100 m en natation, au kilomètre sinon. */
export const formatPaceFor = (paceMinPerKm: number, activityType: CardioActivityType): string =>
  (activityType === 'Natation' ? formatPace(paceMinPerKm / 10).replace('/km', '/100 m') : formatPace(paceMinPerKm));

export interface CardioComparisonMetric {
  current: number;
  last: number | null;
  average: number | null;
  improved: boolean | null; // vs the last session of the same activity — null when there's no prior session
  // % change vs `last`, sign already normalized so positive always means "better" (pace's
  // is inverted vs the raw arithmetic delta, since a lower min/km is the improvement).
  changePercent: number | null;
}

export interface CardioComparison {
  distance: CardioComparisonMetric | null; // null when this session has no distance logged
  pace: CardioComparisonMetric | null; // null when pace isn't computable (no distance)
  duration: CardioComparisonMetric;
  // The headline "did I do better?" verdict — pace (speed) first, then distance, then
  // duration, using the first one that's actually comparable against a prior session.
  headline: { metric: 'distance' | 'pace' | 'duration'; improved: boolean } | null;
}

const average = (values: number[]): number | null => (values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length);

// `previousSessions` should already be filtered to the same activity type — this just
// finds the most recent one (by date) and averages across all of them.
export function compareCardioSession(
  current: { durationMinutes: number; distanceKm?: number },
  previousSessions: { date: string; durationMinutes: number; distanceKm?: number }[]
): CardioComparison {
  const last = [...previousSessions].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;

  const lastDuration = last ? last.durationMinutes : null;
  const duration: CardioComparisonMetric = {
    current: current.durationMinutes,
    last: lastDuration,
    average: average(previousSessions.map(s => s.durationMinutes)),
    improved: lastDuration !== null ? current.durationMinutes > lastDuration : null,
    changePercent: lastDuration ? ((current.durationMinutes - lastDuration) / lastDuration) * 100 : null,
  };

  let distance: CardioComparisonMetric | null = null;
  if (current.distanceKm !== undefined) {
    const lastDistance = last?.distanceKm ?? null;
    distance = {
      current: current.distanceKm,
      last: lastDistance,
      average: average(previousSessions.map(s => s.distanceKm).filter((d): d is number => d !== undefined)),
      improved: lastDistance !== null ? current.distanceKm > lastDistance : null,
      changePercent: lastDistance ? ((current.distanceKm - lastDistance) / lastDistance) * 100 : null,
    };
  }

  let pace: CardioComparisonMetric | null = null;
  const currentPace = calculatePaceMinPerKm(current.durationMinutes, current.distanceKm);
  if (currentPace !== null) {
    const lastPace = last ? calculatePaceMinPerKm(last.durationMinutes, last.distanceKm) : null;
    pace = {
      current: currentPace,
      last: lastPace,
      average: average(
        previousSessions
          .map(s => calculatePaceMinPerKm(s.durationMinutes, s.distanceKm))
          .filter((p): p is number => p !== null)
      ),
      improved: lastPace !== null ? currentPace < lastPace : null, // lower min/km = faster = better
      // Inverted vs the raw delta: pace dropping (faster) is the improvement, so a lower
      // current-vs-last should read as a POSITIVE percentage here.
      changePercent: lastPace ? ((lastPace - currentPace) / lastPace) * 100 : null,
    };
  }

  const headline: CardioComparison['headline'] =
    pace?.improved != null ? { metric: 'pace', improved: pace.improved }
    : distance?.improved != null ? { metric: 'distance', improved: distance.improved }
    : duration.improved != null ? { metric: 'duration', improved: duration.improved }
    : null;

  return { distance, pace, duration, headline };
}

// ---- Bilan cardio : quelles mesures pour quel sport ----------------------------------
// Course, vélo, natation : distance + durée indispensables, on en tire une allure (ou une
// vitesse). Hyrox : seulement la durée, jamais de distance ni de comparaison « mieux/moins
// bien » (un entraînement plus court n'est pas un meilleur entraînement). Autre : durée,
// distance facultative, pas d'allure.
export const PACE_ACTIVITIES: CardioActivityType[] = ['Course à pied', 'Vélo', 'Natation'];
export const cardioHasPace = (a: CardioActivityType): boolean => PACE_ACTIVITIES.includes(a);
export const cardioAsksDistance = (a: CardioActivityType): boolean => a !== 'Hyrox';

// Chiffre de l'allure (« 5:17 », « 36,7 ») et son unité (« /km », « km/h », « /100 m »).
// `paceMinPerKm` est la valeur stockée par calculatePaceMinPerKm ; on la convertit ici.
export function cardioPaceParts(activityType: CardioActivityType, paceMinPerKm: number): { value: string; unit: string } {
  if (activityType === 'Vélo') {
    return { value: (60 / paceMinPerKm).toFixed(1).replace('.', ','), unit: 'km/h' };
  }
  const minutes = activityType === 'Natation' ? paceMinPerKm / 10 : paceMinPerKm;
  const { m, s } = toMinutesAndSeconds(minutes);
  return { value: `${m}:${s.toString().padStart(2, '0')}`, unit: activityType === 'Natation' ? '/100 m' : '/km' };
}

/** Allure (ou vitesse à vélo) d'une séance publiée, d'après son titre : le nom du sport.
 *  Rien pour Hyrox et « Autre », ni sans distance : même règle que le bilan. */
export function postPace(title: string, durationMinutes: number | undefined, distanceKm: number | undefined): [value: string, label: string] | null {
  const type = PACE_ACTIVITIES.find(a => a === title);
  const pace = type ? calculatePaceMinPerKm(durationMinutes ?? 0, distanceKm) : null;
  if (!type || pace === null) return null;
  const { value, unit } = cardioPaceParts(type, pace);
  return [`${value} ${unit}`, type === 'Vélo' ? 'vitesse' : 'allure'];
}

// Chrono lisible : « 27:30 » sous l'heure, « 1:18:42 » au-delà.
export function formatCardioClock(totalMinutes: number): string {
  const total = Math.round(totalMinutes * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
