import type { Corner } from './timerCorner';
export interface FiveThreeOneMethod {
  type: '531';
  trainingMax: number;
  currentCycle: number;
  currentWeek: number; // 1-4
  increment?: number; // kg added to the TM at the end of each 4-week cycle (default 2.5)
  // Set when a deload recommendation forces this exercise straight to week 4 out of its
  // normal order (see src/lib/deload.ts) — remembers which week to resume once that
  // forced week is completed, instead of treating it as a natural cycle-end (which would
  // wrongly advance the cycle and bump the Training Max). Cleared once consumed.
  deloadResumeWeek?: number;
  // Set after resuming from a forced deload: the next NATURAL week 4 is skipped (jumps
  // straight into a new cycle instead) so two deloads don't land within the same stretch.
  // Cleared once consumed.
  skipNextDeload?: boolean;
  // Date (AAAA-MM-JJ) où elle a répondu à la proposition de baisser le Training Max après
  // deux séances de suite en échec : les séances jusqu'à cette date ne comptent plus pour la
  // suivante. Facultatif, absent tant qu'elle n'a jamais répondu.
  tmReviewedAt?: string;
}

// One mini-series within a cluster series: its own rep count and its own %TM,
// so wave-loading / pyramid schemes (varying reps and intensity per mini-series)
// are representable, not just a flat uniform scheme.
export interface ClusterMiniSeries {
  reps: number;
  percentage: number; // fraction of TM, e.g. 0.85
}

// Defaults (4 series x [2,2,2 reps @ 90%], 20s/3min rest) live in src/lib/cluster.ts
// and apply whenever a field below is missing — keeps old saved data (TM-only) working.
// `parametrizeAtSession` = true : no default pattern persisted, all params live in-session.
export interface ClusterMethod {
  type: 'cluster';
  trainingMax: number;
  numSeries?: number;
  miniSeries?: ClusterMiniSeries[]; // structure of one series, repeated numSeries times
  restMiniSeries?: number; // seconds, between mini-series within a series
  restSeries?: number; // seconds, between series
  parametrizeAtSession?: boolean;
}

// Defaults (10min, 2 reps/min, %TM from a duration/reps formula) live in src/lib/emom.ts
// and apply whenever a field below is missing — keeps old saved data (TM-only) working.
export interface EMOMMethod {
  type: 'emom';
  trainingMax: number;
  durationMinutes?: number;
  repsPerMinute?: number;
  percentage?: number; // fraction of TM
  parametrizeAtSession?: boolean;
}

export type ExerciseMethod = FiveThreeOneMethod | ClusterMethod | EMOMMethod;

export type ExerciseEquipment = 'barre' | 'halteres' | 'machine' | 'smith' | 'poulie' | 'elastique';

export const EQUIPMENT_LABELS: Record<ExerciseEquipment, string> = {
  barre: 'Barre',
  halteres: 'Haltères',
  machine: 'Machine',
  smith: 'Smith',
  poulie: 'Poulie',
  elastique: 'Élastique',
};

// Drop set: not a standing "method" like 531/Cluster/EMOM (those generate every set
// upfront from a Training Max) — a drop set instead cascades live, in-session, below
// whichever regular set she's actually doing, computed from ITS actual weight/reps.
// Presence of this field on an Exercise only pre-configures the step%/step-reps used
// and auto-adds the first cascade at session start; the "+ Drop set" button itself is
// always available on any regular exercise card regardless (see dropset.ts).
export interface DropSetConfig {
  stepPercentage?: number; // fraction of the base weight shed per stage, default 0.2
  stepReps?: number; // reps shed per stage (from the base reps), default 0
}

// Legacy — no longer read by any code. isForceFocusExercise (strengthStandards.ts) used to
// check this (opt-in per exercise, via a Réglages toggle) before switching to an
// unconditional name-based check on the 6 eligible movements: the toggle was too easy to
// forget when creating an exercise, and the features it gated cost little to show even to
// someone training those movements purely for hypertrophy. Kept in the schema (like
// fiveThreeOne/squatSessionId in storage.ts) so old stored values don't need a migration —
// never written by any code anymore.
export type TrainingFocus = 'force' | 'hypertrophie';

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: number;
  weight?: number;
  supersetGroupId?: string; // shared id between the 2 partners
  supersetRole?: 'A' | 'B';
  method?: ExerciseMethod; // optional per-exercise training method (5/3/1, later cluster/EMOM)
  unilateral?: boolean; // display-only attribute (execution mode)
  equipment?: ExerciseEquipment; // display-only attribute (equipment tag)
  trainingFocus?: TrainingFocus;
  dropSet?: DropSetConfig;
  // "As many reps as possible" — configured ahead of time in Réglages (like dropSet),
  // not toggled mid-set: every set built for this exercise starts with no pre-filled
  // target, she logs whatever she actually got.
  amrap?: boolean;
  // Time-based exercise (plank, hang…): `reps` then holds SECONDS per set. Everything that
  // multiplies reps (tonnage, e1RM, PR) must skip timed sets — see src/lib/timedExercise.ts.
  timed?: boolean;
  // Free-text reminder left during a session (via the lightbulb button in WorkoutTab),
  // surfaced as a banner above this exercise's card next time it's trained. Cleared
  // manually (dismiss button on the banner), not auto-cleared after being shown once.
  reminderNote?: string;
}

// Cardio fait à la fin d'une séance de muscu, rangé dans la séance (voir src/lib/sessionCardio.ts).
export type SessionMachine = 'Tapis' | 'Escaliers' | 'Rameur' | 'Vélo' | 'Elliptique' | 'Autre';
export interface SessionCardio {
  id: string;
  machine: SessionMachine;
  customLabel?: string; // seulement pour « Autre »
  durationMinutes: number;
  distanceKm?: number;
  level?: number;
  // Séance en cours seulement (retirés à l'enregistrement).
  done?: boolean;
  startedAt?: number; // chrono lancé, en ms
}

export interface WorkoutType {
  id: string;
  name: string;
  color: string;
  exercises: Exercise[];
  hidden?: boolean;
  programId?: string; // multi-program grouping; migrated on load if absent
  // Cardio proposé à la fin de chaque séance de ce type. Absent = rien à proposer.
  cardio?: SessionCardio[];
}

// A training program groups workout types together so switching program shows only
// its own list of sessions. Sessions (history) are never filtered by program — they
// stay visible across programs so the history is always intact.
export interface Program {
  id: string;
  name: string;
  startedAt?: string; // YYYY-MM-DD ; absent : déduit des séances (src/lib/programReview.ts)
  endedAt?: string;
}

export interface SetLog {
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  reps: number;
  weight: number;
  completed: boolean;
  supersetGroupId?: string;
  supersetRole?: 'A' | 'B';
  dropSetStage?: number; // 1, 2, ... — present only on auto-generated drop-set rows, cascading below their anchor set
  timed?: boolean; // copied from Exercise.timed: `reps` is seconds held
  // Séance en cours seulement (retirés à l'enregistrement) : saisi à la main, plus recalculé.
  manualWeight?: boolean;
  manualReps?: boolean;
  trueMax?: boolean; // confirmé comme vrai 1RM : entre dans l'historique à l'enregistrement de la séance
  amrap?: boolean; // "as many reps as possible" — no pre-filled target, she logs whatever she actually got
  // Fields below are only ever set by the "Tester un 1RM" ramp (see src/lib/oneRepMaxTest.ts)
  // — a dedicated PR-testing flow, distinct from the normal per-exercise RPE
  // (SessionLog.exerciseDifficulty) which is a single session-wide value per exercise, not
  // per set. Absent on every other set in the app.
  rpe?: number; // 1-10, self-reported effort on THIS set: ramp stages, Force sets, or the heaviest set of an exercise (src/lib/effort.ts)
  failed?: boolean; // explicit miss on a max attempt — distinct from `completed` (not done yet)
  // Planned reps, frozen when the set is marked failed: its logged `reps` must stay strictly
  // below this (see src/lib/missedReps.ts). Absent on sets that never failed, and on misses
  // logged before this field existed.
  targetReps?: number;
  // Marks a set as belonging to a 1RM-test ramp rather than the exercise's normal
  // prescribed sets — excluded from the 5/3/1 week/cycle advance in WorkoutTab's
  // handleSummaryComplete: testing a max doesn't count as doing the movement's week.
  isTestMax?: boolean;
  // A warm-up ramp-up set (see "+ Échauffement" in WorkoutTab, only offered for 531/Cluster/
  // EMOM exercises) — pre-filled from a % of the exercise's working weight, displayed above
  // the working sets in a muted style. Excluded from each method's own structural
  // set-slicing/indexing (liveSets filters in WorkoutTab) AND from tonnage/e1RM/PR/graph
  // computations everywhere they're derived (ExerciseHistory, StatsTab, SessionDetailView,
  // SessionSummary, deload.ts) — a ramp-up rep isn't real training volume and shouldn't
  // out-PR a genuine top set. Still shown (badged) in the raw per-set history list.
  isWarmup?: boolean;
  // Snapshot of Exercise.equipment/unilateral AT THE TIME this set was logged (stamped from
  // the template when the set is created in WorkoutTab) — the source of truth for variant
  // grouping in ExerciseHistory (src/lib/exerciseNormalize.ts's resolveSetVariant), not the
  // exercise's CURRENT template value, so history stays accurate even if she later changes
  // the template's default (e.g. switched from dumbbells to barbell going forward) and is
  // editable retroactively per past session without touching any other session's sets.
  // Absent on sets logged before this field existed — resolveSetVariant falls back to
  // parsing the exercise name text (splitEquipmentVariant) in that case.
  equipment?: ExerciseEquipment;
  unilateral?: boolean;
  // Fait sur une autre machine que d'habitude (src/lib/otherMachine.ts) : gardé dans la séance et
  // l'historique, hors record, courbe, conseil et comparaisons. Absent = la machine habituelle ; false = pareil,
  // mais elle l'a confirmé (« Non, la même », ou trié dans les réglages) : on ne redemande plus.
  otherMachine?: boolean;
  // Mis à part parce que la machine habituelle a changé : le même repère pour toute l'ancienne
  // période, pour la remettre d'un bloc si elle redevient l'habituelle.
  otherMachineGroup?: string;
  /** Réglages > Trier mes anciennes séances : « Je ne sais plus » le matériel. On ne le redemande pas. */
  equipmentUnknown?: boolean;
  // Set live (WorkoutTab's "charge basse" banner, src/lib/loadAnomaly.ts) when this set's
  // e1RM comes in notably below her recent baseline on the same equipment variant, or
  // retroactively (ExerciseHistory's HistoryList) on an already-saved session. Purely
  // informational — never changes tonnage/e1RM/PR math, only tells StatsTab/ExerciseHistory
  // to render this point's chart dot/segment differently so it doesn't read as a genuine
  // regression. Tapping "Non, c'est normal" resolves the banner without setting this field.
  lowLoadFlag?: LowLoadFlag;
  // Méthode réellement suivie pour cette série, figée à l'enregistrement de la séance : 'none'
  // quand l'exercice a été passé en « Normal » pour la séance, même si ses Réglages disent
  // EMOM ou Cluster. Absent sur les séances enregistrées avant ce champ : on retombe alors sur
  // la méthode des Réglages (src/lib/setMethod.ts).
  methodUsed?: ExerciseMethod['type'] | 'none';
}

export type LowLoadReason = 'equipment' | 'fatigue' | 'injury';

export interface LowLoadFlag {
  reason: LowLoadReason;
  note?: string;
}

/** De « À plat » (1) à « Au top » (5). */
export type Feeling = 1 | 2 | 3 | 4 | 5;
export type FeelingReason = 'recuperation' | 'douleur' | 'moral' | 'contretemps' | 'conditions';

// Ce qui était prévu au démarrage d'une séance, pour un exercice (voir sessionPlan.ts).
// `reps` : une entrée par série de travail ; null = pas de cible (AMRAP, au temps).
export interface PlannedExercise {
  exerciseId: string;
  name: string;
  reps: (number | null)[];
}

export interface SessionLog {
  id: string;
  date: string; // YYYY-MM-DD
  workoutTypeId: string;
  workoutTypeName: string;
  programId?: string;
  programName?: string; // snapshot at log time, mirrors workoutTypeName's pattern
  sets: SetLog[];
  // Cardio de fin de séance ; `duration` le comprend. Absent = pas de cardio.
  cardio?: SessionCardio[];
  startTime: number;
  endTime?: number;
  duration?: number; // minutes
  // Ancienne note de séance (1-10) : plus saisie depuis la « forme » ci-dessous, mais gardée
  // et affichée telle quelle sur les séances qui l'ont.
  difficulty?: number;
  // Forme du jour et ce qui l'explique (voir src/lib/feeling.ts). Absents quand elle n'a
  // pas répondu : rien n'est prérempli.
  feeling?: Feeling;
  feelingReasons?: FeelingReason[];
  // Per-exercise RPE (1-10), filled live during the session (WorkoutTab), keyed by
  // exerciseId — distinct from `difficulty` above, which is a single session-wide value.
  // Optional/sparse: only exercises she actually rated are present.
  exerciseDifficulty?: Record<string, number>;
  notes?: string;
  // Partage entre amis : texte que les amis lisent (la note reste pour soi).
  friendCaption?: string;
  // Set at save time when this session's workoutTypeId was still pending in an active
  // deload (see src/lib/deload.ts) — surfaces the orange "Deload" highlight in Calendrier
  // for this specific day, independently of whatever deload state is active *now*.
  isDeload?: boolean;
  // Photo du prévu au démarrage. Absente des séances d'avant : jamais reconstituée.
  plan?: PlannedExercise[];
  // Réglages d'une méthode (Training Max, cycle, semaine…) saisis en corrigeant cette séance
  // après coup, par exercice. Purement informatif : ne touche jamais au programme actuel.
  methodSettings?: Record<string, ExerciseMethod>;
}

// Snapshot of an in-progress (not yet saved) session, written continuously while she's
// mid-workout (see WorkoutTab's draft-persistence effect) so nothing is lost if the app
// is closed before the final "Enregistrer" tap on the end-of-session recap — the whole
// point being that reaching the recap already means the work is safe, not "safe once she
// remembers to tap Enregistrer." Cleared the moment the real SessionLog is saved
// (handleSummaryComplete) or she explicitly abandons the session. Never itself a real
// session: Calendrier/Stats/history all read AppData.sessions, never this field.
export interface DraftSession {
  /** Commencée allégée par un deload : le reste même si on passe en mode Simple avant la fin. */
  lightened?: boolean;
  workoutTypeId: string;
  sets: SetLog[];
  startTime: number;
  selectedDate?: string;
  selectedWeeks?: Record<string, number>;
  exerciseDifficulty?: Record<string, number>;
  plan?: PlannedExercise[];
  cardio?: SessionCardio[];
  /** Choix faits pour cette séance seulement (Cluster, EMOM, Normal ; matériel, unilatéral), par exercice. */
  methodOverrides?: Record<string, 'default' | 'none' | 'cluster' | 'emom'>;
  tagOverrides?: Record<string, { equipment?: ExerciseEquipment; unilateral?: boolean }>;
  /** « Autre machine » (true) ou « Non, même machine » (false), répondu pour cette séance, par exercice. */
  machineChoices?: Record<string, boolean>;
  /** Vrais 1RM confirmés dont les séries ont été remplacées depuis (nouveau test, test annulé). */
  trueMaxes?: { exerciseName: string; weight: number }[];
}

// @deprecated legacy global 5/3/1 config, replaced by Exercise.method. Kept only so
// storage.ts can migrate old data on load — nothing else reads this anymore.
export interface FiveThreeOneConfig {
  trainingMax: number;
  currentCycle: number;
  currentWeek: number; // 1-4
  startDate: string;
}

export interface BodyWeightLog {
  date: string;
  weight: number;
}

// Cardio/endurance activities (course, natation, ...) don't fit the sets×reps model at
// all, so they're logged as their own kind of entry rather than shoehorned into
// SessionLog/Exercise — a simple after-the-fact log, not an interactive in-session
// tracker like WorkoutTab. Distance is optional (some sessions are duration-only, e.g.
// swimming without a tracked distance); pace is derived at display time, never stored.
export type CardioActivityType = 'Course à pied' | 'Natation' | 'Vélo' | 'Hyrox' | 'Autre';

export interface CardioSession {
  id: string;
  date: string; // YYYY-MM-DD
  activityType: CardioActivityType;
  customActivityLabel?: string; // only when activityType === 'Autre'
  durationMinutes: number;
  distanceKm?: number;
  difficulty?: number; // ancienne note /10, comme SessionLog.difficulty
  feeling?: Feeling;
  feelingReasons?: FeelingReason[];
  notes?: string;
  // Comme SessionLog.friendCaption : lu par les amis, alors que `notes` reste pour soi.
  friendCaption?: string;
  // Course arrivée de la montre (src/lib/garmin.ts) : jamais montrée aux amis, fréquence cardiaque comprise.
  source?: 'garmin';
  avgHr?: number;
  maxHr?: number;
}

// A session picked ahead of time on a future calendar day, purely for visibility — no
// sets/weights, just a marker. Auto-removed the day after its date passes regardless of
// whether it was actually done (see pruneExpiredPlannedSessions in storage.ts), and removed
// immediately once the matching session is logged (see WorkoutTab's handleSummaryComplete).
export interface PlannedSession {
  id: string;
  date: string; // YYYY-MM-DD, always a future date at creation time
  workoutTypeId: string;
  // Purely indicative: this planned day is a "test 1RM" day rather than a normal session.
  // Never auto-triggers anything in WorkoutTab, just a calendar reminder + a banner.
  testMaxMode?: boolean;
  // Cardio prévu (workoutTypeId vaut alors ''). Durée et distance sont des objectifs facultatifs.
  cardio?: { activityType: CardioActivityType; durationMinutes?: number; distanceKm?: number };
}

// A tested (not estimated) 1RM — a single rep actually performed at RPE 9-10, either
// confirmed live from a logged set (see the "1RM ?" button in WorkoutTab) or entered
// manually from ExerciseHistory. Kept as its own timestamped history (not a single current
// value) so it can be tracked alongside the estimated 1RM over time. `weight` is the
// effective absolute load at that rep (bodyweight-adjusted for tractions/dips lestés — see
// computeEffectiveLoadAtOneRep in tonnage.ts), never a delta.
export interface TrueOneRepMax {
  id: string;
  date: string; // YYYY-MM-DD
  exerciseName: string; // the base movement name, e.g. 'Squat', 'Tractions lestées'
  weight: number;
}

export type Gender = 'F' | 'H';

// Deload week recommendation (see src/lib/deload.ts for the detection/application logic).
// Tracked globally (not per-program): one recommendation/active deload at a time.
export type DeloadType = 'charges' | 'volume' | 'both';
export type DeloadIntensity = 'light' | 'medium';

export interface DeloadState {
  // Present while a deload is in progress: the workout types it applies to haven't all
  // been completed once yet. Cleared automatically (and lastDeloadCompletedAt stamped)
  // once pendingWorkoutTypeIds empties out — no user action needed.
  active?: {
    type: DeloadType;
    intensity: DeloadIntensity;
    pendingWorkoutTypeIds: string[]; // snapshot of activeTypes ids at acceptance; shrinks as each is completed once
    acceptedAt: string; // ISO date
    // Dernier jour du deload (14 jours au plus). Absent des anciens deloads : même limite,
    // calculée depuis acceptedAt (voir deloadEnd dans deload.ts).
    expiresAt?: string; // ISO date, inclusive
  };
  lastDeloadCompletedAt?: string; // ISO date — le compteur de semaines repart après cette date (deload fait, ou « Pas besoin »)
  dismissedUntil?: string; // ISO date — « Dans une semaine » ou deload arrêté : plus de proposition avant cette date
}

export interface AppData {
  workoutTypes: WorkoutType[];
  sessions: SessionLog[];
  weeklyGoal: number;
  // Objectifs successifs (voir lib/goalHistory.ts) ; absent = l'objectif n'a jamais changé.
  weeklyGoalHistory?: { from: string; goal: number }[];
  setupComplete: boolean;
  restDuration: number; // seconds
  forceRestDuration?: number; // repos des 6 mouvements de force ; absent = 2 min 30
  bodyWeightLogs: BodyWeightLog[];
  programs?: Program[]; // multi-program support; migrated on load if absent
  activeProgramId?: string | null;
  rpeLevel?: 'none' | 'best' | 'force' | 'all'; // absent : selon le mode (src/lib/rpeLevel.ts)
  // Optional profile used only for the "Record de France" / niveau-percentile comparison
  // (src/lib/strengthStandards.ts) — genuinely optional, no default/migration needed since
  // every reader already guards on their presence.
  gender?: Gender | null; // null = retiré exprès (voir keepChoices.ts)
  // Separate from workoutTypes/sessions on purpose — cardio isn't counted in
  // `weeklyGoal`/`sessions`'s strength stats, it has its own goal + tracking.
  cardioSessions?: CardioSession[];
  // Courses de la montre : à partir de quel jour les prendre, et celles déjà traitées (une course supprimée ne revient pas).
  garmin?: { since: string; seen: string[] };
  cardioWeeklyGoal?: number;
  // Sessions picked ahead of time on a future calendar day, for visibility only — see
  // PlannedSession above.
  plannedSessions?: PlannedSession[];
  // Vrai : mes amis ne voient pas mes séances prévues. Absent = ils voient le jour et le type (muscu ou cardio), rien d'autre.
  hidePlanned?: boolean;
  // Tested 1RM history for the 5 standard lifts — see TrueOneRepMax above.
  trueOneRepMaxes?: TrueOneRepMax[];
  // Movements shown in the Stats "Records Force" section — a subset of
  // FORCE_ELIGIBLE_MOVEMENTS (strengthStandards.ts) plus any custom name added via "Autre"
  // in Réglages. Purely a display selection, unrelated to isForceFocusExercise (which gates
  // the in-session "Jour de test"/"1RM ?" unconditionally on the 6 eligible movements).
  forceExercises?: string[];
  // One-time acknowledgement for the "choisis tes exercices en Force" nudge on the Séance
  // tab (see migrateForceExerciseAcknowledgement in storage.ts) — true for anyone new since
  // forceExercises shipped (nothing to migrate for them), false for pre-existing users so
  // the nudge shows exactly once, on their next open.
  forceExerciseSelectionAcknowledged?: boolean;
  // @deprecated legacy fields — migrated into a per-exercise `method` on load (see
  // src/lib/storage.ts). New AppData never sets these; only present on old stored JSON.
  fiveThreeOne?: FiveThreeOneConfig;
  squatSessionId?: string | null;
  // One-time migration marker: RPE moved from a 1-5 scale to 1-10 (see migrateRpeScale
  // in src/lib/storage.ts). A doubled value is indistinguishable in shape from one
  // already on /10, so this flag is the only way to make the migration idempotent.
  rpeScaleV2?: boolean;
  // Mode d'utilisation choisi à l'accueil (src/lib/experienceMode.ts). Absent = « complete »,
  // donc rien à migrer pour les comptes existants.
  experienceMode?: 'simple' | 'complete';
  // Icône de profil choisie dans la banque de src/lib/profileIcons.ts (à la place de l'initiale).
  // Absent ou vide = l'initiale (vide = choisie exprès, voir keepChoices.ts) ; un id inconnu est ignoré à l'affichage, donc rien à migrer.
  profileIcon?: string;
  // Couleur de l'initiale quand aucune icône n'est choisie (ids de PROFILE_COLORS). Absent = blanc.
  profileColor?: string;
  // Épingles du profil, chrono automatique, coin du chrono : absents = ceux du téléphone, sinon ceux de départ.
  profilePins?: string[];
  autoRest?: boolean;
  timerCorner?: Corner;
  // Méthodes (5/3/1, Cluster, EMOM) retirées des exercices au passage en Simple, par id d'exercice :
  // repasser en Complet les remet (src/lib/experienceMode.ts). Absent = rien à restaurer.
  methodsBackup?: Record<string, ExerciseMethod>;
  // Muscles choisis à la main pour les noms d'exercices inconnus (src/lib/muscles.ts), par nom
  // sans accents ni majuscules. p = principaux, s = secondaires ; les deux vides = aucun muscle.
  muscleChoices?: Record<string, { p: string[]; s: string[] }>;
  // But choisi par muscle (src/lib/muscles.ts, MUSCLE_GOALS). Absent = Progresser, donc rien à migrer.
  muscleGoals?: Record<string, string>;
  deload?: DeloadState;
  // "Plus tard" on the bodyweight-update reminder (src/lib/bodyweightReminder.ts) — an
  // ISO date; the reminder stays hidden until this date passes, even if the monthly
  // interval since the last log has already elapsed.
  bodyweightReminderSnoozedUntil?: string;
  // See DraftSession above — undefined whenever no session is currently in progress.
  draftSession?: DraftSession;
}

export const WORKOUT_COLORS = [
  '189 94% 55%',  // cyan-turquoise (= --accent-blue / --ring)
  '262 83% 66%',  // violet (= --accent-purple)
  '322 100% 60%', // magenta (= --primary)
  '38 92% 52%',   // amber (= --warning)
  '221 83% 63%',  // blue (distinct from cyan and violet)
  '145 85% 50%',  // green (= --success)
  '356 88% 58%',  // red (= --destructive)
  '88 85% 55%',   // lime
];

export const DEFAULT_APP_DATA: AppData = {
  workoutTypes: [],
  sessions: [],
  weeklyGoal: 4,
  setupComplete: false,
  restDuration: 90,
  bodyWeightLogs: [],
  programs: [],
  activeProgramId: null,
  cardioSessions: [],
  cardioWeeklyGoal: 2,
  plannedSessions: [],
  trueOneRepMaxes: [],
  forceExercises: [],
};

// `SessionLog.programName` is a snapshot frozen at log time (survives a deleted/renamed
// workoutType). But day to day, she wants Stats/Calendar/session badges to reflect
// wherever that workout type is assigned RIGHT NOW — reassigning or renaming a program
// should immediately show up on old sessions too, not just new ones. Falls back to the
// frozen snapshot only when the live chain is broken (workoutType or program deleted).
export function resolveProgramName(
  session: { workoutTypeId: string; programName?: string },
  data: Pick<AppData, 'workoutTypes' | 'programs'>
): string | undefined {
  const workoutType = data.workoutTypes.find(t => t.id === session.workoutTypeId);
  if (workoutType?.programId) {
    const program = (data.programs || []).find(p => p.id === workoutType.programId);
    if (program) return program.name;
  }
  return session.programName;
}

export function calculate1RM(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0;
  if (reps === 1) return weight; // une répétition : la charge soulevée, rien à estimer
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}
