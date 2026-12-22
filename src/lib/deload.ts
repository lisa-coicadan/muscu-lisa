import { todayUtc } from './today';
import { AppData, DeloadIntensity, DeloadState, DeloadType, SessionLog, WorkoutType } from './types';
import { computeSessionTonnage, resolveBodyWeightAtDate } from './tonnage';
import { roundWeightSmart } from './weightRounding';
import { isWeakSession } from './feeling';

const DAY_MS = 24 * 60 * 60 * 1000;

// SessionLog.date strings are written elsewhere in the app via
// todayIso() (the phone's local calendar date, see today.ts) — parsed back here with a
// 'Z' suffix (UTC) rather than local time, and all arithmetic below stays UTC-based (getUTC*/
// setUTC*), so a date string round-trips to itself regardless of the machine's own
// timezone. Mixing local-time parsing with UTC serialization here would silently shift
// dates by a day depending on where the app happens to run.
function parseISODate(dateStr: string): Date {
  return new Date(dateStr + 'T00:00:00Z');
}

function toISODate(d: Date): string {
  return d.toISOString().split('T')[0];
}

// Truncates to that instant's own UTC calendar day (midnight UTC) before diffing — `b` is
// always a parseISODate() result already at UTC midnight, but `a` is typically a raw `now`
// (real wall-clock time, e.g. `new Date()`), whose hour-of-day would otherwise leak a
// fractional day into the diff and flip Math.round() to either side of a window boundary
// depending on what time of day (and machine timezone) happens to call this.
function daysBetween(a: Date, b: Date): number {
  const utcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.round((utcDay(a) - utcDay(b)) / DAY_MS);
}

// Monday-start week key (matches the convention already used for weekly aggregation in
// StatsTab/CalendarTab) — two dates in the same Monday-Sunday span map to the same key.
function mondayKey(dateStr: string): string {
  const d = parseISODate(dateStr);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return toISODate(d);
}

// ---------------------------------------------------------------------------------------
// Critère 1 — Temps : semaines d'entraînement consécutives depuis le dernier deload.
// ---------------------------------------------------------------------------------------

// Counts the trailing run of consecutive Monday-weeks (each with >=1 strength session)
// ending at the most recent week that actually has a session — an in-progress week with
// zero sessions so far isn't a "gap", it just hasn't been decided yet.
export function getConsecutiveTrainingWeeks(sessions: SessionLog[], sinceDate: string | undefined): number {
  const weeks = new Set(
    sessions.filter(s => !sinceDate || s.date > sinceDate).map(s => mondayKey(s.date))
  );
  if (weeks.size === 0) return 0;
  const latest = [...weeks].sort().pop()!;
  let count = 0;
  let cursor = parseISODate(latest);
  while (weeks.has(toISODate(cursor))) {
    count++;
    cursor = new Date(cursor.getTime() - 7 * DAY_MS);
  }
  return count;
}

// ---------------------------------------------------------------------------------------
// Critère 2 — Fatigue, sur la forme notée en fin de séance (voir feeling.ts) : 3 séances
// de musculation faibles sur les 5 dernières, sauf si un deload date de moins de 3 semaines.
// ---------------------------------------------------------------------------------------

const FATIGUE_SESSIONS = 5;
const FATIGUE_WEAK_THRESHOLD = 3;
const FATIGUE_COOLDOWN_DAYS = 21;

export interface FatigueCriterion {
  triggered: boolean;
  weakCount: number;
  /** Combien des dernières séances ont une forme notée. */
  ratedCount: number;
}

export function getFatigueCriterion(sessions: SessionLog[], now: Date, lastDeload?: string): FatigueCriterion {
  const recent = [...sessions]
    .sort((a, b) => b.date.localeCompare(a.date) || (b.startTime - a.startTime))
    .slice(0, FATIGUE_SESSIONS);
  const weakCount = recent.filter(isWeakSession).length;
  const ratedCount = recent.filter(s => s.feeling !== undefined).length;
  const justDeloaded = !!lastDeload && daysBetween(now, parseISODate(lastDeload)) < FATIGUE_COOLDOWN_DAYS;
  return { triggered: weakCount >= FATIGUE_WEAK_THRESHOLD && !justDeloaded, weakCount, ratedCount };
}

// ---------------------------------------------------------------------------------------
// Critère 3 — Progression ralentie : tonnage moyen des 2 dernières semaines vs des 2
// semaines précédentes, stagnation si la variation est comprise entre -2% et +2%.
// ---------------------------------------------------------------------------------------

function totalTonnage(sessions: SessionLog[], bodyWeightLogs: AppData['bodyWeightLogs']): number {
  return sessions.reduce((sum, s) => {
    const bw = resolveBodyWeightAtDate(bodyWeightLogs, s.date);
    return sum + computeSessionTonnage(s.sets, bw);
  }, 0);
}

export interface TonnageStagnationCriterion {
  stagnant: boolean;
  pctChange: number | null; // tonnage window A (0-13j) vs B (14-27j), null si B est vide (pas assez d'historique)
}

export function getTonnageStagnationCriterion(
  sessions: SessionLog[],
  bodyWeightLogs: AppData['bodyWeightLogs'],
  now: Date
): TonnageStagnationCriterion {
  const windowA = sessions.filter(s => { const d = daysBetween(now, parseISODate(s.date)); return d >= 0 && d < 14; });
  const windowB = sessions.filter(s => { const d = daysBetween(now, parseISODate(s.date)); return d >= 14 && d < 28; });
  const tonnageB = totalTonnage(windowB, bodyWeightLogs);
  if (tonnageB === 0) return { stagnant: false, pctChange: null }; // pas assez d'historique pour comparer
  const tonnageA = totalTonnage(windowA, bodyWeightLogs);
  const pctChange = Math.round(((tonnageA - tonnageB) / tonnageB) * 1000) / 10;
  return { stagnant: Math.abs(pctChange) <= 2, pctChange };
}

// ---------------------------------------------------------------------------------------
// Alignement 5/3/1 : chaque mouvement suit sa propre semaine (voir 531.ts). Le deload
// « préventif » peut attendre tant qu'aucun d'eux n'est arrivé à sa semaine 4.
// ---------------------------------------------------------------------------------------

export function isFiveThreeOneDeloadAhead(workoutTypes: WorkoutType[]): boolean {
  const weeks = workoutTypes.flatMap(t => t.exercises)
    .flatMap(ex => (ex.method?.type === '531' ? [ex.method.currentWeek] : []));
  return weeks.length > 0 && !weeks.includes(4);
}

// ---------------------------------------------------------------------------------------
// Évaluation globale des critères + construction des raisons affichées.
// ---------------------------------------------------------------------------------------

export interface DeloadCriteria {
  time: boolean;
  timeWeeks: number;
  fatigue: boolean;
  weakCount: number;
  ratedCount: number;
  stagnation: boolean;
  // Raw tonnage window A-vs-B change (see getTonnageStagnationCriterion), exposed regardless
  // of the `stagnation` flag — lets a caller show "progression is healthy/up" reassurance
  // when nothing is actually wrong, not just the warning case.
  progressionPctChange: number | null;
  anyTrue: boolean;
  reasons: string[];
}

// lastDeloadCompletedAt is only ever WRITTEN when consumeDeloadOnSessionSave actually runs
// (see WorkoutTab's handleSummaryComplete), which is gated on the session's own workout type
// still being in pendingWorkoutTypeIds at that exact moment — a manual (expiresAt-bound)
// deload she never logs a session for (any of its pending types) before it lapses never hits
// that gate at all, so lastDeloadCompletedAt silently never gets stamped and the consecutive-
// weeks count keeps counting from before the deload ever happened. Falls back here to the
// expired deload's own expiresAt so the criterion reads correctly immediately — the
// reconciliation in WorkoutTab still persists lastDeloadCompletedAt for good on the next
// session, this is just what keeps `evaluateDeloadCriteria` correct in the meantime.
function getDeloadSinceDate(data: AppData, now: Date): string | undefined {
  const lastCompleted = data.deload?.lastDeloadCompletedAt;
  const active = data.deload?.active;
  const expiredSince = active?.expiresAt && toISODate(now) > active.expiresAt ? active.expiresAt : undefined;
  if (expiredSince && (!lastCompleted || expiredSince > lastCompleted)) return expiredSince;
  return lastCompleted;
}

export function evaluateDeloadCriteria(data: AppData, now: Date = todayUtc()): DeloadCriteria {
  const sinceDate = getDeloadSinceDate(data, now);
  const timeWeeks = getConsecutiveTrainingWeeks(data.sessions, sinceDate);
  const time = timeWeeks >= 4;
  const fatigue = getFatigueCriterion(data.sessions, now, sinceDate);
  const stagnation = getTonnageStagnationCriterion(data.sessions, data.bodyWeightLogs, now);

  const reasons: string[] = [];
  // Once a deload has actually happened, the count is explicitly framed as relative to it —
  // otherwise "X semaines consécutives" alone reads as an absolute/all-time total, which is
  // what made a correctly-reset count look wrong to her the first time she saw it after one.
  if (time) {
    reasons.push(sinceDate ? `${timeWeeks} semaines depuis ton dernier deload` : `${timeWeeks} semaines d'entraînement consécutives`);
  }
  if (fatigue.triggered) reasons.push(`${fatigue.weakCount} des 5 dernières séances « À plat » ou « En dessous »`);
  if (stagnation.stagnant && stagnation.pctChange !== null) {
    const signed = `${stagnation.pctChange >= 0 ? '+' : ''}${stagnation.pctChange.toFixed(1).replace('.', ',')}%`;
    reasons.push(`Progression ralentie : tonnage quasi stable sur 2 semaines (${signed})`);
  }

  return {
    time, timeWeeks,
    fatigue: fatigue.triggered, weakCount: fatigue.weakCount, ratedCount: fatigue.ratedCount,
    stagnation: stagnation.stagnant,
    progressionPctChange: stagnation.pctChange,
    anyTrue: time || fatigue.triggered || stagnation.stagnant,
    reasons,
  };
}

// Fatigue/stagnation are current, urgent signals — always shown immediately. The time
// criterion alone is preventive, so it's preferably held back to land on the 5/3/1
// program's own deload week (week 4) when one is running and not yet there — but never
// held back indefinitely: past 5 weeks since the last deload it fires regardless.
export function shouldShowDeloadRecommendation(data: AppData, now: Date = todayUtc()): { show: boolean; criteria: DeloadCriteria } {
  const criteria = evaluateDeloadCriteria(data, now);
  if (!isDeloadAvailable()) return { show: false, criteria };
  if (getActiveDeload(data, now)) return { show: false, criteria };
  if (data.deload?.dismissedUntil && toISODate(now) < data.deload.dismissedUntil) return { show: false, criteria };
  if (!criteria.anyTrue) return { show: false, criteria };
  if (criteria.fatigue || criteria.stagnation) return { show: true, criteria };

  if (isFiveThreeOneDeloadAhead(data.workoutTypes) && criteria.timeWeeks < 5) {
    return { show: false, criteria };
  }
  return { show: true, criteria };
}

// ---------------------------------------------------------------------------------------
// Réduction des charges / séries appliquée aux exercices normaux, Cluster et EMOM.
// Le 5/3/1 n'utilise jamais ceci : il est forcé directement en semaine 4 (son propre
// mécanisme de deload), voir buildDeloadAcceptPatch.
// ---------------------------------------------------------------------------------------

const CHARGE_REDUCTION: Record<DeloadIntensity, { charges: number; both: number }> = {
  light: { charges: 0.08, both: 0.05 },
  medium: { charges: 0.12, both: 0.08 },
};

export function getDeloadChargeFraction(type: DeloadType, intensity: DeloadIntensity): number {
  if (type === 'volume') return 0;
  return CHARGE_REDUCTION[intensity][type === 'both' ? 'both' : 'charges'];
}

// Rounds while preserving sign — roundWeightSmart clamps negatives to 0, which would
// silently erase assistance (band/machine) on assisted tractions/dips.
function roundSigned(value: number): number {
  if (value === 0) return 0;
  return Math.sign(value) * roundWeightSmart(Math.abs(value));
}

// Reduces "how hard this is" by `fraction`, not the raw number — for an assisted rep
// (negative weight = assistance subtracted from bodyweight), lightening the exercise
// means MORE assistance (more negative), not multiplying a negative number towards zero.
export function applyDeloadToWeight(weight: number, type: DeloadType, intensity: DeloadIntensity): number {
  const fraction = getDeloadChargeFraction(type, intensity);
  if (fraction === 0 || weight === 0) return weight;
  return roundSigned(weight - Math.abs(weight) * fraction);
}

export function applyDeloadToTrainingMax(trainingMax: number, type: DeloadType, intensity: DeloadIntensity): number {
  const fraction = getDeloadChargeFraction(type, intensity);
  if (fraction === 0) return trainingMax;
  return roundWeightSmart(trainingMax * (1 - fraction));
}

export function shouldReduceSets(type: DeloadType): boolean {
  return type === 'volume' || type === 'both';
}

// 1 set is never worth cutting further; beyond 6 (not really used in this app) the ~40%/
// ~17% ratio of the last tabulated step is applied and rounded, floor 1.
const SET_REDUCTION_TABLE: Record<DeloadIntensity, number[]> = {
  // index = original set count (0 unused)
  light: [0, 1, 2, 2, 3, 4, 5],
  medium: [0, 1, 1, 2, 2, 3, 4],
};

export function getDeloadSetCount(originalSets: number, intensity: DeloadIntensity): number {
  if (originalSets <= 0) return originalSets;
  const table = SET_REDUCTION_TABLE[intensity];
  if (originalSets < table.length) return table[originalSets];
  const ratio = table[6] / 6;
  return Math.max(1, Math.round(originalSets * ratio));
}

// ---------------------------------------------------------------------------------------
// Transitions d'état : accepter / ignorer / consommer une séance.
// ---------------------------------------------------------------------------------------

// Which workout types a deload applies to: exactly what's shown in the Séance picker for
// the active program right now (mirrors WorkoutTab's `activeTypes` filter).
export function getDeloadTargetWorkoutTypes(data: AppData): WorkoutType[] {
  const activeProgramId = data.activeProgramId ?? null;
  return data.workoutTypes.filter(t =>
    !t.hidden && (!activeProgramId || !t.programId || t.programId === activeProgramId)
  );
}

// A 5/3/1 exercise's own week/cycle is NEVER mutated just because a deload gets accepted or
// activated — only while a deload is genuinely active and pending for its workout type does
// it get read as week 4 (see the live "effective week" resolution in WorkoutTab, mirroring
// how cluster/EMOM/normal get their charge/volume cut live rather than persisted). The actual
// currentWeek/deloadResumeWeek transition is only committed once a session covering that
// exercise is actually logged while the deload is active (see computeNextFiveThreeOneWeekState
// usage in WorkoutTab's handleSummaryComplete) — so a deload window she never trains 531
// during leaves its week completely untouched, instead of getting stuck on week 4 forever.
export function buildDeloadAcceptPatch(
  data: AppData,
  type: DeloadType,
  intensity: DeloadIntensity,
  now: Date = todayUtc()
): { deload: DeloadState } {
  const pendingWorkoutTypeIds = getDeloadTargetWorkoutTypes(data).map(t => t.id);

  return {
    deload: {
      ...data.deload,
      active: { type, intensity, pendingWorkoutTypeIds, acceptedAt: toISODate(now) },
    },
  };
}

export function buildDeloadDismissPatch(data: AppData, now: Date = todayUtc()): DeloadState {
  const dismissedUntil = new Date(now.getTime() + 7 * DAY_MS);
  return { ...data.deload, dismissedUntil: toISODate(dismissedUntil) };
}

// "Sans deload" — she kept training through the recommendation instead of actually taking
// a lighter week (felt fine) — resets the clock (lastDeloadCompletedAt) exactly like a real
// deload would, so the "X semaines consécutives" criterion restarts from today, but touches
// no weights/sets/5-3-1 week: the next session is unaffected. Distinct from "Ignorer"
// (buildDeloadDismissPatch above), which only snoozes the banner for 7 days without
// resetting the streak, so the recommendation reappears with the same (or a bigger) week
// count once the snooze expires.
export function buildDeloadSkipPatch(data: AppData, now: Date = todayUtc()): DeloadState {
  return { ...data.deload, active: undefined, dismissedUntil: undefined, lastDeloadCompletedAt: toISODate(now) };
}

// Manual activation (Réglages, "Activer un deload") : runs for a fixed number of days
// instead of "once per workout type" — every session logged through expiresAt (inclusive)
// counts as deload, whichever workout type it is.
export function buildManualDeloadPatch(
  data: AppData,
  type: DeloadType,
  intensity: DeloadIntensity,
  days: number,
  now: Date = todayUtc()
): { deload: DeloadState } {
  const pendingWorkoutTypeIds = getDeloadTargetWorkoutTypes(data).map(t => t.id);
  const expiresAt = toISODate(new Date(now.getTime() + Math.max(1, days) * DAY_MS - DAY_MS));

  return {
    deload: {
      ...data.deload,
      active: { type, intensity, pendingWorkoutTypeIds, acceptedAt: toISODate(now), expiresAt },
    },
  };
}

// Ends a manually-activated deload immediately (Réglages, "Désactiver") — unlike "Ignorer"
// on the recommendation banner (buildDeloadDismissPatch), this clears an already-active
// deload rather than snoozing a not-yet-accepted recommendation, and doesn't stamp
// lastDeloadCompletedAt since it wasn't actually carried through.
export function buildDeloadDeactivatePatch(data: AppData): DeloadState {
  return { ...data.deload, active: undefined };
}

// A manual (expiresAt-bound) deload is only "active" through its last day — read through
// this everywhere UI/session-building needs to know "is a deload in effect right now",
// instead of data.deload?.active directly, so an expired manual deload silently stops
// applying/showing badges without needing a session save to notice (consumeDeloadOnSessionSave
// only runs when a session is actually logged).
// Le deload est en pause sur la version de tout le monde (« Muscu Lisa ») : il reste actif sur
// « Muscu DEV » le temps d'être retravaillé. Sans valeur de canal (tests), il est disponible.
export const isDeloadAvailable = (): boolean => import.meta.env.VITE_APP_CHANNEL !== 'prod';

export function getActiveDeload(data: AppData, now: Date = todayUtc()): DeloadState['active'] | undefined {
  if (!isDeloadAvailable()) return undefined;
  const active = data.deload?.active;
  if (!active) return undefined;
  if (active.expiresAt && toISODate(now) > active.expiresAt) return undefined;
  return active;
}

// Called right after a session is saved. Two modes:
// - Recommendation-accept (no expiresAt): shrinks the pending list, and once every type has
//   been done once, clears the deload and stamps lastDeloadCompletedAt.
// - Manual (expiresAt set): stays active for every session in the date window regardless of
//   workout type — not consumed type-by-type — and is cleared (with lastDeloadCompletedAt
//   stamped) once a session lands after expiresAt.
export function consumeDeloadOnSessionSave(
  data: AppData,
  workoutTypeId: string,
  now: Date = todayUtc()
): { deload: DeloadState | undefined; wasDeload: boolean } {
  const active = data.deload?.active;
  if (!active || !active.pendingWorkoutTypeIds.includes(workoutTypeId)) {
    return { deload: data.deload, wasDeload: false };
  }

  if (active.expiresAt) {
    if (toISODate(now) > active.expiresAt) {
      return { deload: { ...data.deload, active: undefined, lastDeloadCompletedAt: toISODate(now) }, wasDeload: false };
    }
    return { deload: data.deload, wasDeload: true };
  }

  const remaining = active.pendingWorkoutTypeIds.filter(id => id !== workoutTypeId);
  if (remaining.length === 0) {
    return { deload: { ...data.deload, active: undefined, lastDeloadCompletedAt: toISODate(now) }, wasDeload: true };
  }
  return { deload: { ...data.deload, active: { ...active, pendingWorkoutTypeIds: remaining } }, wasDeload: true };
}

// consumeDeloadOnSessionSave above only ever runs for a session whose workout type is still
// genuinely pending in an active (non-expired) deload — a manual deload she never logs a
// session for (any of its pending types) before expiresAt lapses never hits that call at all,
// so its expiry-clearing branch (line ~380) never actually runs in practice, and
// lastDeloadCompletedAt silently never gets stamped: `active` sits there stale forever and
// the consecutive-weeks count keeps counting from before the deload ever happened (see
// getDeloadSinceDate's live fallback above, which only patches the read side). Call this on
// EVERY session save, regardless of that session's own workout type, so an expired-but-never-
// consumed manual deload still gets properly closed out for good.
export function reconcileExpiredDeload(data: AppData, now: Date = todayUtc()): DeloadState | undefined {
  const active = data.deload?.active;
  if (!active?.expiresAt || toISODate(now) <= active.expiresAt) return undefined;
  return { ...data.deload, active: undefined, lastDeloadCompletedAt: toISODate(now) };
}
