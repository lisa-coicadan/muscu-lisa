import { todayUtc } from './today';
import { AppData, DeloadIntensity, DeloadState, DeloadType, SessionLog, WorkoutType } from './types';
import { isSimpleMode } from './experienceMode';
import { roundWeightSmart } from './weightRounding';
import { isWeakSession } from './feeling';
import { historyWeight, lastPerformance } from './prefill';
import { fiveThreeOneMovementKey, isFiveThreeOneDone } from './531';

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
// Rythme : 7 semaines d'entraînement, puis la 8e en deload.
// ---------------------------------------------------------------------------------------

export const DELOAD_CYCLE_WEEKS = 8;
/** Fatigue ou effort élevé : proposé plus tôt. Les deux : encore plus tôt. */
const EARLY_WEEK_ONE_SIGNAL = 6;
const EARLY_WEEK_BOTH_SIGNALS = 4;

/**
 * Semaines (lundi à dimanche) avec au moins une séance, depuis la semaine qui suit le dernier
 * deload et avant la semaine en cours. Une semaine sans séance n'ajoute rien et ne remet rien à zéro.
 */
export function getTrainingWeeksDone(sessions: SessionLog[], sinceDate: string | undefined, now: Date): number {
  const from = sinceDate ? mondayKey(sinceDate) : '';
  const current = mondayKey(toISODate(now));
  return new Set(sessions.map(s => mondayKey(s.date)).filter(week => week > from && week < current)).size;
}

// ---------------------------------------------------------------------------------------
// Critère 2 — Fatigue, sur la forme notée en fin de séance (voir feeling.ts) : 3 séances
// de musculation faibles sur les 5 dernières, sauf si un deload date de moins de 3 semaines.
// ---------------------------------------------------------------------------------------

const FATIGUE_SESSIONS = 5;
const FATIGUE_WEAK_THRESHOLD = 3;
const FATIGUE_COOLDOWN_DAYS = 21;

const lastSessions = (sessions: SessionLog[]): SessionLog[] =>
  [...sessions].sort((a, b) => b.date.localeCompare(a.date) || (b.startTime - a.startTime)).slice(0, FATIGUE_SESSIONS);

/** Les 5 dernières séances, de la plus ancienne à la plus récente : faible ou non. */
export const getRecentForm = (sessions: SessionLog[]): boolean[] => lastSessions(sessions).map(isWeakSession).reverse();

export interface FatigueCriterion {
  triggered: boolean;
  weakCount: number;
  /** Combien des dernières séances ont une forme notée. */
  ratedCount: number;
}

export function getFatigueCriterion(sessions: SessionLog[], now: Date, lastDeload?: string): FatigueCriterion {
  const recent = lastSessions(sessions);
  const weakCount = recent.filter(isWeakSession).length;
  const ratedCount = recent.filter(s => s.feeling !== undefined).length;
  const justDeloaded = !!lastDeload && daysBetween(now, parseISODate(lastDeload)) < FATIGUE_COOLDOWN_DAYS;
  return { triggered: weakCount >= FATIGUE_WEAK_THRESHOLD && !justDeloaded, weakCount, ratedCount };
}

// ---------------------------------------------------------------------------------------
// Effort : RPE moyen des 14 derniers jours, deload exclu.
// ---------------------------------------------------------------------------------------

/** Choisis d'avance : surtout moins de séries, un peu moins lourd (consensus d'entraîneurs, Bell et al. 2023). */
export const RECOMMENDED_TYPE: DeloadType = 'both';
export const RECOMMENDED_INTENSITY: DeloadIntensity = 'medium';

export const HIGH_EFFORT = 9;
const EFFORT_WINDOW_DAYS = 14;
// Une seule séance notée ne dit rien d'une tendance.
const EFFORT_MIN_SESSIONS = 2;

export interface EffortCriterion {
  triggered: boolean;
  /** Moyenne à une décimale ; null sans aucune note. */
  average: number | null;
}

/** Une note par exercice : celle de l'exercice, sinon la moyenne de ses séries notées. */
function exerciseEfforts(session: SessionLog): number[] {
  const bySet = new Map<string, number[]>();
  session.sets.forEach(s => {
    if (s.rpe === undefined || !s.completed || s.isWarmup || session.exerciseDifficulty?.[s.exerciseId] !== undefined) return;
    bySet.set(s.exerciseId, [...(bySet.get(s.exerciseId) ?? []), s.rpe]);
  });
  return [
    ...Object.values(session.exerciseDifficulty ?? {}),
    ...[...bySet.values()].map(values => values.reduce((a, b) => a + b, 0) / values.length),
  ];
}

export function getEffortCriterion(sessions: SessionLog[], now: Date, lastDeload?: string): EffortCriterion {
  const rated = sessions
    .filter(s => {
      const days = daysBetween(now, parseISODate(s.date));
      return days >= 0 && days < EFFORT_WINDOW_DAYS && !s.isDeload && (!lastDeload || s.date > lastDeload);
    })
    .map(exerciseEfforts)
    .filter(values => values.length > 0);
  const values = rated.flat();
  if (values.length === 0) return { triggered: false, average: null };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return { triggered: rated.length >= EFFORT_MIN_SESSIONS && mean >= HIGH_EFFORT, average: Math.floor(mean * 10 + 1e-6) / 10 };
}

// ---------------------------------------------------------------------------------------
// Alignement 5/3/1 : chaque mouvement suit sa propre semaine (voir 531.ts). On retient celle
// du plus grand nombre de mouvements du programme, puis on la déroule semaine après semaine.
// ---------------------------------------------------------------------------------------

interface ProgramWeek { week: number; skip: boolean }

const nextProgramWeek = ({ week, skip }: ProgramWeek): ProgramWeek =>
  week === 3 && skip ? { week: 1, skip: false } : { week: week === 4 ? 1 : week + 1, skip };

/** La semaine 5/3/1 de la semaine en cours, puis des suivantes ; vide sans 5/3/1. */
export function getFiveThreeOneWeeks(data: AppData, now: Date, count = 3): number[] {
  const monday = mondayKey(toISODate(now));
  const thisWeek = data.sessions.filter(s => mondayKey(s.date) === monday);
  const movements = new Map<string, ProgramWeek>();
  getDeloadTargetWorkoutTypes(data).flatMap(t => t.exercises).forEach(ex => {
    if (ex.method?.type !== '531') return;
    // Déjà fait cette semaine : sa semaine affichée est celle de la prochaine fois.
    const ahead = thisWeek.some(s => isFiveThreeOneDone(s.sets, ex.id));
    const { currentWeek, skipNextDeload } = ex.method;
    const key = fiveThreeOneMovementKey(ex);
    if (movements.has(key) && !ahead) return;
    movements.set(key, { week: ahead ? (currentWeek === 1 ? 4 : currentWeek - 1) : currentWeek, skip: !!skipNextDeload });
  });
  if (movements.size === 0) return [];
  const votes = new Map<number, number>();
  movements.forEach(m => votes.set(m.week, (votes.get(m.week) ?? 0) + 1));
  const [week] = [...votes].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  let state = [...movements.values()].find(m => m.week === week)!;
  return Array.from({ length: count }, (_, i) => {
    if (i > 0) state = nextProgramWeek(state);
    return state.week;
  });
}

// ---------------------------------------------------------------------------------------
// Où elle en est, et quand vient le prochain deload.
// ---------------------------------------------------------------------------------------

export interface DeloadPlan {
  /** Semaine d'entraînement en cours depuis le dernier deload, à partir de 1. */
  week: number;
  /** Il est temps, maintenant. */
  due: boolean;
  /** Proposé avant la semaine prévue, à cause de la fatigue ou de l'effort. */
  early: boolean;
  /** Lundi de la semaine prévue pour le deload. */
  date: string;
  /** Cette semaine tombe sur la semaine 4 du 5/3/1. */
  aligned: boolean;
  fatigue: boolean;
  weakCount: number;
  ratedCount: number;
  highEffort: boolean;
  effort: number | null;
  lastDeload?: string;
}

/** Au moins une séance allégée : sans aucune, un deload arrivé à sa fin n'a pas eu lieu. */
const deloadHappened = (data: AppData, active: NonNullable<DeloadState['active']>): boolean =>
  data.sessions.some(s => s.isDeload && s.date >= active.acceptedAt);

// Un deload dont la date de fin est passée compte dès maintenant, sans attendre que la
// prochaine séance remette l'état au propre (voir reconcileExpiredDeload).
function getDeloadSinceDate(data: AppData, now: Date): string | undefined {
  const lastCompleted = data.deload?.lastDeloadCompletedAt;
  const active = data.deload?.active;
  const end = active && deloadHappened(data, active) ? deloadEnd(active) : undefined;
  const expiredSince = end && toISODate(now) > end ? end : undefined;
  if (expiredSince && (!lastCompleted || expiredSince > lastCompleted)) return expiredSince;
  return lastCompleted;
}

export function getDeloadPlan(data: AppData, now: Date = todayUtc()): DeloadPlan {
  const lastDeload = getDeloadSinceDate(data, now);
  const week = getTrainingWeeksDone(data.sessions, lastDeload, now) + 1;
  const fatigue = getFatigueCriterion(data.sessions, now, lastDeload);
  const effort = getEffortCriterion(data.sessions, now, lastDeload);
  const program = getFiveThreeOneWeeks(data, now, DELOAD_CYCLE_WEEKS + 2);
  const isProgramDeload = (target: number) => program[target - week] === 4;

  // 8e semaine, avancée ou reculée d'une semaine au plus pour tomber sur la semaine 4 du 5/3/1.
  let target = [DELOAD_CYCLE_WEEKS, DELOAD_CYCLE_WEEKS - 1, DELOAD_CYCLE_WEEKS + 1]
    .find(w => w >= week && isProgramDeload(w)) ?? Math.max(week, DELOAD_CYCLE_WEEKS);
  let early = false;
  const signals = Number(fatigue.triggered) + Number(effort.triggered);
  const from = signals === 2 ? EARLY_WEEK_BOTH_SIGNALS : EARLY_WEEK_ONE_SIGNAL;
  if (signals > 0 && week >= from && week < target) {
    // La semaine 4 du 5/3/1 est la prochaine : autant l'attendre.
    const planned = target;
    target = !isProgramDeload(week) && isProgramDeload(week + 1) ? week + 1 : week;
    early = target < planned;
  }

  const monday = parseISODate(mondayKey(toISODate(now)));
  return {
    week,
    due: target === week,
    early,
    date: toISODate(new Date(monday.getTime() + (target - week) * 7 * DAY_MS)),
    aligned: isProgramDeload(target),
    fatigue: fatigue.triggered, weakCount: fatigue.weakCount, ratedCount: fatigue.ratedCount,
    highEffort: effort.triggered, effort: effort.average,
    lastDeload,
  };
}

/** Pourquoi maintenant, en une ligne ; vide quand c'est simplement la 8e semaine. */
export const deloadReason = (plan: DeloadPlan): string => {
  if (plan.early) return `Proposé plus tôt à cause de ${[plan.fatigue && 'ta fatigue', plan.highEffort && 'ton effort élevé'].filter(Boolean).join(' et de ')}`;
  return plan.aligned ? 'Avec la semaine 4 de ton 5/3/1' : '';
};

export const isDeloadSnoozed = (data: AppData, now: Date = todayUtc()): boolean =>
  !!data.deload?.dismissedUntil && toISODate(now) < data.deload.dismissedUntil;

export function shouldShowDeloadRecommendation(data: AppData, now: Date = todayUtc()): { show: boolean; plan: DeloadPlan } {
  const plan = getDeloadPlan(data, now);
  return { show: !isSimpleMode(data) && !getActiveDeload(data, now) && !isDeloadSnoozed(data, now) && plan.due, plan };
}

// ---------------------------------------------------------------------------------------
// Réduction des charges / séries appliquée aux exercices normaux, Cluster et EMOM.
// Le 5/3/1 n'utilise jamais ceci : il est forcé directement en semaine 4 (son propre
// mécanisme de deload), voir buildDeloadAcceptPatch.
// ---------------------------------------------------------------------------------------

const CHARGE_REDUCTION: Record<DeloadIntensity, { charges: number; both: number }> = {
  light: { charges: 0.08, both: 0.05 },
  medium: { charges: 0.12, both: 0.12 },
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

// Un deload couvre chaque séance du programme une fois, en 14 jours au plus.
export const DELOAD_MAX_DAYS = 14;
const lastDay = (start: Date): string => toISODate(new Date(start.getTime() + (DELOAD_MAX_DAYS - 1) * DAY_MS));

/** Dernier jour du deload ; un ancien deload sans date de fin suit la même limite. */
export function deloadEnd(active: NonNullable<DeloadState['active']>): string | undefined {
  return active.expiresAt ?? (active.acceptedAt ? lastDay(parseISODate(active.acceptedAt)) : undefined);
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
      dismissedUntil: undefined,
      active: { type, intensity, pendingWorkoutTypeIds, acceptedAt: toISODate(now), expiresAt: lastDay(now) },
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

// « Arrêter le deload » : rien n'est compté comme fait. La proposition se tait une semaine,
// sinon elle reviendrait aussitôt.
export function buildDeloadDeactivatePatch(data: AppData, now: Date = todayUtc()): DeloadState {
  return { ...buildDeloadDismissPatch(data, now), active: undefined };
}

/** Séances du programme déjà faites pendant le deload en cours, et celles qui restent. */
export function getDeloadProgress(data: AppData, now: Date = todayUtc()): { id: string; name: string; done: boolean }[] {
  const active = getActiveDeload(data, now);
  if (!active) return [];
  const doneIds = new Set(data.sessions.filter(s => s.isDeload && s.date >= active.acceptedAt).map(s => s.workoutTypeId));
  return data.workoutTypes
    .filter(t => active.pendingWorkoutTypeIds.includes(t.id) || doneIds.has(t.id))
    .map(t => ({ id: t.id, name: t.name, done: !active.pendingWorkoutTypeIds.includes(t.id) }));
}

// Lu partout où il faut savoir si un deload est en cours : passé sa date de fin, il ne
// s'applique plus, même si aucune séance n'est venue le refermer.
// En mode Simple il n'existe pas : un deload commencé en Complet n'allège plus rien et ne se voit pas.
export function getActiveDeload(data: AppData, now: Date = todayUtc()): DeloadState['active'] | undefined {
  if (isSimpleMode(data)) return undefined;
  const active = data.deload?.active;
  if (!active) return undefined;
  const end = deloadEnd(active);
  if (end && toISODate(now) > end) return undefined;
  return active;
}

// Appelé à l'enregistrement d'une séance : elle sort de la liste des séances à faire en
// deload, et le deload se termine quand la liste est vide ou que sa date de fin est passée.
export function consumeDeloadOnSessionSave(
  data: AppData,
  workoutTypeId: string,
  now: Date = todayUtc()
): { deload: DeloadState | undefined; wasDeload: boolean } {
  const active = data.deload?.active;
  if (!active || !active.pendingWorkoutTypeIds.includes(workoutTypeId)) {
    return { deload: data.deload, wasDeload: false };
  }

  const end = deloadEnd(active);
  if (end && toISODate(now) > end) {
    return { deload: reconcileExpiredDeload(data, now), wasDeload: false };
  }

  const remaining = active.pendingWorkoutTypeIds.filter(id => id !== workoutTypeId);
  if (remaining.length === 0) {
    return { deload: { ...data.deload, active: undefined, lastDeloadCompletedAt: toISODate(now) }, wasDeload: true };
  }
  return { deload: { ...data.deload, active: { ...active, pendingWorkoutTypeIds: remaining } }, wasDeload: true };
}

// Referme pour de bon un deload dont la date de fin est passée, à chaque enregistrement
// d'une séance, quelle qu'elle soit. Le compteur repart de sa date de fin
// si au moins une séance y a été faite.
export function reconcileExpiredDeload(data: AppData, now: Date = todayUtc()): DeloadState | undefined {
  const active = data.deload?.active;
  const end = active && deloadEnd(active);
  if (!end || toISODate(now) <= end) return undefined;
  return { ...data.deload, active: undefined, ...(deloadHappened(data, active) ? { lastDeloadCompletedAt: end } : {}) };
}

// ---------------------------------------------------------------------------------------
// « Ce qui change » : quelques exercices du programme, avant et pendant le deload.
// ---------------------------------------------------------------------------------------

export interface DeloadPreviewRow { name: string; before?: string; after: string }

const kg = (value: number): string => String(value).replace('.', ',');

export function getDeloadPreview(data: AppData, type: DeloadType, intensity: DeloadIntensity): DeloadPreviewRow[] {
  const types = getDeloadTargetWorkoutTypes(data);
  const seen = new Set<string>();
  const rows: DeloadPreviewRow[] = [];
  let program: DeloadPreviewRow | undefined;
  types.forEach(t => t.exercises.forEach(ex => {
    if (!ex.name || seen.has(ex.name)) return;
    seen.add(ex.name);
    if (ex.method?.type === '531') {
      program ??= { name: `${ex.name} 5/3/1`, after: 'sa semaine 4' };
      return;
    }
    if (ex.method || rows.length === 2) return;
    // La même charge de départ que la séance : la dernière fois, sinon celle des Réglages.
    const last = lastPerformance(data.sessions, t.id, ex.name, !!ex.unilateral);
    const weight = historyWeight(last, 0) ?? ex.weight ?? 0;
    const sets = shouldReduceSets(type) ? getDeloadSetCount(ex.sets, intensity) : ex.sets;
    // Des charges reprises d'un deload sont déjà allégées (voir WorkoutTab).
    const light = last?.deload ? weight : applyDeloadToWeight(weight, type, intensity);
    if (sets === ex.sets && light === weight) return;
    const plural = (n: number) => `${n} série${n > 1 ? 's' : ''}`;
    rows.push(weight === 0
      ? { name: ex.name, before: String(ex.sets), after: plural(sets) }
      : { name: ex.name, before: `${ex.sets} × ${kg(weight)}`, after: `${sets} × ${kg(light)} kg` });
  }));
  return program ? [...rows, program] : rows;
}
