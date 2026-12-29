import { todayIso as localToday } from '@/lib/today';
import { trackUsage } from '@/lib/usageLog';
import DurationWheels from './DurationWheels';
import { currentChannel } from '@/lib/appChannel';
import { readAppVersion } from '@/lib/appVersion';
import { useState, useEffect, useCallback, useMemo, useRef, Fragment, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { comparisonKey } from '@/lib/statsPage';
import { AppData, WorkoutType, SetLog, SessionLog, FiveThreeOneMethod, ClusterMethod, EMOMMethod, ExerciseMethod, Exercise, CardioSession, CardioActivityType, PlannedSession, EQUIPMENT_LABELS, ExerciseEquipment, DraftSession, PlannedExercise, SessionCardio } from '@/lib/types';
import { buildSessionPlan, replanExercise } from '@/lib/sessionPlan';
import { getWeekSets, advanceFiveThreeOne, isFiveThreeOneDone, fiveThreeOneMovementKey } from '@/lib/531';
import { getClusterConfig, getMiniSeriesWeight } from '@/lib/cluster';
import { getEmomConfig, getEmomWeight } from '@/lib/emom';
import { buildExerciseBlocks } from '@/lib/superset';
import { pastUnilateral } from '@/lib/sortMachines';
import { becomesUsual, lastOnOtherMachine, machineCanDiffer, machineNoun, makeUsual, restoreMarks, sameMachineKind, unusualLoad, type UnusualLoad, asUnilateral, backFromApart, sideGuess } from '@/lib/otherMachine';
import { suggestLoad } from '@/lib/suggestion';
import { dropFrom, DropRule, historyWeight, lastPerformance, propagateEdit, refreshDrops, reweightExercise, setToCopy, withWarmups } from '@/lib/prefill';
import { isBodyweightOptionalExercise, bodyweightTonnageFraction, otherMachineLabel, splitEquipmentVariant, resolveSetVariant, detectEquipmentFromName, detectUnilateralFromName, formatWeightDisplay } from '@/lib/exerciseNormalize';
import { getDropSetConfig } from '@/lib/dropset';
import { cardioHasPace, cardioAsksDistance } from '@/lib/cardio';
import { isForceFocusExercise, ratesEachSet } from '@/lib/strengthStandards';
import { isSimpleMode } from '@/lib/experienceMode';
import { computeEffectiveLoadAtOneRep, latestBodyWeightLog, resolveBodyWeightAtDate, trueOneRepMaxDisplayWeight } from '@/lib/tonnage';
import { estimateTrainingMax, suggestTrainingMaxesAfterSession, failedLastTimeToo, movementKeyOf } from '@/lib/trainingMax';
import { clearMissed, isAllowedReps, markMissed } from '@/lib/missedReps';
import { nextPosition, nextSetOf } from '@/lib/nextSet';
import { compareEffort, findPreviousEffort, topSet, formatRpe } from '@/lib/effort';
import { RPE_TONE_COLOR, rpeTone } from '@/lib/exerciseProgress';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PopoverAnchor } from '@radix-ui/react-popover';
import EffortPicker, { effortFrame } from './EffortPicker';
import FeelingPicker from './FeelingPicker';
import { FeelingRecord, PAIN_THRESHOLD, countRecentPain, describeFeeling } from '@/lib/feeling';
import RpeSlider from './RpeSlider';
import { getRpeLevel, ratesSetsFor } from '@/lib/rpeLevel';
import { RAMP_STAGES, FALLBACK_SET_NUMBER, generateRampPlan, generateAssistedRampPlan, generateHeavierStage, generateFallbackStage, getOuvertureGuidance, getFailureGuidance } from '@/lib/oneRepMaxTest';
import { roundWeightSmart } from '@/lib/weightRounding';
import { shouldShowBodyweightReminder, buildBodyweightReminderSnoozePatch } from '@/lib/bodyweightReminder';
import { suggestEquipment } from '@/lib/equipment';
import { SMITH_HINT, showSmithHint } from '@/lib/smithHint';
import { getWarmupPercentages, applyBarbellFirstStage, getRecommendedWarmupCount } from '@/lib/warmup';
import {
  consumeDeloadOnSessionSave, reconcileExpiredDeload, getDeloadTargetWorkoutTypes, applyDeloadToWeight, applyDeloadToTrainingMax,
  getDeloadSetCount, shouldReduceSets, getActiveDeload,
} from '@/lib/deload';
import DeloadCard from './DeloadCard';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import RestTimer, { RestTimerHandle } from './RestTimer';
import EmomTimer, { type EmomParked } from './EmomTimer';
import { cancelBeep } from '@/lib/beep';
import ExerciseHistory from './ExerciseHistory';
import SessionSummary from './SessionSummary';
import SessionCardioCard from './SessionCardioCard';
import SessionCardioSheet from './SessionCardioSheet';
import SessionCardioTimer from './SessionCardioTimer';
import { cardioPhrase, finishCardio, fromTemplate, isInTemplate, keepInTemplate, lastSameMachine, savedCardio } from '@/lib/sessionCardio';
import { sessionsBefore } from '@/lib/sessionOrder';
import { FREE_SESSION, freeFinishBlock, freeSetsToSave, isFreeSession, UNNAMED_EXERCISE } from '@/lib/freeSession';
import { ExerciseTags, FreeHistory, freeHistory } from '@/lib/freeHistory';
import FreeExerciseName from './FreeExerciseName';
import CardioSummary from './CardioSummary';
import { isEmptyReading } from '@/lib/activityCapture';
import { readCaptureImage } from '@/lib/captureOcr';
import SettingsPanel from './SettingsPanel';
import { Check, ClipboardList, ChevronRight, ArrowLeft, ArrowRight, Settings, History, Plus, Trash2, ChevronDown, Timer, Pencil, TrendingDown, Activity, Footprints, Waves, Bike, Lightbulb, Gauge, X, Dumbbell, Repeat, StickyNote, Link2, Unlink2, Flame, Sparkles, ImageUp, Loader2, SlidersHorizontal } from 'lucide-react';
import { SortableList, DragHandle } from './SortableBlock';
import CardChip from './CardChip';
import EquipmentRow, { EquipmentChoices } from './EquipmentPicker';
import SwitchRow from './SwitchRow';
import NoteDialog from './NoteDialog';
import SetDots from './SetDots';
import DeloadBadge from './DeloadBadge';
import { parseDecimalInput, sanitizeDecimalInput } from '@/lib/decimalInput';
import { announceSessionStart, setSessionInProgress } from '@/lib/migration';
import CheckPulse, { Pulse } from './CheckPulse';
import SavedCheckOverlay from './SavedCheckOverlay';
import { sessionWink } from '@/lib/wink';
import SessionHomeList from './SessionHomeList';
import SwipeBackScreen from './SwipeBackScreen';
import UndoToast from './UndoToast';
import LeaveConfirmDialog from './LeaveConfirmDialog';
import RememberedScreen from './RememberedScreen';
import ExerciseMenu, { ExerciseMenuAction } from './ExerciseMenu';
import ExerciseRow from './ExerciseRow';
import SessionDock, { DockStepper } from './SessionDock';
import SessionMenu from './SessionMenu';
import type { Corner } from '@/lib/timerCorner';
import { cascadeOf, loadAutoRest, saveAutoRest, stepField, weightStepOf } from '@/lib/sessionDock';
import PlateCalculator, { PlateTarget } from './PlateCalculator';
import { repsUnit } from '@/lib/timedExercise';
import { sessionMuscles } from '@/lib/muscles';


// Superset : un filet sépare les colonnes des deux exercices, sans décaler les chiffres.
const SECOND_COLUMN = 'border-l border-border pl-[3px]';
// Poids × reps, puis 44 px pour l'unité ou la poubelle : un drop s'aligne sous sa série.
const SUPERSET_ROW = 'grid grid-cols-[minmax(0,3.125rem)_0.5rem_minmax(0,2.5rem)_2.75rem] items-center justify-center gap-0.5';

interface WorkoutTabProps {
  data: AppData;
  onSaveSession: (session: SessionLog) => void;
  onUpdateData: (partial: Partial<AppData>) => void;
  selectedDate?: string | null;
  onClearSelectedDate?: () => void;
  // Séance prévue à lancer tout de suite (bouton « Démarrer » du Calendrier).
  startRequest?: PlannedSession | null;
  // Reports the live session's completed-sets fraction (0-1), or null when no session is
  // in progress — lets BottomTabBar show a progress strip even while she's on another tab.
  onProgressChange?: (progress: number | null) => void;
  // Version d'essai avec l'onglet Moi : l'engrenage devient « Programme » et n'ouvre que le programme.
  settingsSplit?: boolean;
}

type Mode = 'select' | 'recap' | 'summary' | 'settings' | 'history' | 'cardio' | 'testMaxSetup';

// Version affichée : voir src/lib/appVersion.ts. En production elle est dans Réglages > Avancé > Mise à jour.
const APP_VERSION = currentChannel() === 'dev' ? readAppVersion('dev') : '';

export const CARDIO_ACTIVITY_TYPES: { type: CardioActivityType; icon: typeof Footprints }[] = [
  { type: 'Course à pied', icon: Footprints },
  { type: 'Natation', icon: Waves },
  { type: 'Vélo', icon: Bike },
  { type: 'Hyrox', icon: Flame },
  { type: 'Autre', icon: Sparkles },
];

// Cluster/EMOM are session-level techniques, not a standing program like 5/3/1: the
// exercise's configured method (from Settings) is just the default for a new session,
// swappable here without touching that default. Never persisted — resets each time the
// select screen is (re)entered.
type MethodOverride = 'default' | 'none' | 'cluster' | 'emom';

const formatRestLabel = (seconds: number): string => {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${mins}m` : `${mins}m${rest.toString().padStart(2, '0')}`;
};

// Generates the SetLog rows for one exercise given whichever method actually applies
// (its configured default, or a live session override) — shared by the initial session
// build and by the in-session method switch, so both stay in sync. `tags` is the
// EFFECTIVE unilatéral/équipement to stamp (session override if any, else the exercise's
// Réglages default) — this is a module-level pure function, so it can't read the
// component's tagOverrides state itself; every caller passes getEffectiveTags(ex).
const buildSetsForExercise = (
  ex: Exercise, method: ExerciseMethod | undefined, lastWeight: number,
  tags: { equipment?: ExerciseEquipment; unilateral?: boolean } = { equipment: ex.equipment, unilateral: ex.unilateral }
): SetLog[] => {
  if (method?.type === '531') {
    const weekSets = getWeekSets(method.trainingMax, method.currentWeek);
    return weekSets.map((s, i) => ({
      exerciseId: ex.id, exerciseName: ex.name, setNumber: i + 1,
      // AMRAP (« 5+ ») : rien de prérempli, elle note ce qu'elle a réellement fait.
      reps: s.reps.includes('+') ? 0 : parseInt(s.reps) || 1, weight: s.weight, completed: false,
      equipment: tags.equipment, unilateral: tags.unilateral,
    }));
  }
  if (method?.type === 'cluster') {
    const { numSeries, miniSeries } = getClusterConfig(method);
    const result: SetLog[] = [];
    let i = 0;
    for (let s = 0; s < numSeries; s++) {
      miniSeries.forEach(m => {
        result.push({
          exerciseId: ex.id, exerciseName: ex.name, setNumber: ++i,
          reps: m.reps, weight: getMiniSeriesWeight(method.trainingMax, m.percentage), completed: false,
          equipment: tags.equipment, unilateral: tags.unilateral,
        });
      });
    }
    return result;
  }
  if (method?.type === 'emom') {
    const { durationMinutes, repsPerMinute, percentage } = getEmomConfig(method);
    const weight = getEmomWeight(method.trainingMax, percentage);
    const result: SetLog[] = [];
    for (let i = 0; i < durationMinutes; i++) {
      result.push({
        exerciseId: ex.id, exerciseName: ex.name, setNumber: i + 1, reps: repsPerMinute, weight, completed: false,
        equipment: tags.equipment, unilateral: tags.unilateral,
      });
    }
    return result;
  }
  const result: SetLog[] = [];
  for (let i = 0; i < ex.sets; i++) {
    result.push({
      exerciseId: ex.id, exerciseName: ex.name, setNumber: i + 1,
      reps: ex.amrap ? 0 : ex.reps, weight: lastWeight, completed: false,
      amrap: ex.amrap || undefined,
      timed: ex.timed || undefined,
      equipment: tags.equipment, unilateral: tags.unilateral,
    });
  }
  return result;
};

const METHOD_LABELS: Record<'cluster' | 'emom' | 'none', string> = { cluster: 'Cluster', emom: 'EMOM', none: 'Normal' };

// Isolated component so its once-a-second tick only re-renders this badge, not the
// whole (very dense — see CLAUDE.md) WorkoutTab tree it used to live in via a `nowTick`
// state on the parent. That drove a full re-render of the entire recap screen every
// second for the whole session, stacking with RestTimer's own independent 1s interval
// (unsynchronized) and occasionally stalling the main thread long enough for RestTimer's
// wall-clock tick to skip straight from displaying "2" to auto-reset without ever
// showing "1"/"0".
const SessionElapsedBadge = ({ startTime }: { startTime: number }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - startTime) / 1000));
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');
  return (
    <span className="ml-auto text-sm font-mono font-semibold text-foreground tabular-nums bg-secondary px-2.5 py-1 rounded-lg">
      {mm}:{ss}
    </span>
  );
};

const WorkoutTab = ({ data, onSaveSession, onUpdateData, selectedDate: calendarDate, onClearSelectedDate, onProgressChange, startRequest, settingsSplit }: WorkoutTabProps) => {
  const [mode, setMode] = useState<Mode>('select');
  const [settingsOnly, setSettingsOnly] = useState<'program' | undefined>();
  const [selectedType, setSelectedType] = useState<WorkoutType | null>(null);
  // Séance reprise : son jour à elle (null = aujourd'hui), pas celui choisi dans le Calendrier depuis.
  const [resumedDate, setResumedDate] = useState<string | null | undefined>();
  const selectedDate = resumedDate !== undefined ? resumedDate : calendarDate;
  // Démarrer alors qu'une séance est en cours la supprimerait : on demande d'abord.
  const [pendingStart, setPendingStart] = useState<(() => void) | null>(null);
  const [sets, setSets] = useState<SetLog[]>([]);
  const [startTime, setStartTime] = useState(Date.now());
  // Commencée allégée par un deload (voir savingDeload).
  const [lightened, setLightened] = useState(false);
  const [selectedWeeks, setSelectedWeeks] = useState<Record<string, number>>({});
  // Séance libre (voir lib/freeSession.ts) : hors programme, exercices ajoutés un par un.
  const free = selectedType?.id === FREE_SESSION.id;
  const [repsMissing, setRepsMissing] = useState<number | null>(null);
  // Pour un jour passé, seulement les séances d'avant ce jour, comme le récap.
  const freeSource = useMemo(
    () => (selectedDate ? sessionsBefore(data.sessions, { id: '', date: selectedDate, startTime: Number.MAX_SAFE_INTEGER }) : data.sessions),
    [data.sessions, selectedDate],
  );
  const freeCache = useMemo(() => new Map<string, FreeHistory | undefined>(), [freeSource, data.workoutTypes]); // eslint-disable-line react-hooks/exhaustive-deps
  /** La dernière fois de cet exercice, charges allégées pendant une semaine de deload. */
  const freeLast = (tags: ExerciseTags, asDone = false): FreeHistory | undefined => {
    const key = `${tags.exerciseName}|${tags.equipment ?? ''}|${tags.unilateral ?? ''}`;
    if (!freeCache.has(key)) freeCache.set(key, freeHistory(freeSource, data.workoutTypes, tags));
    const last = freeCache.get(key);
    const deload = getActiveDeload(data);
    // Charges venant d'un deload : déjà allégées, on ne les allège pas une deuxième fois.
    if (asDone || !last || !deload || deload.type === 'volume' || last.deload) return last;
    return { ...last, weights: last.weights.map(w => applyDeloadToWeight(w, deload.type, deload.intensity)) };
  };
  // Photo du prévu, prise au démarrage (voir lib/sessionPlan.ts).
  const [sessionPlan, setSessionPlan] = useState<PlannedExercise[] | undefined>();
  // Cardio de fin de séance (voir lib/sessionCardio.ts) : ce qui est proposé, en cours ou fait.
  const [sessionCardio, setSessionCardio] = useState<SessionCardio[]>([]);
  const [cardioSheet, setCardioSheet] = useState<'new' | SessionCardio | null>(null);
  const [askCardioDone, setAskCardioDone] = useState(false);
  // Raw text of a weight field while she's actively typing it (keyed by set index),
  // decoupled from the committed numeric sets[i].weight. Without this, a controlled
  // <input value={sets[i].weight}> gets reformatted back to a bare number on every
  // keystroke — "90," parses fine to 90 and re-renders as "90", silently deleting the
  // decimal separator before she can type the digits after it. Cleared on blur so the
  // field falls back to displaying the canonical committed number once she's done.
  const editStartRef = useRef<Record<string, number>>({});
  // Sans historique, la charge reste vide plutôt qu'un 0 inventé (0 reste affiché au poids du corps).
  const shownWeight = (set: SetLog) =>
    set.weight === 0 && !set.completed && !isBodyweightOptionalExercise(set.exerciseName) && !(free ? freeLast(set) : selectedType && lastPerformance(data.sessions, selectedType.id, set.exerciseName)) ? '' : set.weight;
  const [weightDraft, setWeightDraft] = useState<Record<number, string>>({});
  // Same pattern as weightDraft, for reps fields — without it, backspacing a reps digit
  // down to empty gets silently reverted back to the last committed number on the very
  // next re-render (the session timer alone re-renders every second), which read as
  // "I have to select-all instead of just deleting" since a plain backspace never stuck.
  const [repsDraft, setRepsDraft] = useState<Record<number, string>>({});
  const [pendingSession, setPendingSession] = useState<SessionLog | null>(null);
  const [historyExercise, setHistoryExercise] = useState<string | null>(null);
  const [restDuration, setRestDuration] = useState(data.restDuration || 90);
  // Les mouvements de force ont leur propre repos (Lisa, 23/12/2026).
  const [forceRestDuration, setForceRestDuration] = useState(data.forceRestDuration || 150);
  const openIsForce = useRef(false);
  const restSecondsFor = (force: boolean) => (force ? forceRestDuration : restDuration);
  // L'exercice ouvert (les autres sont repliés sur une ligne), et « Série en cours » en bas.
  const [openKey, setOpenKey] = useState<string | null>(null);
  // Baissée au début de chaque séance : on la remonte quand on veut s'en servir.
  const [dockOpen, setDockOpen] = useState(false);
  useEffect(() => { if (mode === 'select') setDockOpen(false); }, [mode]);
  const [autoRest, setAutoRestState] = useState(() => data.autoRest ?? loadAutoRest());
  // Réglage reçu du compte.
  useEffect(() => { if (data.autoRest !== undefined) setAutoRestState(data.autoRest); }, [data.autoRest]);
  const setAutoRest = (on: boolean) => { setAutoRestState(on); saveAutoRest(on); onUpdateData({ autoRest: on }); };
  const saveTimerCorner = useCallback((timerCorner: Corner) => onUpdateData({ timerCorner }), [onUpdateData]);
  const [restSlot, setRestSlot] = useState<HTMLElement | null>(null);
  // Un repos décompte : « Série en cours » l'affiche en grand, avec le RPE de la série faite.
  const [resting, setResting] = useState(false);
  // Le repos a sonné avant que le RPE soit noté : il reste demandé sur la série d'après.
  const [rpeLate, setRpeLate] = useState(false);
  const rpeMissing = useRef(false);
  const onRestChange = useCallback((running: boolean) => { setResting(running); setRpeLate(!running && rpeMissing.current); }, []);
  const [emomSlot, setEmomSlot] = useState<HTMLElement | null>(null);
  // Cluster / EMOM : reps préparées en bas pour la case à venir, avant de la valider.
  const dockActions = useRef<{ run: () => void; miss?: () => void; remove: () => void; add: () => void }>();
  const lastPress = useRef(0);
  const [boxReps, setBoxReps] = useState<{ box: string; reps: number } | null>(null);
  // One-time "choisis tes exercices en Force" nudge (forceExerciseSelectionAcknowledged in
  // types.ts) — captured once at mount so the banner stays visible for this whole app
  // opening even once the effect below marks it acknowledged; the persisted flag never
  // needs to flip back, a real dismiss just hides it locally.
  const [showForceOnboarding] = useState(() => data.forceExerciseSelectionAcknowledged === false);
  const [forceOnboardingDismissed, setForceOnboardingDismissed] = useState(false);
  useEffect(() => {
    if (data.forceExerciseSelectionAcknowledged === false) {
      onUpdateData({ forceExerciseSelectionAcknowledged: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Cochés au départ de chaque séance (voir resetAutoTimers) ; décochables, jamais persistés.
  const [emomAutoCheck, setEmomAutoCheck] = useState(true);
  const resetAutoTimers = () => { setEmomAutoCheck(true); };
  // Mode Simple : on masque RPE, ressenti, méthodes de séance, test 1RM et deload (données gardées).
  const simple = isSimpleMode(data);
  const rpeOff = getRpeLevel(data) === 'none';
  const [methodOverrides, setMethodOverrides] = useState<Record<string, MethodOverride>>({})
  // Session-only unilatéral/équipement override, same pattern as methodOverrides above —
  // Réglages now owns the exercise's PLANNED default (see SettingsPanel's "Options
  // avancées"); this only lets her deviate from it for THIS session (e.g. the rack was
  // taken, she used dumbbells instead) without rewriting that default. Never persisted.
  const [tagOverrides, setTagOverrides] = useState<Record<string, { equipment?: ExerciseEquipment; unilateral?: boolean }>>({});
  const [showAbandonConfirm, setShowAbandonConfirm] = useState(false);
  // Set when switching Cluster/EMOM/Normal would silently wipe a drop set on this
  // exercise — see applyMethodOverride/doApplyMethodOverride.
  const [methodSwitchConfirm, setMethodSwitchConfirm] = useState<{ ex: Exercise; opt: 'cluster' | 'emom' | 'none' } | null>(null);
  const [reminderNoteEditor, setReminderNoteEditor] = useState<{ exerciseId: string; name: string; draft: string } | null>(null);
  // RPE per exercise, filled live during the session (not in the end-of-session recap,
  // which only asks for one session-wide value) — merged into the SessionLog at
  // finishWorkout(). Reset whenever a session starts/ends, same lifecycle as sets/etc.
  const [exerciseDifficulty, setExerciseDifficulty] = useState<Record<string, number>>({});
  // Renaming a regular exercise mid-session (e.g. "Hack squat ou leg press" -> whichever
  // one she actually did today) reuses updateExerciseName below — the card's displayed
  // name already reads live from `sets`, not from the WorkoutType template, so this is
  // session-only by construction, no separate override map needed.
  const [dropSetPickerFor, setDropSetPickerFor] = useState<string | null>(null);
  const [renamingExerciseId, setRenamingExerciseId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  // Which exercise's "après quelle série ?" drop-set picker is currently open — a drop
  // set can cascade from ANY regular series, not just the last one, so tapping "Drop
  // set" opens a small chip picker instead of assuming a fixed anchor.
  // Which exercise's "lier en superset" picker is open — an explicit button + list
  // (tap the exercise to link, from the OTHER standalone exercises in this session)
  // instead of the drag-to-link gesture this replaced, which she found unintuitive.
  // Quick weight entry inline in the bodyweight-reminder banner (select mode) — see
  // src/lib/bodyweightReminder.ts for the ~monthly trigger/snooze logic.
  const [bodyweightDraft, setBodyweightDraft] = useState('');
  const [bodyweightEdited, setBodyweightEdited] = useState(false);
  const [showSavedCheck, setShowSavedCheck] = useState(false);
  const [savedDetail, setSavedDetail] = useState('');
  const [savedWink, setSavedWink] = useState<string>();
  // « Autre machine » (true) ou « Non, même machine » (false), répondu pour cette séance ; sans réponse,
  // c'est l'écart de charge qui décide (lib/otherMachine.ts).
  const [machineChoices, setMachineChoices] = useState<Record<string, boolean>>({});
  // Which exercise's unilatéral/équipement popover is open — see tagOverrides above.
  // "1RM ?" confirmation on a genuine 1-rep set (Force-focus exercises only, see
  // isForceFocusExercise in strengthStandards.ts) — the checkbox below is the RPE 9-10
  // self-report that makes this a TESTED 1RM rather than just another logged set.
  const [keptTrueMaxes, setKeptTrueMaxes] = useState<{ exerciseName: string; weight: number }[]>([]);
  const [trueOneRMConfirm, setTrueOneRMConfirm] = useState<{ exerciseId: string; name: string; globalIdx: number; rpeConfirmed: boolean } | null>(null);
  // Shown right after a true 1RM is saved, only when it implies a different TM than the
  // one currently set on that exercise's method — never automatic (see item 5 design note).
  // Propositions de Training Max en attente de réponse, montrées une à une.
  const [tmPrompts, setTmPrompts] = useState<{ exerciseId: string; name?: string; currentTM: number; newTM: number; reason: 'trueOneRM' | 'failedSet' }[]>([]);
  const tmUpdatePrompt = tmPrompts[0];
  const dismissTmPrompt = () => setTmPrompts(prev => prev.slice(1));
  // Nombre de douleurs récentes à signaler au lancement d'une séance (voir feeling.ts).
  const [painNotice, setPainNotice] = useState<number | null>(null);
  // Target-1RM draft per exercise (kg), keyed by exercise id — filled in on the "Jour de
  // test" bulk screen (mode 'testMaxSetup') and read by startTestMaxRamp.
  // Once a ramp is generated, its own isTestMax sets are the source of truth for whether
  // it's active, so no separate "active" flag is needed here.
  const [testMaxTargetDraft, setTestMaxTargetDraft] = useState<Record<string, string>>({});
  // Un vrai 1RM compte pour la barre (ou sans matériel précisé) et pour le poids du corps, pas
  // pour des haltères, une Smith, une machine ou un travail unilatéral : leurs charges ne se
  // comparent pas (voir exerciseNormalize.ts).
  // Test 1RM : un mouvement de force, et seulement s'il est coché « à suivre ».
  const offersOneRepMax = (ex: Exercise): boolean => isForceFocusExercise(ex) && ratesEachSet(ex.name, data.forceExercises);
  const countsAsTrueOneRepMax = (ex: Pick<Exercise, 'name' | 'equipment' | 'unilateral'>): boolean => {
    if (isBodyweightOptionalExercise(ex.name)) return true;
    const { equipmentLabel, unilateral } = resolveSetVariant({ exerciseName: ex.name, ...getEffectiveTags(ex as Exercise) });
    return !unilateral && (equipmentLabel === null || equipmentLabel.toLowerCase() === 'barre');
  };

  // Signe de la charge cible, choisi par le bouton +/− (le clavier numérique de l'iPhone n'a
  // pas de « moins ») : le champ ne contient que la valeur, true = charge assistée.
  const [testMaxAssisted, setTestMaxAssisted] = useState<Record<string, boolean>>({});
  // "Jour de test" (mode 'testMaxSetup') — which of this session's Force exercises are
  // checked to test today, keyed by exercise id.
  const [testDaySelected, setTestDaySelected] = useState<Record<string, boolean>>({});
  const restTimerRef = useRef<RestTimerHandle>(null);
  // Les séries d'avant un test 1RM, rendues telles quelles si elle l'annule.
  const setsBeforeTestRef = useRef<Record<string, SetLog[]>>({});

  // Cardio logging is a simple after-the-fact form (not an interactive session like the
  // rest of this component) — its own small state block, reset whenever the form closes.
  const [cardioActivityType, setCardioActivityType] = useState<CardioActivityType>('Course à pied');
  const [cardioCustomLabel, setCardioCustomLabel] = useState('');
  const [cardioDurationMin, setCardioDurationMin] = useState('');
  const [cardioDurationSec, setCardioDurationSec] = useState('');
  const [cardioDistance, setCardioDistance] = useState('');
  const [cardioMood, setCardioMood] = useState<FeelingRecord>({});
  const [cardioNotes, setCardioNotes] = useState('');
  const [cardioCaption, setCardioCaption] = useState('');
  const [cardioRecapOpen, setCardioRecapOpen] = useState(false);
  const [confirmLeaveCardio, setConfirmLeaveCardio] = useState(false);
  // « Depuis une capture » : date lue sur l'image (sinon le jour choisi) et état de la lecture.
  const [cardioDate, setCardioDate] = useState<string | null>(null);
  const [captureStatus, setCaptureStatus] = useState<'idle' | 'reading' | 'done' | 'empty' | 'error'>('idle');
  const captureInputRef = useRef<HTMLInputElement>(null);

  const resetCardioForm = () => {
    setCardioActivityType('Course à pied');
    setCardioCustomLabel('');
    setCardioDurationMin('');
    setCardioDurationSec('');
    setCardioDistance('');
    setCardioMood({});
    setCardioNotes('');
    setCardioCaption('');
    setCardioRecapOpen(false);
    setCardioDate(null);
    setCaptureStatus('idle');
  };

  // Quelque chose a été saisi ou changé dans le formulaire cardio, et pas encore enregistré.
  const isCardioDirty = cardioActivityType !== 'Course à pied' || cardioMood.feeling !== undefined || cardioDate !== null
    || [cardioCustomLabel, cardioDurationMin, cardioDurationSec, cardioDistance, cardioNotes, cardioCaption].some(v => v.trim() !== '');
  const leaveCardio = () => { setConfirmLeaveCardio(false); resetCardioForm(); setMode('select'); };
  const requestLeaveCardio = () => { if (isCardioDirty) setConfirmLeaveCardio(true); else leaveCardio(); };

  const cardioDurationMinutes = (parseInt(cardioDurationMin, 10) || 0) + (parseInt(cardioDurationSec, 10) || 0) / 60;
  const cardioDistanceRaw = cardioDistance.trim() === '' ? undefined : parseFloat(cardioDistance) || undefined;
  const cardioDistanceKm = cardioDistanceRaw === undefined ? undefined : cardioActivityType === 'Natation' ? cardioDistanceRaw / 1000 : cardioDistanceRaw;

  const todayIso = localToday();
  const cardioSessionDate = cardioDate || selectedDate || todayIso;

  // Lit une capture d'activité (Strava, Garmin…) et remplit le formulaire, sans rien enregistrer.
  const importCardioCapture = async (file: File) => {
    setCaptureStatus('reading');
    try {
      const reading = await readCaptureImage(file, todayIso);
      if (isEmptyReading(reading)) { setCaptureStatus('empty'); return; }
      const type = reading.activityType ?? cardioActivityType;
      if (reading.activityType) setCardioActivityType(reading.activityType);
      if (reading.durationMinutes !== undefined) {
        const total = Math.round(reading.durationMinutes * 60);
        setCardioDurationMin(total >= 60 ? String(Math.floor(total / 60)) : '');
        setCardioDurationSec(total % 60 ? String(total % 60) : '');
      }
      if (reading.distanceKm !== undefined) {
        setCardioDistance(String(type === 'Natation' ? Math.round(reading.distanceKm * 1000) : reading.distanceKm));
      }
      if (reading.date) setCardioDate(reading.date);
      setCaptureStatus('done');
      trackUsage('cardio_capture', reading.activityType ?? 'inconnu');
    } catch {
      setCaptureStatus('error');
    }
  };

  // Même sport, même jour, même durée à la minute près : sans doute déjà importée.
  const cardioLooksDuplicate = captureStatus === 'done' && cardioDurationMinutes > 0 && (data.cardioSessions || []).some(s =>
    s.date === cardioSessionDate && s.activityType === cardioActivityType && Math.abs(s.durationMinutes - cardioDurationMinutes) < 1);

  const saveCardioSession = () => {
    if (cardioDurationMinutes <= 0) return;
    const session: CardioSession = {
      id: `cardio-${Date.now()}`,
      date: cardioSessionDate,
      activityType: cardioActivityType,
      customActivityLabel: cardioActivityType === 'Autre' ? cardioCustomLabel.trim() || undefined : undefined,
      durationMinutes: cardioDurationMinutes,
      distanceKm: cardioDistanceKm,
      ...cardioMood,
      notes: cardioNotes.trim() || undefined,
      friendCaption: cardioCaption.trim() || undefined,
    };
    const donePlan = data.plannedSessions?.find(p => p.date === session.date && p.cardio?.activityType === session.activityType);
    onUpdateData({
      cardioSessions: [...(data.cardioSessions || []), session],
      ...(donePlan ? { plannedSessions: data.plannedSessions!.filter(p => p.id !== donePlan.id) } : {}),
    });
    resetCardioForm();
    setMode('select');
    onClearSelectedDate?.();
  };

  // Resolves the full method (preset/rest times/duration included, not just TM) that
  // applies for a given override choice — reusing the exercise's own configured method
  // whenever its type already matches, so toggling away and back restores it exactly,
  // and only synthesizing a bare-defaults method when switching to a technique the
  // exercise wasn't already configured for.
  // Jamais par-dessus une séance ou une saisie en cours, ni une séance interrompue à reprendre.
  useEffect(() => {
    if (!startRequest || mode !== 'select') return;
    if (startRequest.cardio) {
      setCardioActivityType(startRequest.cardio.activityType);
      setMode('cardio');
      return;
    }
    const type = data.workoutTypes.find(t => t.id === startRequest.workoutTypeId);
    if (type && !data.draftSession) startWorkout(type);
    // Une seule fois par demande.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startRequest]);

  const resolveOverrideMethod = (ex: Exercise, opt: 'cluster' | 'emom' | 'none'): ExerciseMethod | undefined => {
    if (opt === 'none') return undefined;
    if (ex.method?.type === opt) return ex.method;
    return { type: opt, trainingMax: ex.method?.trainingMax ?? 60 };
  };

  // Resolves what method actually applies to this exercise for the session about to
  // start: the per-session override if she picked one, otherwise the exercise's
  // configured default. Only cluster/emom exercises get an override control — 5/3/1
  // stays a standing program, always following its configured state, except its week is
  // read as 4 (deload) while a deload is genuinely active and pending for this session's
  // workout type — never persisted, see buildDeloadAcceptPatch's comment in deload.ts.
  const getEffectiveMethod = useCallback((ex: Exercise): ExerciseMethod | undefined => {
    // 5/3/1 is a permanent program — it can NEVER be overridden for a single session
    // (unlike Cluster/EMOM/Normal), so this is checked before methodOverrides is even
    // consulted. Today the picker is never rendered for a 531 exercise in the first place
    // (see methodConfigMap), but that's UI wiring, not a guarantee — this is the actual
    // guarantee, so a future rendering change can't accidentally let it through.
    if (ex.method?.type === '531') {
      if (ex.method.currentWeek !== 4 && selectedType) {
        const deloadActive = getActiveDeload(data);
        if (deloadActive?.pendingWorkoutTypeIds.includes(selectedType.id)) {
          return { ...ex.method, currentWeek: 4 };
        }
      }
      return ex.method;
    }
    const override = methodOverrides[ex.id];
    if (override && override !== 'default') return resolveOverrideMethod(ex, override as 'cluster' | 'emom' | 'none');
    return ex.method;
  }, [methodOverrides, data, selectedType]);


  // Switches an exercise's technique for the current session only (never touches its
  // configured default) and regenerates its live sets in place, at the same position
  // in the flat `sets` array, so ordering and other exercises are undisturbed.
  const doApplyMethodOverride = (ex: Exercise, opt: 'cluster' | 'emom' | 'none') => {
    keepTrueMaxes(ex.id);
    setMethodOverrides(prev => ({ ...prev, [ex.id]: opt }));
    const effectiveMethod = resolveOverrideMethod(ex, opt);
    const fresh = rebuildWorkingSets(ex, effectiveMethod);
    setSessionPlan(prev => replanExercise(prev, ex.id, fresh));
    setSets(prev => {
      const warmups = prev.filter(s => s.exerciseId === ex.id && s.isWarmup);
      return replaceExerciseSets(prev, ex.id, [...warmups, ...fresh]);
    });
  };

  const applyMethodOverride = (ex: Exercise, opt: 'cluster' | 'emom' | 'none') => {
    const currentType = getEffectiveMethod(ex)?.type ?? 'none';
    if (currentType === opt) return;
    // Regenerating this exercise's sets for the new method wipes any drop set stage(s)
    // she's added on it (manually, or from a preconfigured dropSet) without carrying them
    // over — ask first instead of losing them silently.
    const hasDropSet = sets.some(s => s.exerciseId === ex.id && s.dropSetStage);
    if (hasDropSet) { setMethodSwitchConfirm({ ex, opt }); return; }
    doApplyMethodOverride(ex, opt);
  };

  // "Ajouter une séance" on a Calendar day sets `selectedDate` and switches to this tab —
  // she means "let me pick a workout type for that date," not whatever screen (Réglages,
  // Historique...) this component happened to be parked on from earlier browsing. Only
  // resets when no session is actually in progress, so it can't silently drop live sets.
  useEffect(() => {
    if (selectedDate && !selectedType) setMode('select');
  }, [selectedDate, selectedType]);

  // Opening an exercise's history from deep in a scrolled-down session card must not
  // inherit that scroll position — WorkoutTab's screens swap in place (not real routes),
  // so without this the page stayed wherever it was and the history view opened looking
  // like it landed at the bottom instead of showing its own top content first.
  useEffect(() => {
    // L'écran de fin de séance s'ouvre en haut : le bouton « Terminer » est en bas de page, et
    // l'encart « Nouveau niveau ! » (et sa célébration) resterait hors de vue.
    if (mode === 'history' || mode === 'summary') window.scrollTo(0, 0);
  }, [mode, historyExercise]);

  // L'annonce de changement d'adresse ne doit jamais déranger une séance (voir migration.ts).
  // Ouvrir un exercice l'amène en haut de l'écran, une fois l'autre replié.
  const openExercise = (key: string) => {
    setOpenKey(key);
    requestAnimationFrame(() => document.querySelector(`[data-exercise-card="${CSS.escape(key)}"]`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }));
  };

  // Une carte ouverte se replie le temps de la déplacer : petite, elle se glisse facilement entre
  // les autres. La liste garde sa hauteur, sinon la page remonterait sous le doigt.
  const listRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const foldWhileDragging = (key: string) => {
    if (listRef.current) listRef.current.style.minHeight = `${listRef.current.offsetHeight}px`;
    setDragging(key);
  };
  const unfoldAfterDrag = () => {
    if (listRef.current) listRef.current.style.minHeight = '';
    setDragging(null);
    const key = dragging;
    if (key) requestAnimationFrame(() => document.querySelector(`[data-exercise-card="${CSS.escape(key)}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
  };

  const hasLiveSession = !!selectedType && sets.length > 0;
  useEffect(() => {
    setSessionInProgress(hasLiveSession);
    return () => setSessionInProgress(false);
  }, [hasLiveSession]);

  useEffect(() => {
    if (!onProgressChange) return;
    if (mode !== 'recap' || sets.length === 0) {
      onProgressChange(null);
      return;
    }
    onProgressChange(sets.filter(s => s.completed).length / sets.length);
  }, [mode, sets, onProgressChange]);

  // Ouvrir l'historique d'un exercice retire l'écran de la séance : le chrono EMOM est mis de côté et continue.
  const emomParked = useRef<Record<string, EmomParked>>({});
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => {
    if (mode === 'history') return;
    // De retour en séance, l'EMOM a repris le sien ; partie ailleurs, plus rien ne doit sonner.
    if (mode !== 'recap') Object.values(emomParked.current).forEach(p => cancelBeep(p.beeps));
    emomParked.current = {};
  }, [mode]);

  // Keeps AppData.draftSession in sync with the live session so nothing is lost if the
  // app gets closed mid-workout or right at the recap screen before she's tapped
  // "Enregistrer" — see DraftSession in types.ts. Covers 'recap' (still logging sets) and
  // 'summary' (reviewing the recap, not yet committed) alike; cleared explicitly in
  // handleSummaryComplete (real save) and doAbandon (she gave up on it).
  useEffect(() => {
    if ((mode !== 'recap' && mode !== 'summary') || !selectedType || sets.length === 0) return;
    const draft: DraftSession = {
      workoutTypeId: selectedType.id,
      sets,
      startTime,
      selectedDate: selectedDate ?? undefined,
      selectedWeeks,
      exerciseDifficulty,
      ...(lightened ? { lightened } : {}),
      plan: sessionPlan,
      ...(sessionCardio.length ? { cardio: sessionCardio } : {}),
      ...(Object.keys(methodOverrides).length ? { methodOverrides } : {}),
      ...(Object.keys(tagOverrides).length ? { tagOverrides } : {}),
      ...(Object.keys(machineChoices).length ? { machineChoices } : {}),
      ...(keptTrueMaxes.length ? { trueMaxes: keptTrueMaxes } : {}),
    };
    onUpdateData({ draftSession: draft });
  }, [mode, selectedType, sets, startTime, selectedDate, selectedWeeks, exerciseDifficulty, sessionPlan, lightened, sessionCardio, methodOverrides, tagOverrides, machineChoices, keptTrueMaxes, onUpdateData]);

  const activeProgramId = data.activeProgramId ?? null;
  const activeTypes = data.workoutTypes.filter(t =>
    !t.hidden && (!activeProgramId || !t.programId || t.programId === activeProgramId)
  );

  // Get last performance for an exercise (most recent session containing it)
  // `key` (comparisonKey) : à matériel égal et hors échauffement, pour l'affichage en séance.
  // Sans `key` (préremplissage après un renommage), le nom suffit.
  const getLastPerformance = useCallback((exerciseName: string, key?: string) => {
    for (let i = data.sessions.length - 1; i >= 0; i--) {
      const s = data.sessions[i];
      const matchingSets = s.sets.filter(set => (key ? comparisonKey(set) === key && !set.isWarmup : set.exerciseName === exerciseName) && set.completed && !set.failed && (set.weight > 0 || isBodyweightOptionalExercise(exerciseName)));
      if (matchingSets.length > 0) {
        const best = matchingSets.reduce((b, set) => set.weight > b.weight ? set : b, matchingSets[0]);
        return { weight: best.weight, reps: best.reps, date: s.date };
      }
    }
    return null;
  }, [data.sessions]);

  // Most recent RPE logged for this exercise (by exerciseId, stable across mid-session
  // renames — unlike getLastPerformance above, which has to match by name), scanning
  // newest-first. Used both to prefill the picker and to power the "augmente la charge"
  // nudge below — isDeload lets that nudge skip a session where a low RPE was expected
  // (deload), not a sign she should push harder.
  const getLastExerciseDifficulty = useCallback((exerciseId: string): { value: number; isDeload: boolean } | null => {
    for (let i = data.sessions.length - 1; i >= 0; i--) {
      const session = data.sessions[i];
      const val = session.exerciseDifficulty?.[exerciseId];
      if (val !== undefined) return { value: val, isDeload: !!session.isDeload };
    }
    return null;
  }, [data.sessions]);

  // Absolute record (heaviest weight ever lifted) for an exercise, by exact name match
  const getAbsoluteRecord = useCallback((exerciseName: string, key: string) => {
    let best: { weight: number; reps: number } | null = null;
    data.sessions.forEach(s => {
      s.sets.forEach(set => {
        if (comparisonKey(set) !== key || !set.completed || set.failed || set.isWarmup) return;
        if (set.weight <= 0 && !isBodyweightOptionalExercise(exerciseName)) return;
        if (!best || set.weight > best.weight || (set.weight === best.weight && set.reps > best.reps)) {
          best = { weight: set.weight, reps: set.reps };
        }
      });
    });
    return best;
  }, [data.sessions]);

  // Ce qui a été fait la dernière fois pour cet exercice, charges allégées en deload.
  const historyFor = useCallback((typeId: string, name: string, unilateral?: boolean) => {
    const history = lastPerformance(data.sessions, typeId, name, unilateral);
    const deload = getActiveDeload(data);
    // Charges venant d'un deload : déjà allégées, on ne les allège pas une deuxième fois.
    if (!history || history.deload || !deload?.pendingWorkoutTypeIds.includes(typeId) || deload.type === 'volume') return history;
    return { ...history, weights: history.weights.map(w => (w === undefined ? w : applyDeloadToWeight(w, deload.type, deload.intensity))) };
  }, [data]);

  const dropRuleFor = (exerciseId: string, name: string): DropRule => ({
    config: getDropSetConfig(selectedType?.exercises.find(e => e.id === exerciseId)?.dropSet),
    ratios: selectedType ? lastPerformance(data.sessions, selectedType.id, name, !!sets.find(s => s.exerciseId === exerciseId)?.unilateral)?.dropRatios : undefined,
  });

  // Charge d'un superset sans historique : celle des Réglages, deload compris.
  const configuredWeight = (exerciseId: string, name: string): number => {
    const weight = selectedType?.exercises.find(e => e.id === exerciseId && e.name === name && e.supersetGroupId)?.weight ?? 0;
    const deload = getActiveDeload(data);
    if (!selectedType || !deload?.pendingWorkoutTypeIds.includes(selectedType.id) || deload.type === 'volume') return weight;
    return applyDeloadToWeight(weight, deload.type, deload.intensity);
  };

  // Le deload qui allège la séance en cours, et la charge qu'il propose pour chaque série.
  const deloadHere = useMemo(() => {
    const active = getActiveDeload(data);
    return active && selectedType && (free || active.pendingWorkoutTypeIds.includes(selectedType.id)) ? active : undefined;
  }, [data, selectedType, free]);
  const deloadWeights = useMemo(() => {
    const byExercise = new Map<string, (position: number, set: SetLog) => number | undefined>();
    const charges = !!deloadHere && deloadHere.type !== 'volume';
    // Une petite charge peut ne pas baisser, une fois arrondie : elle reste blanche.
    const lighter = (proposed?: number, usual?: number) => (proposed !== usual ? proposed : undefined);
    selectedType?.exercises.forEach(ex => {
      const method = getEffectiveMethod(ex);
      if (method?.type === '531') {
        // Sa semaine 4 est un deload à elle seule.
        const plan = (selectedWeeks[ex.id] ?? method.currentWeek) === 4 ? getWeekSets(method.trainingMax, 4) : [];
        byExercise.set(ex.id, position => plan[position]?.weight);
      } else if (charges && method) {
        const plan = buildSetsForExercise(ex, { ...method, trainingMax: applyDeloadToTrainingMax(method.trainingMax, deloadHere.type, deloadHere.intensity) }, 0);
        const usual = buildSetsForExercise(ex, method, 0);
        byExercise.set(ex.id, position => lighter(plan[position]?.weight, usual[position]?.weight));
      } else if (charges) {
        const caches = new Map<boolean, [ReturnType<typeof historyFor>, ReturnType<typeof lastPerformance>]>();
        byExercise.set(ex.id, (position, set) => {
          const side = !!set.unilateral;
          if (!caches.has(side)) caches.set(side, [historyFor(selectedType.id, ex.name, side), lastPerformance(data.sessions, selectedType.id, ex.name, side)]);
          const [proposed, last] = caches.get(side)!;
          // Reprise d'une séance de deload : déjà allégée, il n'y a pas de charge habituelle à comparer.
          if (last?.deload) return historyWeight(last, position);
          return lighter(historyWeight(proposed, position) ?? configuredWeight(ex.id, ex.name), historyWeight(last, position) ?? ex.weight);
        });
      }
    });
    return byExercise;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deloadHere, selectedType, getEffectiveMethod, selectedWeeks, historyFor]);

  // Les séries de travail d'un exercice reconstruites en cours de séance.
  // Série reprise qui avait été ratée ou non validée : dit au-dessus d'elle, tant qu'elle reste à faire.
  const renderLastTime = (name: string, position: number, index: number) => {
    if (!free && onOtherMachine(sets[index].exerciseId)) return null;
    if (free) return repsMissing === index && !sets[index].reps ? <p role="alert" className="text-[11px] text-warning">Écris d’abord {sets[index].timed ? 'tes secondes' : 'tes reps'}</p> : null;
    const note = selectedType && lastPerformance(data.sessions, selectedType.id, name, !!sets[index].unilateral)?.notes[position];
    return note && !sets[index].completed ? <p className="text-[10px] text-warning">Dernière fois : {note}</p> : null;
  };

  // Proposition d'après les dernières séances (lib/suggestion.ts) : acceptée, ignorée ou rien.
  const [applied, setApplied] = useState<Record<string, { label: string; weight: number; reps: number }>>({});
  const [ignored, setIgnored] = useState<Record<string, boolean>>({});
  const [adviceOpen, setAdviceOpen] = useState<string | null>(null);
  // Journal d'usage (comptes seulement) : écrans secondaires ouverts et fenêtre Conseil.
  useEffect(() => { if (['summary', 'history', 'settings', 'cardio', 'testMaxSetup'].includes(mode)) trackUsage('screen_view', mode); }, [mode]);
  useEffect(() => { if (adviceOpen) trackUsage('feature_use', 'advice'); }, [adviceOpen]);
  const [programUndo, setProgramUndo] = useState<{ exerciseId: string; reps: number; plan?: PlannedExercise[] } | null>(null);
  const programUndoTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(programUndoTimer.current), []);
  const resetSuggestions = () => { setApplied({}); setIgnored({}); setProgramUndo(null); };

  const isPendingWork = (s: SetLog, exerciseId: string) =>
    s.exerciseId === exerciseId && !s.completed && !s.isWarmup && !s.dropSetStage && !s.isTestMax;
  // Ajoute un écart aux séries de travail pas encore faites ; les drop sets suivent.
  const shiftPending = (exerciseId: string, name: string, weight: number, reps: number) => {
    const rule = dropRuleFor(exerciseId, name);
    setSets(prev => refreshDrops(
      prev.map(s => (isPendingWork(s, exerciseId) ? { ...s, weight: Math.round((s.weight + weight) * 100) / 100, reps: s.reps + reps } : s)),
      exerciseId, rule,
    ));
    setWeightDraft({});
    setRepsDraft({});
  };
  const setProgramReps = (exerciseId: string, reps: number) => {
    const patch = (e: Exercise) => (e.id === exerciseId ? { ...e, reps } : e);
    onUpdateData({ workoutTypes: data.workoutTypes.map(t => ({ ...t, exercises: t.exercises.map(patch) })) });
    setSelectedType(prev => (prev ? { ...prev, exercises: prev.exercises.map(patch) } : prev));
    setSets(prev => prev.map(s => (isPendingWork(s, exerciseId) ? { ...s, reps } : s)));
    setRepsDraft({});
  };
  const lowerProgram = (ex: Exercise, reps: number) => {
    setProgramUndo({ exerciseId: ex.id, reps: ex.reps, plan: sessionPlan });
    setProgramReps(ex.id, reps);
    setSessionPlan(plan => plan?.map(p => (p.exerciseId === ex.id ? { ...p, reps: p.reps.map(r => (r === null ? r : reps)) } : p)));
    clearTimeout(programUndoTimer.current);
    programUndoTimer.current = setTimeout(() => setProgramUndo(null), 6000);
  };
  const undoProgram = () => {
    if (!programUndo) return;
    clearTimeout(programUndoTimer.current);
    setProgramReps(programUndo.exerciseId, programUndo.reps);
    setSessionPlan(programUndo.plan);
    setProgramUndo(null);
  };

  // Matériel mis dans le programme pendant la séance (Trier mes anciennes séances) : la séance en
  // cours, qui en a une copie, le prend aussi ; pas ce qu'elle a réglé exprès pour aujourd'hui.
  const programRef = useRef(data.workoutTypes);
  useEffect(() => {
    const before = programRef.current;
    programRef.current = data.workoutTypes;
    if (before === data.workoutTypes || !selectedType) return;
    const exercisesOf = (types: WorkoutType[]) => types.find(t => t.id === selectedType.id)?.exercises ?? [];
    const same = (a: { equipment?: ExerciseEquipment; unilateral?: boolean }, b: { equipment?: ExerciseEquipment; unilateral?: boolean }) =>
      a.equipment === b.equipment && !!a.unilateral === !!b.unilateral;
    const changed = new Map(exercisesOf(data.workoutTypes).flatMap(now => {
      const was = exercisesOf(before).find(e => e.id === now.id);
      return was && !same(was, now) && !tagOverrides[now.id] ? [[now.id, { was, now }] as const] : [];
    }));
    if (!changed.size) return;
    setSelectedType(prev => prev && { ...prev, exercises: prev.exercises.map(e => {
      const now = changed.get(e.id)?.now;
      return now ? { ...e, equipment: now.equipment, unilateral: now.unilateral } : e;
    }) });
    setSets(prev => prev.map(s => {
      const c = changed.get(s.exerciseId);
      return c && s.exerciseName === c.now.name && same(s, c.was) ? { ...s, equipment: c.now.equipment, unilateral: c.now.unilateral } : s;
    }));
  }, [data.workoutTypes]); // eslint-disable-line react-hooks/exhaustive-deps

  // Exercices dont la charge du jour est radicalement différente de d'habitude. Pas pour une
  // méthode (charges calculées depuis le Training Max) ni pendant un deload (charges allégées).
  const unusual = useMemo(() => {
    const out = new Map<string, UnusualLoad>();
    const deload = getActiveDeload(data);
    if (!selectedType || (deload && (free || deload.pendingWorkoutTypeIds.includes(selectedType.id)))) return out;
    new Set(sets.map(s => s.exerciseId)).forEach(id => {
      const template = selectedType.exercises.find(e => e.id === id);
      const override = methodOverrides[id];
      const method = override && override !== 'default' ? override !== 'none' : !!template?.method;
      const found = method ? null : unusualLoad(freeSource, sets.filter(s => s.exerciseId === id));
      if (found) out.set(id, found);
    });
    return out;
  }, [sets, freeSource, selectedType, methodOverrides, free, data.deload]); // eslint-disable-line react-hooks/exhaustive-deps
  // Série par série : un matériel changé en cours d'exercice n'emporte pas les autres séries.
  const isApart = (s: SetLog): boolean => {
    const load = unusual.get(s.exerciseId);
    if (!(machineChoices[s.exerciseId] ?? !!load)) return false;
    return load ? sameMachineKind(s, load.set) : machineCanDiffer(s);
  };
  // Pour la carte : ce que porte la dernière série, donc le matériel affiché.
  const liveSetOf = (exerciseId: string) => sets.filter(s => s.exerciseId === exerciseId).pop();
  const onOtherMachine = (exerciseId: string): boolean => { const live = liveSetOf(exerciseId); return !!live && isApart(live); };
  // « Annuler » après un changement de machine habituelle : les séances et leurs marques d'avant.
  const [usualUndo, setUsualUndo] = useState<{ exerciseId: string; before: SessionLog[]; message: string; side?: { tags: { equipment?: ExerciseEquipment; unilateral?: boolean }[]; override?: { equipment?: ExerciseEquipment; unilateral?: boolean } } } | null>(null);
  useEffect(() => {
    if (!usualUndo) return;
    const timer = setTimeout(() => setUsualUndo(null), 6000);
    return () => clearTimeout(timer);
  }, [usualUndo]);
  const undoUsual = () => {
    if (!usualUndo) return;
    onUpdateData({ sessions: restoreMarks(data.sessions, usualUndo.before) });
    setMachineChoices(prev => { const next = { ...prev }; delete next[usualUndo.exerciseId]; return next; });
    const { exerciseId, side } = usualUndo;
    if (side) {
      setTagOverrides(prev => { const next = { ...prev }; if (side.override) next[exerciseId] = side.override; else delete next[exerciseId]; return next; });
      let i = 0;
      setSets(prev => prev.map(s => (s.exerciseId === exerciseId ? { ...s, ...side.tags[Math.min(i++, side.tags.length - 1)] } : s)));
    }
    setUsualUndo(null);
  };
  const chooseMachine = (exerciseId: string, other: boolean) => setMachineChoices(prev => ({ ...prev, [exerciseId]: other }));
  const withMachine = (s: SetLog): SetLog => (isApart(s) ? { ...s, otherMachine: true }
    // « Non, la même » : retenu, pour ne pas proposer de trier cette séance plus tard.
    : machineChoices[s.exerciseId] === false && machineCanDiffer(s) ? { ...s, otherMachine: false } : s);
  const topWeightOf = (own: SetLog[]) => Math.max(0, ...own.filter(s => !s.isWarmup && s.completed).map(s => s.weight));

  // Le conseil de charge d'un exercice, ou rien : seulement tant qu'il porte sur ce qui est affiché.
  const adviceFor = (ex: Exercise, name = ex.name) => {
    if (!selectedType || onOtherMachine(ex.id) || getEffectiveMethod(ex) || getActiveDeload(data)?.pendingWorkoutTypeIds.includes(selectedType.id)) return undefined;
    const bodyWeight = resolveBodyWeightAtDate(data.bodyWeightLogs, selectedDate || localToday());
    const suggestion = suggestLoad(data.sessions, selectedType.id, { ...ex, name, unilateral: (tagOverrides[ex.id] ?? ex).unilateral }, bodyWeight);
    const work = sets.filter(s => s.exerciseId === ex.id && !s.isWarmup && !s.dropSetStage && !s.isTestMax);
    const pending = work.filter(s => !s.completed);
    // Charge déjà changée à la main : le conseil ne porte plus sur ce qui est affiché.
    if (!suggestion || !pending.length || Math.max(...work.map(s => s.weight)) !== suggestion.from) return undefined;
    if (suggestion.kind === 'reps' && pending.some(s => s.reps !== ex.reps)) return undefined;
    return suggestion;
  };
  // La pastille dit déjà ce qui est conseillé, avant même d'ouvrir la fenêtre.
  const adviceLabel = (s: NonNullable<ReturnType<typeof adviceFor>>) =>
    s.kind === 'weight' ? `Conseil ${String(Math.round((s.from + s.delta) * 100) / 100).replace('.', ',').replace('-', '−')} kg`
      : s.kind === 'reps' ? 'Conseil +1 rep' : `Conseil ${s.reps} reps`;
  // Un conseil dès qu'il est pertinent : les règles de suggestLoad sont déjà strictes.
  const adviceIds = (selectedType?.exercises ?? []).filter(e => applied[e.id] || adviceFor(e)).map(e => e.id);

  const renderSuggestion = (exerciseId: string, name: string, showName = false, slot: 'line' | 'pill' = 'line') => {
    const ex = selectedType?.exercises.find(e => e.id === exerciseId);
    if (!ex || !adviceIds.includes(exerciseId)) return null;
    const signed = (n: number) => `${n > 0 ? '+' : '−'}${String(Math.abs(n)).replace('.', ',')} kg`;
    const done = applied[exerciseId];
    if (done) {
      if (slot === 'pill') return null;
      return (
        <div className="mt-2 flex items-center gap-2">
          <Check size={16} className="shrink-0 text-success" aria-hidden />
          <p className="flex-1 text-sm text-foreground">{showName ? `${name} · ` : ''}{done.label}</p>
          <button type="button" className="min-h-11 min-w-11 px-2 text-sm font-semibold text-accent-blue active:opacity-60" onClick={() => {
            shiftPending(exerciseId, name, -done.weight, -done.reps);
            setApplied(({ [exerciseId]: _, ...rest }) => rest);
          }}>Annuler</button>
        </div>
      );
    }
    if (slot === 'line') return null;
    const suggestion = adviceFor(ex, name);
    if (!suggestion || ignored[exerciseId]) return null;
    const apply = (weight: number, reps: number) => {
      shiftPending(exerciseId, name, weight, reps);
      setApplied(prev => ({ ...prev, [exerciseId]: { label: `${weight ? signed(weight) : '+1 rep'} appliqué`, weight, reps } }));
      setAdviceOpen(null);
    };
    const choice = 'w-full min-h-12 rounded-xl text-sm font-semibold active:opacity-70';
    return (
      <>
        <CardChip tone="tip" aria-label={`Conseil pour ${name} : ${adviceLabel(suggestion).replace('Conseil ', '')}`} onClick={() => setAdviceOpen(exerciseId)}>
          <Lightbulb size={14} className="shrink-0" aria-hidden /> <span className="truncate">{adviceLabel(suggestion)}{showName ? ` · ${name}` : ''}</span>
        </CardChip>
        {adviceOpen === exerciseId && (
          <Dialog open onOpenChange={open => { if (!open) setAdviceOpen(null); }}>
            <DialogContent className="max-w-xs rounded-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2"><Lightbulb size={18} className="text-accent-blue" aria-hidden /> Conseil</DialogTitle>
                <DialogDescription>{name} · {suggestion.reason}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-2">
                {suggestion.kind === 'adapt' ? (
                  <>
                    <button type="button" className={`${choice} btn-neon`} onClick={() => { lowerProgram(ex, suggestion.reps); setAdviceOpen(null); }}>Passer le programme à {suggestion.reps} reps</button>
                    {suggestion.delta !== undefined && (
                      <button type="button" className={`${choice} bg-accent-blue/15 text-accent-blue`} onClick={() => apply(suggestion.delta!, 0)}>Baisser de {signed(-suggestion.delta).slice(1)}</button>
                    )}
                  </>
                ) : suggestion.kind === 'weight' ? (
                  <button type="button" className={`${choice} btn-neon`} onClick={() => apply(suggestion.delta, 0)}>Monter de {signed(suggestion.delta).slice(1)}</button>
                ) : (
                  <button type="button" className={`${choice} btn-neon`} onClick={() => apply(0, 1)}>Ajouter 1 rep</button>
                )}
              </div>
            </DialogContent>
          </Dialog>
        )}
      </>
    );
  };

  const rebuildWorkingSets = (ex: Exercise, method: ExerciseMethod | undefined): SetLog[] => {
    const deload = selectedType && getActiveDeload(data);
    const fewerSets = !ex.method && deload && deload.pendingWorkoutTypeIds.includes(selectedType.id) && shouldReduceSets(deload.type);
    const planned = fewerSets ? { ...ex, sets: getDeloadSetCount(ex.sets, deload.intensity) } : ex;
    const built = buildSetsForExercise(planned, method, configuredWeight(ex.id, ex.name), getEffectiveTags(ex));
    const history = selectedType && historyFor(selectedType.id, ex.name, !!getEffectiveTags(ex).unilateral);
    return method ? built : built.map((s, i) => ({ ...s, weight: historyWeight(history, i) ?? s.weight }));
  };

  const startWorkout = (type: WorkoutType) => {
    trackUsage('session_start');
    announceSessionStart();
    setsBeforeTestRef.current = {};
    const pains = countRecentPain([...data.sessions, ...(data.cardioSessions || [])], localToday());
    setPainNotice(pains >= PAIN_THRESHOLD ? pains : null);
    resetAutoTimers();
    setResumedDate(undefined);
    setSelectedType(type);
    setMode('recap');
    setStartTime(Date.now());
    setMethodOverrides({});
    setTagOverrides({});
    setMachineChoices({});
    setTestDaySelected({});
    setRenamingExerciseId(null);
    setDropSetPickerFor(null);
    setOpenKey(null);
    setBoxReps(null);
    setExerciseDifficulty({});
    resetSuggestions();

    // 5/3/1's own deload week is only forced while a deload is genuinely active and pending
    // for THIS workout type right now — never persisted onto the exercise itself (see
    // deload.ts's buildDeloadAcceptPatch/buildManualDeloadPatch comment). Cluster/EMOM only
    // ever get a charge (Training Max) cut, never a volume one (no clean equivalent — see
    // getDeloadSetCount's doc comment); regular exercises get whichever of the two the
    // chosen deload type calls for.
    const deloadActive = getActiveDeload(data);
    const isDeloadPending = !!deloadActive?.pendingWorkoutTypeIds.includes(type.id);
    setLightened(isDeloadPending || (!!deloadActive && type.id === FREE_SESSION.id));
    const deloadReduceCharge = isDeloadPending && deloadActive!.type !== 'volume';
    const deloadReduceSets = isDeloadPending && shouldReduceSets(deloadActive!.type);
    const deloadWeight = (w: number) => deloadReduceCharge ? applyDeloadToWeight(w, deloadActive!.type, deloadActive!.intensity) : w;
    const deloadSets = (n: number) => deloadReduceSets ? getDeloadSetCount(n, deloadActive!.intensity) : n;
    const effectiveFiveThreeOneWeek = (m: FiveThreeOneMethod) => (isDeloadPending && m.currentWeek !== 4) ? 4 : m.currentWeek;

    const initialWeeks: Record<string, number> = {};
    type.exercises.forEach(ex => {
      if (ex.method?.type === '531') initialWeeks[ex.id] = effectiveFiveThreeOneWeek(ex.method);
    });
    setSelectedWeeks(initialWeeks);

    const initialSets: SetLog[] = [];

    const exerciseMap = new Map(type.exercises.map(e => [e.id, e]));
    buildExerciseBlocks(type.exercises).forEach(block => {
      if (block.isSuperset) {
        const a = exerciseMap.get(block.exerciseIds[0])!;
        const b = exerciseMap.get(block.exerciseIds[1])!;
        const sharedSets = deloadSets(a.sets);
        const aWeight = deloadWeight(a.weight || 0);
        const bWeight = deloadWeight(b.weight || 0);
        // Either side of a superset can have its own pre-configured drop set (Settings) —
        // same auto-cascade-stage-1 behavior as a standalone exercise, just scoped to
        // whichever partner(s) actually have one, and stamped with that partner's own
        // supersetGroupId/role so it stays attached to its side of the pair.
        const aDropConfig = a.dropSet ? getDropSetConfig(a.dropSet) : null;
        const bDropConfig = b.dropSet ? getDropSetConfig(b.dropSet) : null;
        for (let i = 0; i < sharedSets; i++) {
          const aAnchor: SetLog = {
            exerciseId: a.id,
            exerciseName: a.name,
            setNumber: i + 1,
            reps: a.amrap ? 0 : a.reps,
            weight: aWeight,
            completed: false,
            supersetGroupId: a.supersetGroupId,
            supersetRole: 'A',
            amrap: a.amrap || undefined,
            timed: a.timed || undefined,
            equipment: a.equipment, unilateral: a.unilateral,
          };
          initialSets.push(aAnchor);
          if (aDropConfig) {
            const { weight, reps } = dropFrom(aAnchor.weight, aAnchor.reps, 1, { config: aDropConfig });
            initialSets.push({
              exerciseId: a.id, exerciseName: a.name, setNumber: aAnchor.setNumber + 1,
              reps, weight, completed: false, dropSetStage: 1,
              equipment: a.equipment, unilateral: a.unilateral,
              supersetGroupId: a.supersetGroupId, supersetRole: 'A',
            });
          }
          const bAnchor: SetLog = {
            exerciseId: b.id,
            exerciseName: b.name,
            setNumber: i + 1,
            reps: b.amrap ? 0 : b.reps,
            weight: bWeight,
            completed: false,
            supersetGroupId: b.supersetGroupId,
            supersetRole: 'B',
            amrap: b.amrap || undefined,
            timed: b.timed || undefined,
            equipment: b.equipment, unilateral: b.unilateral,
          };
          initialSets.push(bAnchor);
          if (bDropConfig) {
            const { weight, reps } = dropFrom(bAnchor.weight, bAnchor.reps, 1, { config: bDropConfig });
            initialSets.push({
              exerciseId: b.id, exerciseName: b.name, setNumber: bAnchor.setNumber + 1,
              reps, weight, completed: false, dropSetStage: 1,
              equipment: b.equipment, unilateral: b.unilateral,
              supersetGroupId: b.supersetGroupId, supersetRole: 'B',
            });
          }
        }
      } else {
        // Session always starts from each exercise's configured default method — the
        // live picker to switch Cluster/EMOM/Normal only appears once inside the session.
        const ex = exerciseMap.get(block.exerciseIds[0])!;
        let effectiveEx = ex;
        if (isDeloadPending) {
          if (ex.method?.type === '531') {
            const effectiveWeek = effectiveFiveThreeOneWeek(ex.method);
            if (effectiveWeek !== ex.method.currentWeek) {
              effectiveEx = { ...ex, method: { ...ex.method, currentWeek: effectiveWeek } };
            }
          } else if (ex.method?.type === 'cluster' || ex.method?.type === 'emom') {
            if (deloadReduceCharge) {
              effectiveEx = { ...ex, method: { ...ex.method, trainingMax: applyDeloadToTrainingMax(ex.method.trainingMax, deloadActive!.type, deloadActive!.intensity) } };
            }
          } else if (!ex.method) {
            effectiveEx = { ...ex, sets: deloadSets(ex.sets) };
          }
        }
        const exSets = buildSetsForExercise(effectiveEx, effectiveEx.method, 0);
        // Pre-configured drop set (Settings): auto-cascade a stage-1 drop below EVERY
        // regular set of this exercise, not just the last one, so the whole session is
        // ready without tapping "+ Drop set" under each series by hand. Interleaved right
        // after its own anchor (same layout convention as the manual addDropSet below).
        if (!ex.method && ex.dropSet) {
          const config = getDropSetConfig(ex.dropSet);
          exSets.forEach(anchor => {
            initialSets.push(anchor);
            const { weight, reps } = dropFrom(anchor.weight, anchor.reps, 1, { config });
            initialSets.push({
              exerciseId: ex.id, exerciseName: ex.name, setNumber: anchor.setNumber + 1,
              reps, weight, completed: false, dropSetStage: 1,
              equipment: ex.equipment, unilateral: ex.unilateral,
            });
          });
        } else {
          initialSets.push(...exSets);
        }
      }
    });
    // La dernière fois, série par série ; drop sets recalculés et échauffements repris.
    const prefilled = type.exercises.reduce((all, ex) => {
      const history = historyFor(type.id, ex.name, !!ex.unilateral);
      if (!history) return all;
      const rule = { config: getDropSetConfig(ex.dropSet), ratios: lastPerformance(data.sessions, type.id, ex.name, !!ex.unilateral)?.dropRatios };
      const weighted = ex.method ? all : reweightExercise(all, ex.id, i => historyWeight(history, i), { rule, barbell: false });
      return withWarmups(weighted, ex.id, history.warmups);
    }, initialSets);
    setSets(prefilled);
    // Photo du prévu, pour le « prévu / réalisé » des Statistiques.
    setSessionPlan(buildSessionPlan(prefilled));
    setSessionCardio(fromTemplate(type.cardio, Date.now()));
  };

  const startFreeSession = () => {
    startWorkout(FREE_SESSION);
    setSessionPlan(undefined);
    addFreeExercise();
  };

  const confirmStart = (start: () => void) => (data.draftSession ? setPendingStart(() => start) : start());

  // Rehydrates a session AppData.draftSession left behind by a previous visit that never
  // reached the final "Enregistrer" tap (app closed, tab killed, whatever) — restores the
  // exact sets she'd already logged and drops her back into the live session (mode
  // 'recap'), skipping startWorkout's own from-scratch generation (deload/531-week
  // resolution already happened once when the draft was first created; redoing it here
  // could double-apply a deload cut or re-derive a different week if the underlying
  // exercise config changed mid-session).
  const resumeDraftSession = () => {
    const draft = data.draftSession;
    if (!draft) return;
    trackUsage('session_resume');
    const type = isFreeSession(draft) ? FREE_SESSION : data.workoutTypes.find(t => t.id === draft.workoutTypeId);
    // The workout type itself was deleted since the draft was written — nothing sane to
    // resume into, so just clear the stale draft instead of silently doing nothing.
    if (!type) { onUpdateData({ draftSession: undefined }); return; }
    resetAutoTimers();
    setsBeforeTestRef.current = {};
    setResumedDate(draft.selectedDate ?? null);
    setSelectedType(type);
    setSets(draft.sets);
    setLightened(!!draft.lightened);
    // Un brouillon d'avant n'a pas de photo : on ne la fabrique pas après coup.
    setSessionPlan(draft.plan);
    setSessionCardio(draft.cardio ?? []);
    setStartTime(draft.startTime);
    setSelectedWeeks(draft.selectedWeeks || {});
    setExerciseDifficulty(draft.exerciseDifficulty || {});
    setMethodOverrides(draft.methodOverrides || {});
    setMachineChoices(draft.machineChoices || {});
    setKeptTrueMaxes(draft.trueMaxes || []);
    // En séance libre, le matériel choisi n'existe que sur les séries.
    setTagOverrides(isFreeSession(draft)
      ? Object.fromEntries(draft.sets.map(s => [s.exerciseId, { equipment: s.equipment, unilateral: s.unilateral }]))
      : draft.tagOverrides || {});
    setTestDaySelected({});
    setOpenKey(null);
    setBoxReps(null);
    setMode('recap');
  };

  // Abandonner une séance en cours : pas de « êtes-vous sûre ? », mais 6 secondes pour annuler.
  // La séance n'est vraiment supprimée qu'à la fin du délai.
  const [draftDiscardPending, setDraftDiscardPending] = useState(false);
  const draftDiscardTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(draftDiscardTimer.current), []);
  const discardDraftSession = () => {
    setDraftDiscardPending(true);
    clearTimeout(draftDiscardTimer.current);
    draftDiscardTimer.current = setTimeout(() => {
      trackUsage('session_abandon', 'draft_discard');
      setDraftDiscardPending(false);
      onUpdateData({ draftSession: undefined });
    }, 6000);
  };
  const undoDiscardDraftSession = () => {
    clearTimeout(draftDiscardTimer.current);
    setDraftDiscardPending(false);
  };

  // Poids enregistré depuis le rappel : 6 secondes pour annuler si c'était un faux geste.
  const [weightUndo, setWeightUndo] = useState<{ previous: AppData['bodyWeightLogs']; weight: number } | null>(null);
  const [weightLeaving, setWeightLeaving] = useState(false);
  const weightUndoTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(weightUndoTimer.current), []);
  const undoSavedWeight = () => {
    if (!weightUndo) return;
    clearTimeout(weightUndoTimer.current);
    onUpdateData({ bodyWeightLogs: weightUndo.previous });
    setWeightUndo(null);
  };

  // Functional update (not a stale `sets` snapshot + direct setSets) so this composes
  // safely with another setSets call in the same handler — e.g. setSetField(...); then
  // toggleSet(...) to mark a fresh set failed — without one clobbering the other's change.
  const toggleSet = (index: number) => {
    setSets(prev => prev.map((s, i) => i === index ? { ...s, completed: !s.completed } : s));
  };

  // Valider une série lance le repos par défaut. Pas pour un échauffement ni un test 1RM (repos
  // tout autres), ni quand il ne reste rien à faire ; dévalider la même série l'arrête.
  const restFor = useRef<string | null>(null);
  const setKey = (s: SetLog) => `${s.exerciseId}:${s.setNumber}`;
  const restAfter = (idxs: number[], done: boolean) => {
    const key = setKey(sets[idxs[0]]);
    if (!done) {
      if (restFor.current !== key) return;
      restTimerRef.current?.stop();
      restFor.current = null;
      return;
    }
    // Un échauffement sauté ou un exercice jamais nommé ne comptent pas comme du travail restant.
    if (sets.every((s, i) => s.completed || s.isWarmup || s.exerciseName === UNNAMED_EXERCISE || idxs.includes(i))) {
      // Plus rien à faire : le repos lancé par la série d'avant n'a plus d'objet.
      if (restFor.current) restTimerRef.current?.stop();
      restFor.current = null;
      return;
    }
    // Une séance remplie après coup (jour passé) n'a pas de repos à prendre.
    if (!autoRest || sets[idxs[0]].isTestMax || (selectedDate && selectedDate !== localToday())) return;
    restFor.current = key;
    restTimerRef.current?.startWithDuration(restSecondsFor(idxs.some(i => isForceFocusExercise({ name: sets[i].exerciseName }))), { quiet: true });
  };
  // Une série et ses drop sets, ou un tour de superset : un seul geste pour tout valider.
  const toggleGroup = (idxs: number[]) => {
    if (askMissingReps(idxs)) return;
    const done = !idxs.every(i => sets[i].completed);
    setSets(prev => prev.map((s, i) => (idxs.includes(i) ? { ...s, completed: done } : s)));
    restAfter(idxs, done);
  };
  // 5/3/1 : la coche et la croix.
  const check531 = (index: number, amrap: boolean) => {
    const set = sets[index];
    // Un AMRAP vide ne se valide pas à 0 : la coche mène au champ.
    if (amrap && !set.completed && !set.reps) {
      (document.querySelector<HTMLInputElement>(`[data-dock] [data-reps="${index}"]`) ?? document.getElementById(`amrap-${index}`))?.focus();
      return;
    }
    // Retirer un échec AMRAP la remet à faire, vide : rien de prérempli.
    setSetField(index, amrap && set.failed ? { failed: false, targetReps: undefined, reps: 0 } : clearMissed(set));
    toggleSet(index);
    restAfter([index], !set.completed);
  };
  const miss531 = (index: number, planned: number) => {
    setSetField(index, markMissed(sets[index], planned));
    if (sets[index].completed) return;
    toggleSet(index);
    restAfter([index], true);
  };
  // Cluster : ses propres repos, court entre deux mini-séries, long entre deux séries.
  const clusterRest = (ex: Exercise, index: number): number | undefined => {
    const { numSeries, miniSeries, restMiniSeries, restSeries } = getClusterConfig(getEffectiveMethod(ex) as ClusterMethod);
    const position = sets.map((_, i) => i).filter(i => sets[i].exerciseId === ex.id && !sets[i].isWarmup).indexOf(index);
    if (position % miniSeries.length !== miniSeries.length - 1) return restMiniSeries;
    return Math.floor(position / miniSeries.length) < numSeries - 1 ? restSeries : undefined;
  };
  const restAfterBox = (ex: Exercise, index: number) => {
    const seconds = autoRest ? clusterRest(ex, index) : undefined;
    if (seconds === undefined) return;
    restFor.current = null;
    restTimerRef.current?.startWithDuration(seconds, { quiet: dockOpen });
  };

  // Cluster / EMOM : appui long sur une case pour noter moins de reps que prévu.
  const [missedFor, setMissedFor] = useState<{ index: number; after?: () => void } | null>(null);
  const holdRef = useRef<{ timer?: ReturnType<typeof setTimeout>; held: boolean }>({ held: false });
  useEffect(() => () => clearTimeout(holdRef.current.timer), []);
  const holdHandlers = (index: number, onTap: () => void, after?: () => void) => {
    const cancel = () => clearTimeout(holdRef.current.timer);
    return {
      onPointerDown: () => {
        cancel();
        holdRef.current.held = false;
        holdRef.current.timer = setTimeout(() => {
          holdRef.current.held = true;
          setMissedFor({ index, after });
        }, 500);
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
      // Le clic qui suit un appui long ne doit pas décocher la case.
      onClick: () => {
        if (holdRef.current.held) { holdRef.current.held = false; return; }
        onTap();
      },
      style: { WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' } as const,
    };
  };
  // Décocher une case ratée lui rend ses reps prévues.
  const toggleBox = (index: number) => {
    const set = sets[index];
    if (!(set.completed && set.failed)) { toggleSet(index); return; }
    setSets(prev => prev.map((s, i) => (i === index ? { ...s, ...clearMissed(s), completed: false } : s)));
  };
  const recordBox = (index: number, reps: number) => setSets(prev => prev.map((s, i) => {
    if (i !== index) return s;
    const planned = s.targetReps ?? s.reps;
    return reps >= planned
      ? { ...s, ...clearMissed(s), completed: true }
      : { ...s, failed: true, targetReps: planned, reps, completed: true };
  }));
  const boxRepsOf = (index: number) => (boxReps?.box === setKey(sets[index]) ? boxReps.reps : sets[index].targetReps ?? sets[index].reps);
  const saveDoneReps = (reps: number) => {
    if (!missedFor) return;
    const { index, after } = missedFor;
    const wasCompleted = sets[index].completed;
    recordBox(index, reps);
    setMissedFor(null);
    if (!wasCompleted) after?.();
  };
  const renderMissedDialog = () => {
    const set = missedFor ? sets[missedFor.index] : undefined;
    if (!set) return null;
    const planned = set.targetReps ?? set.reps;
    return (
      <Dialog open onOpenChange={open => { if (!open) setMissedFor(null); }}>
        <DialogContent className="max-w-xs rounded-xl">
          <DialogHeader>
            <DialogTitle>Reps réellement faites</DialogTitle>
            <DialogDescription>{set.exerciseName} · {set.weight} kg · prévu {planned}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: planned + 1 }).map((_, n) => (
              <button
                key={n}
                type="button"
                onClick={() => saveDoneReps(n)}
                className="min-h-11 rounded-lg bg-secondary text-base font-mono font-semibold text-foreground active:bg-accent-blue/20"
              >
                {n}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    );
  };

  const updateSet = (index: number, field: 'reps' | 'weight', value: string) => {
    // A field left momentarily empty must NOT commit to 0 right away — that would force the
    // input back to "0" on every keystroke and fight her typing. Left truly empty on blur, it
    // finalizes to 0 instead (see finalizeWeightOnBlur/finalizeSimpleWeightOnBlur/
    // finalizeRepsOnBlur) — 0kg is a legitimate value on any exercise, not just bodyweight
    // ones, so it must stay displayed once committed.
    // Série échouée : un nombre égal ou supérieur au prévu est refusé, le champ revient à
    // la dernière valeur acceptée.
    if (field === 'reps' && value !== '' && !isAllowedReps(sets[index], parseInt(value.replace(',', '.'), 10) || 0)) {
      setRepsDraft(prev => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
      return;
    }
    if (field === 'weight') {
      // Track exactly what she's typing, independent of the committed number below — a
      // controlled <input value={sets[i].weight}> would otherwise get reformatted back to a
      // bare number on every keystroke: "90," parses fine to 90 and immediately re-renders
      // as "90", deleting the decimal separator before she can type the digits after it.
      // Cleared on blur (finalizeWeightOnBlur/finalizeSimpleWeightOnBlur) so the field falls
      // back to showing the canonical committed number once she's done.
      setWeightDraft(prev => ({ ...prev, [index]: value }));
    } else {
      setRepsDraft(prev => ({ ...prev, [index]: value }));
    }
    if (value === '') return;
    // La valeur d'avant la saisie, pour répercuter l'écart quand on quitte le champ.
    editStartRef.current[`${index}:${field}`] ??= sets[index][field];
    const updated = [...sets];
    if (field === 'weight') {
      const parsed = parseFloat(value.replace(',', '.')) || 0;
      // The mobile numeric keypad for <input type="number"> rarely offers a minus key, so
      // she can't just type "-20" — instead, the +/- toggle button sets the sign and this
      // preserves it while she types the magnitude (onFocus selects-all, so each edit here
      // sees a bare digit string with no sign of its own). An explicitly typed "-" (on
      // devices whose keypad does have one) always wins over the preserved sign.
      const typedNegative = value.trim().startsWith('-');
      const wasNegative = updated[index].weight < 0;
      updated[index][field] = typedNegative ? parsed : (wasNegative ? -Math.abs(parsed) : parsed);
    } else {
      updated[index][field] = parseInt(value.replace(',', '.'), 10) || 0;
    }
    setSets(updated);
  };

  // rpe/failed have no place in the reps/weight-only updateSet above — used by the "Tester
  // un 1RM" ramp rows, and by the 5/3/1 échec button (marking a missed non-AMRAP set).
  const setSetField = (index: number, patch: Partial<Pick<SetLog, 'rpe' | 'failed' | 'reps' | 'targetReps'>>) => {
    setSets(prev => prev.map((s, i) => i === index ? { ...s, ...patch } : s));
    // Des reps imposées (échec posé ou retiré) remplacent aussi ce qui était en cours de saisie.
    if ('reps' in patch) {
      setRepsDraft(prev => {
        if (!(index in prev)) return prev;
        const next = { ...prev };
        delete next[index];
        return next;
      });
    }
  };

  // Tractions/dips: a negative weight materializes band/machine assistance. Toggling from
  // exactly 0 has nothing to negate (-0 === 0), which read as "the button does nothing" —
  // jump to -1 instead so the switch to assisted mode is always visible; she then edits
  // the magnitude via the weight field, sign preserved by updateSet above.
  const toggleWeightSign = (index: number) => {
    const updated = [...sets];
    const w = updated[index].weight;
    updated[index].weight = w === 0 ? -1 : -w;
    setSets(updated);
  };

  const takeEditStart = (index: number, field: 'reps' | 'weight'): number | undefined => {
    const before = editStartRef.current[`${index}:${field}`];
    delete editStartRef.current[`${index}:${field}`];
    return before;
  };

  // Champ quitté : vide, il vaut 0 ; modifié, le même écart descend sur les séries suivantes.
  const finalizeWeightOnBlur = (index: number, rawValue: string) => {
    const before = takeEditStart(index, 'weight');
    const row = sets[index];
    let updated = sets;
    if (rawValue.trim() === '') updated = sets.map((s, i) => (i === index ? { ...s, weight: 0 } : s));
    else if (before !== undefined) updated = propagateEdit(sets, index, 'weight', before, dropRuleFor(row.exerciseId, row.exerciseName));
    setSets(updated);
    // Les saisies en cours des lignes recalculées ne doivent pas masquer la nouvelle valeur.
    setWeightDraft(prev => Object.fromEntries(Object.entries(prev).filter(([i]) => Number(i) !== index && updated[Number(i)] === sets[Number(i)])));
  };

  // Same "empty finalizes to 0 instead of a stale value" fix, for weight fields that never
  // propagate forward (warm-up rows, the 1RM-test ramp, 5/3/1 rows).
  const finalizeSimpleWeightOnBlur = (index: number, rawValue: string) => {
    setWeightDraft(prev => {
      if (!(index in prev)) return prev;
      const next = { ...prev };
      delete next[index];
      return next;
    });
    const before = takeEditStart(index, 'weight');
    if (rawValue.trim() !== '') {
      // Un drop set retouché à la main n'est plus recalculé.
      if (before !== undefined && sets[index].dropSetStage && sets[index].weight !== before) {
        setSets(sets.map((s, i) => (i === index ? { ...s, manualWeight: true } : s)));
      }
      return;
    }
    const updated = [...sets];
    updated[index] = { ...updated[index], weight: 0 };
    setSets(updated);
  };

  // Mirrors finalizeSimpleWeightOnBlur for reps fields — updateSet's guard above (no-op on a
  // transiently-empty value) leaves a truly-abandoned edit uncommitted, so it's finalized to 0
  // here on blur instead.
  const finalizeRepsOnBlur = (index: number, rawValue: string) => {
    setRepsDraft(prev => {
      if (!(index in prev)) return prev;
      const next = { ...prev };
      delete next[index];
      return next;
    });
    const before = takeEditStart(index, 'reps');
    if (rawValue.trim() !== '') {
      const row = sets[index];
      const template = selectedType?.exercises.find(e => e.id === row.exerciseId);
      // Échauffements, test 1RM et méthodes ont leurs propres reps : rien à répercuter.
      if (before === undefined || row.isWarmup || row.isTestMax || (template && getEffectiveMethod(template))) return;
      const rule = dropRuleFor(row.exerciseId, row.exerciseName);
      setSets(propagateEdit(sets, index, 'reps', before, rule));
      setRepsDraft({});
      return;
    }
    const updated = [...sets];
    updated[index] = { ...updated[index], reps: 0 };
    setSets(updated);
  };

  // Seules les séries de travail ordinaires font suivre leur changement aux suivantes.
  const editSpreads = (index: number) => {
    const row = sets[index];
    const template = selectedType?.exercises.find(e => e.id === row.exerciseId);
    return !row.isWarmup && !row.isTestMax && !row.dropSetStage && !(template && getEffectiveMethod(template));
  };
  // − et + de « Série en cours » : le même effet qu'une saisie dans la carte.
  const stepSet = (index: number, field: 'weight' | 'reps', direction: 1 | -1) => {
    const row = sets[index];
    // Séance libre : le premier « + » part du chiffre gris, celui de la dernière fois.
    const work = sets.filter((s, i) => i <= index && s.exerciseId === row.exerciseId && !s.isWarmup && !s.dropSetStage).length - 1;
    const hint = field === 'reps' && direction > 0 && !row.reps ? Number(repsHint(index, work)) : 0;
    const template = selectedType?.exercises.find(e => e.id === row.exerciseId);
    const tags = template ? getEffectiveTags(template) : row;
    const value = hint || stepField(row, field, direction, weightStepOf(row, tags.equipment, direction));
    const before = takeEditStart(index, field) ?? row[field];
    if (value === undefined) return;
    const edited = sets.map((s, i) => (i === index ? { ...s, [field]: value } : s));
    setSets(editSpreads(index) ? propagateEdit(edited, index, field, before, dropRuleFor(row.exerciseId, row.exerciseName)) : edited);
    (field === 'weight' ? setWeightDraft : setRepsDraft)({});
  };

  // Weight defaults to 0 whenever nothing meaningful has been entered yet, so an
  // untouched-looking field actually displays "0" until she taps it — selecting that "0"
  // (the old behavior, select-all) still meant noticing and deleting it before typing,
  // mid-set, one-handed. Clearing it outright when it's still 0 makes the field genuinely
  // empty and ready to type into; a real (non-zero) value still gets select()'d as before,
  // which is what updateSet's sign-preservation above expects (it reads the edit as a bare
  // digit string with no sign of its own).
  const onWeightFocus = (e, index: number) => {
    if (sets[index].weight === 0) {
      e.target.value = '';
      // Keeps the field blank across any re-render that happens while she's still
      // focused but hasn't typed anything yet (the imperative clear above only touches
      // this one DOM write) — otherwise the controlled value snaps back to "0".
      setWeightDraft(prev => ({ ...prev, [index]: '' }));
    } else {
      e.target.select();
    }
  };

  // Séance libre : la série suivante d'un exercice. Les reps sont celles de la série d'avant (vides
  // si elle l'est encore) ; la charge est celle de la même série la dernière fois, sauf si elle
  // vient de changer de charge aujourd'hui.
  const nextFreeSet = (own: SetLog[]): SetLog => {
    const work = own.filter(s => !s.isWarmup && !s.dropSetStage);
    const last = work[work.length - 1] ?? own[own.length - 1];
    const weights = freeLast(last)?.weights ?? [];
    const planned = weights[work.length];
    const changed = weights[work.length - 1] !== undefined && last.weight !== weights[work.length - 1];
    return {
      exerciseId: last.exerciseId, exerciseName: last.exerciseName, setNumber: work.length + 1,
      reps: work.length ? last.reps : 0, weight: planned === undefined || changed ? last.weight : planned, completed: false,
      timed: last.timed, equipment: last.equipment, unilateral: last.unilateral,
      supersetGroupId: last.supersetGroupId, supersetRole: last.supersetRole,
    };
  };

  const addFreeExercise = () => {
    const id = `temp-${Date.now()}`;
    setSets(prev => [...prev, { exerciseId: id, exerciseName: UNNAMED_EXERCISE, setNumber: 1, reps: 0, weight: 0, completed: false }]);
    setRenamingExerciseId(id);
    openExercise(id);
  };

  // Nom choisi ou matériel changé : la charge de la dernière fois se remplit, série par série.
  const setFreeExercise = (exerciseId: string, tags: ExerciseTags) => {
    const { exerciseName, equipment, unilateral } = tags;
    const last = freeLast(tags);
    setMachineChoices(prev => { const next = { ...prev }; delete next[exerciseId]; return next; });
    setTagOverrides(prev => ({ ...prev, [exerciseId]: { equipment, unilateral } }));
    setRenamingExerciseId(null);
    setSets(prev => {
      const started = prev.some(s => s.exerciseId === exerciseId && s.completed);
      const renamed = prev.map(s => (s.exerciseId !== exerciseId ? s : {
        ...s, exerciseName, equipment, unilateral, ...(started ? {} : { timed: last?.timed || undefined }),
      }));
      return reweightExercise(renamed, exerciseId, i => last?.weights[i] ?? last?.weights[last.weights.length - 1] ?? 0, {
        rule: { config: getDropSetConfig(undefined) },
        barbell: equipment === 'barre' || /barre/i.test(exerciseName),
      });
    });
    setWeightDraft({});
  };

  // Valider sans reps enregistrerait une série vide : le curseur va sur la case à remplir.
  const askMissingReps = (idxs: number[]): boolean => {
    const missing = free ? idxs.find(i => !sets[i].completed && !sets[i].reps) : undefined;
    setRepsMissing(missing ?? null);
    if (missing === undefined) return false;
    (document.querySelector<HTMLInputElement>(`[data-dock] [data-reps="${missing}"]`) ?? document.querySelector<HTMLInputElement>(`[data-reps="${missing}"]`))?.focus();
    return true;
  };

  // Le chiffre gris : les reps de la même série la dernière fois.
  const repsHint = (index: number, position: number): string | undefined => {
    const reps = free && !sets[index].dropSetStage ? freeLast(sets[index])?.reps[position] : undefined;
    return reps ? String(reps) : undefined;
  };

  // Add extra set to an exercise
  const addSetToExercise = (exerciseId: string, exerciseName: string) => {
    const existingSets = sets.filter(s => s.exerciseId === exerciseId);
    const lastSet = setToCopy(existingSets);
    let insertIndex = sets.length;
    for (let i = sets.length - 1; i >= 0; i--) {
      if (sets[i].exerciseId === exerciseId) { insertIndex = i + 1; break; }
    }
    // The effective (override-aware) tags, not the last set's — a free/temp exercise with
    // no template entry falls back to whatever the last set already carried.
    if (free) {
      setSets([...sets.slice(0, insertIndex), nextFreeSet(existingSets), ...sets.slice(insertIndex)]);
      return;
    }
    const templateEx = selectedType?.exercises.find(e => e.id === exerciseId);
    const effectiveTags = templateEx ? getEffectiveTags(templateEx) : tagOverrides[exerciseId] ?? { equipment: lastSet?.equipment, unilateral: lastSet?.unilateral };

    const newSet: SetLog = {
      exerciseId,
      exerciseName,
      setNumber: existingSets.length + 1,
      reps: lastSet?.amrap ? 0 : (lastSet?.reps || 10),
      weight: lastSet?.weight || 0,
      completed: false,
      amrap: lastSet?.amrap || undefined,
      timed: lastSet?.timed || undefined,
      equipment: effectiveTags.equipment, unilateral: effectiveTags.unilateral,
    };

    const updated = [...sets];
    updated.splice(insertIndex, 0, newSet);
    setSets(updated);
  };

  // Cascades one more drop-set stage below a SPECIFIC series (anchorIdx) — any series,
  // not just the last one. Always computed from that anchor's own weight/reps, never
  // from a previous drop stage, matching getDropSetStage's "always relative to P0/R0"
  // rule. Stays scoped to that anchor's own cascade even if other series (plain or
  // another anchor's drops) sit further down the exercise: it only walks forward while
  // rows are drop-set rows, stopping at the first plain series, which is always the
  // boundary of this cascade since new rows are only ever inserted right after it.
  const addDropSet = (exerciseId: string, exerciseName: string, anchorIdx: number) => {
    const anchor = sets[anchorIdx];
    if (!anchor) return;
    let insertIdx = anchorIdx + 1;
    let stage = 0;
    while (insertIdx < sets.length && sets[insertIdx].exerciseId === exerciseId && sets[insertIdx].dropSetStage) {
      stage = Math.max(stage, sets[insertIdx].dropSetStage!);
      insertIdx++;
    }
    stage += 1;
    const { weight, reps } = dropFrom(sets[insertIdx - 1].weight, anchor.reps, stage, dropRuleFor(exerciseId, exerciseName));
    const newSet: SetLog = {
      exerciseId, exerciseName, setNumber: anchor.setNumber + stage,
      reps, weight, completed: false, dropSetStage: stage,
      equipment: anchor.equipment, unilateral: anchor.unilateral,
      // Carries the anchor's superset membership forward — a drop set on one side of a
      // superset stays attached to that side (never orphaned into a standalone row).
      supersetGroupId: anchor.supersetGroupId, supersetRole: anchor.supersetRole,
    };
    const updated = [...sets];
    updated.splice(insertIdx, 0, newSet);
    setSets(updated);
  };

  // Add new exercise to session
  const addExerciseToSession = () => {
    if (free) { addFreeExercise(); return; }
    const newId = `temp-${Date.now()}`;
    setSets(prev => [...prev, { exerciseId: newId, exerciseName: UNNAMED_EXERCISE, setNumber: 1, reps: 10, weight: 0, completed: false }]);
    setRenamingExerciseId(newId);
    openExercise(newId);
  };
  // Trouvé par la recherche, comme en séance libre : autant de séries que la dernière fois, avec
  // leurs charges et leurs reps. Jamais fait : une série à remplir.
  const nameAddedExercise = (exerciseId: string, { exerciseName, equipment, unilateral }: ExerciseTags) => {
    const last = freeLast({ exerciseName, equipment, unilateral });
    const added = (last?.weights ?? [0]).map((weight, i): SetLog => ({
      exerciseId, exerciseName, setNumber: i + 1, reps: last?.reps[i] || (last?.timed ? 30 : 10), weight, completed: false,
      timed: last?.timed || undefined, equipment, unilateral,
    }));
    setTagOverrides(prev => ({ ...prev, [exerciseId]: { equipment, unilateral } }));
    setRenamingExerciseId(null);
    setSets(prev => prev.flatMap(s => (s.exerciseId === exerciseId ? (s.setNumber === 1 ? added : []) : [s])));
  };

  // Remove a set
  const removeSet = (index: number) => {
    setSets(prev => prev.filter((_, i) => i !== index));
  };

  // Superset-aware counterparts to addSetToExercise/removeSet above — a "round" is one
  // A+B pair (plus each side's own drop-set cascade, if any). Both sides must move
  // together: the render code's aAnchors[i]/bAnchors[i] pairing is positional, so adding
  // or removing only one side would desync every round after it.
  const addSupersetRound = (block: SupersetBlock) => {
    const lastSerie = block.series[block.series.length - 1];
    const aLast = lastSerie ? sets[lastSerie.aIdx] : undefined;
    const bLast = lastSerie ? sets[lastSerie.bIdx] : undefined;
    const aTemplate = selectedType?.exercises.find(e => e.id === block.aId);
    const bTemplate = selectedType?.exercises.find(e => e.id === block.bId);
    const aTags = aTemplate ? getEffectiveTags(aTemplate) : tagOverrides[block.aId] ?? { equipment: aLast?.equipment, unilateral: aLast?.unilateral };
    const bTags = bTemplate ? getEffectiveTags(bTemplate) : tagOverrides[block.bId] ?? { equipment: bLast?.equipment, unilateral: bLast?.unilateral };
    const newA: SetLog = {
      exerciseId: block.aId, exerciseName: block.aName,
      setNumber: sets.filter(s => s.exerciseId === block.aId).length + 1,
      reps: aLast?.amrap ? 0 : (aLast?.reps || 10),
      weight: aLast?.weight || 0,
      completed: false,
      amrap: aLast?.amrap || undefined,
      timed: aLast?.timed || undefined,
      supersetGroupId: block.groupId, supersetRole: 'A',
      equipment: aTags.equipment, unilateral: aTags.unilateral,
    };
    const newB: SetLog = {
      exerciseId: block.bId, exerciseName: block.bName,
      setNumber: sets.filter(s => s.exerciseId === block.bId).length + 1,
      reps: bLast?.amrap ? 0 : (bLast?.reps || 10),
      weight: bLast?.weight || 0,
      completed: false,
      amrap: bLast?.amrap || undefined,
      timed: bLast?.timed || undefined,
      supersetGroupId: block.groupId, supersetRole: 'B',
      equipment: bTags.equipment, unilateral: bTags.unilateral,
    };
    // Appended right after the group's last existing entry (whichever side that is) —
    // nothing follows either new anchor, so dropsAfter's forward scan naturally finds no
    // drops for them yet, regardless of how the two sides happen to be interleaved above.
    const groupIdxs = sets.map((_, i) => i).filter(i => sets[i].supersetGroupId === block.groupId);
    const insertAt = groupIdxs.length > 0 ? Math.max(...groupIdxs) + 1 : sets.length;
    const updated = [...sets];
    updated.splice(insertAt, 0, ...(free
      ? [nextFreeSet(sets.filter(s => s.exerciseId === block.aId)), nextFreeSet(sets.filter(s => s.exerciseId === block.bId))]
      : [newA, newB]));
    setSets(updated);
  };

  const removeSupersetRound = (serie: SupersetBlock['series'][number]) => {
    const idxs = new Set([serie.aIdx, ...serie.aDropIdxs, serie.bIdx, ...serie.bDropIdxs]);
    setSets(prev => prev.filter((_, i) => !idxs.has(i)));
  };

  // Renames an exercise for this session only — used both for temp exercises (freely
  // named) and for regular ones (e.g. picking which variant of "Hack squat ou leg press"
  // she actually did today, or swapping to a completely different exercise mid-session).
  // The WorkoutType template is never touched; only this live `sets` array, which is what
  // every card/history lookup below reads its name from.
  const updateExerciseName = (exerciseId: string, name: string) => {
    // Ouvrir le champ et le refermer sans rien changer ne doit rien réécrire.
    if (sets.find(s => s.exerciseId === exerciseId)?.exerciseName === name) return;
    // Equipment/unilatéral get a fresh guess from the NEW name (same detectEquipmentFromName
    // used for a Réglages rename) instead of carrying over whatever the OLD exercise had —
    // renaming "Triceps poulie" to "Pec deck" must not leave "poulie" pre-filled on an
    // exercise that has nothing to do with a poulie. No keyword match in the new name (as
    // with "Pec deck") means it comes out genuinely empty, ready for her to set by hand.
    const detectedEquipment = detectEquipmentFromName(name);
    const detectedUnilateral = detectUnilateralFromName(name) || undefined;
    // Same reasoning applies to weight: it belongs to the exercise she's leaving. Same rule as
    // at session start for `name`; warm-ups and drop sets are recomputed from it.
    const template = selectedType?.exercises.find(e => e.id === exerciseId);
    const history = selectedType ? historyFor(selectedType.id, name, !!detectedUnilateral) : undefined;
    const fallback = configuredWeight(exerciseId, name);
    setSets(prev => reweightExercise(
      prev.map(s => (s.exerciseId === exerciseId ? { ...s, exerciseName: name, equipment: detectedEquipment, unilateral: detectedUnilateral } : s)),
      exerciseId, i => historyWeight(history, i) ?? fallback,
      {
        rule: { config: getDropSetConfig(template?.dropSet), ratios: history?.dropRatios },
        barbell: detectedEquipment === 'barre' || /barre/i.test(name),
        warmups: history?.warmups,
      },
    ));
    // The équipement chip/button she actually sees (renderTagChips)
    // reads getEffectiveTags(templateEx) — tagOverrides if set, else the Réglages
    // template's own default — never the sets[] fields above. Without also replacing
    // the override here, a real (non-temp) exercise's chip would keep showing the OLD
    // exercise's Réglages default (e.g. "poulie") no matter what the sets themselves say.
    setMachineChoices(prev => { const next = { ...prev }; delete next[exerciseId]; return next; });
    setTagOverrides(prev => ({ ...prev, [exerciseId]: { equipment: detectedEquipment, unilateral: detectedUnilateral } }));
  };

  // Unlike updateExerciseName above, this persists to the WorkoutType template itself
  // (not just the live session) — the whole point is that the note survives past this
  // session and resurfaces at the start of the next one for the same exercise.
  const setExerciseReminderNote = (exerciseId: string, note: string | undefined) => {
    const workoutTypes = data.workoutTypes.map(t => ({
      ...t,
      exercises: t.exercises.map(ex => ex.id === exerciseId ? { ...ex, reminderNote: note } : ex),
    }));
    onUpdateData({ workoutTypes });
    // selectedType is a snapshot taken at startWorkout(), not a live view of
    // data.workoutTypes — without this, the banner/icon wouldn't update until the
    // session restarts even though the note already persisted correctly above.
    setSelectedType(prev => prev ? {
      ...prev,
      exercises: prev.exercises.map(ex => ex.id === exerciseId ? { ...ex, reminderNote: note } : ex),
    } : prev);
  };

  // Marque la série comme vrai 1RM (RPE 9-10) : il n'entre dans l'historique qu'à l'enregistrement
  // de la séance, avec la charge finale de la série (voir trueMaxEntries). Then — only when
  // this exercise has a method whose Training Max no longer matches — offers to update it
  // (never automatic, see item 5 design note in the conversation this feature came from).
  const confirmTrueOneRM = (exerciseId: string, globalIdx: number, weight: number) => {
    setSets(prev => prev.map((s, i) => (i === globalIdx ? { ...s, trueMax: true, completed: true } : s)));
    // Un autre test dans la même séance repart de ce maximum.
    setTestMaxTargetDraft(prev => ({ ...prev, [exerciseId]: String(Math.abs(weight)) }));
    setTestMaxAssisted(prev => ({ ...prev, [exerciseId]: weight < 0 }));

    const templateEx = selectedType?.exercises.find(e => e.id === exerciseId);
    const currentTM = templateEx?.method?.trainingMax;
    // Le TM s'exprime comme les charges des séries : sur le poids ajouté (`weight`), pas sur
    // le total enregistré avec le poids du corps. Rien à proposer pour un maximum assisté.
    if (currentTM !== undefined && weight > 0) {
      const newTM = estimateTrainingMax(weight);
      if (Math.abs(newTM - currentTM) >= 0.5) {
        setTmPrompts([{ exerciseId, currentTM, newTM, reason: 'trueOneRM' }]);
      }
    }
  };

  const confirmedTrueMaxes = (list: SetLog[]) => list
    .filter(s => s.trueMax && s.completed && !s.failed && s.reps === 1)
    .map(({ exerciseName, weight }) => ({ exerciseName, weight }));

  const trueMaxEntries = (date: string) => [...keptTrueMaxes, ...confirmedTrueMaxes(sets)]
    .map((s, i) => ({
      id: `true1rm-${Date.now()}-${i}`,
      date,
      exerciseName: splitEquipmentVariant(s.exerciseName).base,
      weight: computeEffectiveLoadAtOneRep({ weight: s.weight, exerciseName: s.exerciseName }, resolveBodyWeightAtDate(data.bodyWeightLogs, date)),
    }));

  // Répondre à la proposition : baisser le TM, ou le garder. Après un échec, les deux
  // réponses notent la date, et le décompte des échecs de suite repart de là.
  const answerTmPrompt = (lower: boolean) => {
    if (!tmUpdatePrompt) return;
    const { exerciseId, newTM, reason } = tmUpdatePrompt;
    const answeredOn = localToday();
    // Après un échec en 5/3/1, le même mouvement placé dans une autre séance suit aussi.
    const target = data.workoutTypes.flatMap(t => t.exercises).find(e => e.id === exerciseId);
    const twinKey = reason === 'failedSet' && target?.method?.type === '531' ? fiveThreeOneMovementKey(target) : null;
    const patchExercise = (ex: Exercise) => {
      const concerned = ex.id === exerciseId || (twinKey !== null && ex.method?.type === '531' && fiveThreeOneMovementKey(ex) === twinKey);
      if (!concerned || !ex.method) return ex;
      const method = { ...ex.method, ...(lower ? { trainingMax: newTM } : {}), ...(reason === 'failedSet' && ex.method.type === '531' ? { tmReviewedAt: answeredOn } : {}) };
      return { ...ex, method };
    };
    onUpdateData({ workoutTypes: data.workoutTypes.map(t => ({ ...t, exercises: t.exercises.map(patchExercise) })) });
    // Same reason as setExerciseReminderNote above: selectedType is a snapshot, not live.
    setSelectedType(prev => prev ? { ...prev, exercises: prev.exercises.map(patchExercise) } : prev);
    dismissTmPrompt();
  };
  const applyTmUpdate = () => answerTmPrompt(true);
  const keepTmPrompt = () => (tmUpdatePrompt?.reason === 'failedSet' ? answerTmPrompt(false) : dismissTmPrompt());

  // Charge radicalement différente : mise à part sans attendre de réponse. Tant qu'elle n'a pas
  // répondu, une ligne le dit ; « Non, même machine » reste discret, c'est l'exception.
  const renderOtherMachine = (exerciseId: string, name?: string) => {
    const load = unusual.get(exerciseId);
    if (!load || machineChoices[exerciseId] !== undefined) return null;
    const noun = machineNoun(load.set);
    const label = otherMachineLabel(load.set);
    const kg = (n: number) => String(n).replace('.', ',');
    const last = lastOnOtherMachine(freeSource, load.set, load.weight);
    // Un jour passé rempli après coup ne change pas la machine d'aujourd'hui.
    const again = freeSource.length === data.sessions.length && becomesUsual(freeSource, load.set, load.weight);
    const keep = () => {
      setUsualUndo({ exerciseId, before: data.sessions, message: 'Machine habituelle changée' });
      onUpdateData({ sessions: makeUsual(data.sessions, load.set, load.weight) });
      chooseMachine(exerciseId, false);
    };
    // Moitié ou double : d'abord un côté à la fois, puis une autre machine, puis un simple écart.
    // Côté déjà changé pour cette séance : c'est répondu, on ne le redemande pas dans l'autre sens.
    const override = tagOverrides[exerciseId];
    const planned = selectedType?.exercises.find(e => e.id === exerciseId);
    const side = override && !!override.unilateral !== !!planned?.unilateral ? null : sideGuess(load);
    const answerSide = () => {
      // Les séances d'avant mises à part à ce poids l'avaient été pour la même raison.
      const settle = (sessions: SessionLog[]) => backFromApart(sessions, freeSource, load.set, load.weight, side === 'now');
      if (side === 'before') {
        setUsualUndo({ exerciseId, before: data.sessions, message: 'Séances d’avant passées en unilatéral' });
        onUpdateData({ sessions: settle(pastUnilateral(data.sessions, freeSource, load.set, load.weight)) });
        chooseMachine(exerciseId, false);
        return;
      }
      // Les séries déjà validées aussi : elles ont été faites de la même façon.
      const to = side === 'now' ? asUnilateral(load.set) : { ...load.set, unilateral: undefined };
      const tags = { equipment: to.equipment, unilateral: to.unilateral };
      setUsualUndo({
        exerciseId, before: data.sessions, message: side === 'now' ? 'Passé en unilatéral' : 'Passé des deux côtés',
        side: { tags: sets.filter(s => s.exerciseId === exerciseId).map(({ equipment, unilateral }) => ({ equipment, unilateral })), override },
      });
      const settled = settle(data.sessions);
      if (settled.some((s, i) => s !== data.sessions[i])) onUpdateData({ sessions: settled });
      // Matériel changé en cours d'exercice : la carte garde celui des séries qui restent.
      const live = liveSetOf(exerciseId);
      if (live && sameMachineKind(live, load.set)) setTagOverrides(prev => ({ ...prev, [exerciseId]: tags }));
      setSets(prev => prev.map(s => (s.exerciseId === exerciseId && sameMachineKind(s, load.set) ? { ...s, ...tags } : s)));
    };
    const sideText = { now: 'Oui, en unilatéral', before: 'Oui, avant c’était en unilatéral', both: 'Oui, des deux côtés' };
    const sideQuestion = side && {
      now: 'environ la moitié. C’est en unilatéral ?',
      before: 'environ le double. Avant, c’était en unilatéral ?',
      both: 'environ le double. C’est des deux côtés ?',
    }[side];
    const main = 'min-h-11 flex-1 whitespace-nowrap rounded-lg bg-accent-blue px-2 text-sm font-semibold text-background';
    const minor = 'min-h-11 shrink-0 px-2 text-xs text-muted-foreground';
    return (
      <div role="group" aria-label={`${label}, ${load.set.exerciseName}`} className="mb-2 rounded-xl bg-accent-blue/10 px-3 pb-1 pt-2.5">
        <p className="text-xs text-foreground">
          {name && <strong className="font-semibold">{name} : </strong>}
          {again
            ? `3 fois de suite vers ${kg(load.weight)} kg. C’est ta nouvelle ${noun} habituelle ?`
            : `${kg(load.weight)} kg au lieu de ${kg(load.usual)}${sideQuestion ? `, ${sideQuestion}` : `. Tu es sur une autre ${noun} ?`}`}
          {/* En superset, la carte n'a pas de ligne « Dernière ». */}
          {name && last && ` Dernière fois : ${kg(last.weight)} kg × ${last.reps}.`}
        </p>
        {side && !again ? (
          <div className="mt-2">
            <button type="button" onClick={answerSide} className={`${main} w-full`}>{sideText[side]}</button>
            <div className="mt-1 flex items-center justify-between gap-1">
              <button type="button" onClick={() => chooseMachine(exerciseId, true)} className="min-h-11 px-2 text-sm text-accent-blue">Non, autre {noun}</button>
              <button type="button" onClick={() => chooseMachine(exerciseId, false)} className={minor}>Non, juste plus {load.weight < load.usual ? 'léger' : 'lourd'}</button>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex items-center gap-1">
            <button type="button" onClick={() => (again ? keep() : chooseMachine(exerciseId, true))} className={main}>
              {again ? 'Oui, c’est la nouvelle' : 'Oui, compter à part'}
            </button>
            <button type="button" onClick={() => chooseMachine(exerciseId, again)} className={minor}>
              {again ? 'Non' : 'Non, la même'}
            </button>
          </div>
        )}
        {side && again && <button type="button" onClick={answerSide} className="min-h-11 w-full px-2 text-sm text-accent-blue">{sideText[side].replace('Oui', 'Non')}</button>}
      </div>
    );
  };

  // The tags actually in effect for this session — the session-only override if she set
  // one, otherwise the exercise's planned default from Réglages. Used both to display the
  // current unilatéral/équipement state and to stamp every newly-created SetLog.
  const getEffectiveTags = (ex: Exercise): { equipment?: ExerciseEquipment; unilateral?: boolean } =>
    tagOverrides[ex.id] ?? { equipment: ex.equipment, unilateral: ex.unilateral };

  // Session-only — see tagOverrides above. Seeds from the exercise's current default the
  // first time she touches it, so toggling just one field (e.g. unilatéral) doesn't lose
  // the other (e.g. an already-different equipment override).
  const updateTagOverride = (ex: Exercise, patch: Partial<{ equipment: ExerciseEquipment; unilateral: boolean }>) => {
    // Séance libre : tant que rien n'est fait ni saisi, un autre matériel reprend sa propre charge.
    const own = sets.filter(s => s.exerciseId === ex.id);
    if (free && own.length && !own.some(s => s.completed || s.manualWeight)) {
      const tags = { exerciseName: own[0].exerciseName, equipment: own[0].equipment, unilateral: own[0].unilateral, ...patch };
      if (freeLast(tags)) { setFreeExercise(ex.id, tags); return; }
    }
    // Un autre matériel change la question : la réponse d'avant ne vaut plus.
    if ('equipment' in patch) setMachineChoices(prev => { const next = { ...prev }; delete next[ex.id]; return next; });
    setTagOverrides(prev => ({
      ...prev,
      [ex.id]: { ...(prev[ex.id] ?? { equipment: ex.equipment, unilateral: ex.unilateral }), ...patch },
    }));
    // Changing the equipment mid-session must also reach the sets already built for this
    // exercise — otherwise the badge shows the new value while every SetLog still carries
    // the stale one. Completed sets are already logged and stay untouched (they reflect
    // what she actually did), same rule as propagateWeightOnBlur/finalizeWeightOnBlur.
    setSets(prev => prev.map(s => (s.exerciseId === ex.id && !s.completed) ? { ...s, ...patch } : s));
  };

  // « Garder » : le choix de cette séance devient le réglage prévu de l'exercice.
  const keepTags = (ex: Exercise) => {
    const tags = tagOverrides[ex.id];
    if (!tags) return;
    const patch = (e: Exercise) => (e.id === ex.id ? { ...e, equipment: tags.equipment, unilateral: tags.unilateral } : e);
    const workoutTypes = data.workoutTypes.map(t => ({ ...t, exercises: t.exercises.map(patch) }));
    // Déjà appliqué aux séries à faire : l'effet de `programRef` ne doit pas réécrire les séries faites.
    programRef.current = workoutTypes;
    onUpdateData({ workoutTypes });
    setSelectedType(prev => (prev ? { ...prev, exercises: prev.exercises.map(patch) } : prev));
    setTagOverrides(prev => { const next = { ...prev }; delete next[ex.id]; return next; });
  };

  // Default target-1RM for an exercise: the latest confirmed true 1RM for this movement if
  // any, otherwise reverse-derived from the current TM (TM = 1RM * 0.9). Used to pre-fill
  // the "Jour de test" bulk screen below. Always on the same axis as the set weights: for
  // tractions/dips/muscle up that is the ADDED load, not the stored total (negative =
  // assisted). undefined leaves the field empty — nothing safe to suggest.
  const getDefaultTestMaxTarget = (ex: Exercise): number | undefined => {
    const { base: movement, variantLabel } = splitEquipmentVariant(ex.name);
    const bodyweight = isBodyweightOptionalExercise(ex.name);
    // Un exercice assisté (élastique, machine) ne se déduit pas d'un 1RM lesté : seulement
    // d'un 1RM assisté, sinon de la plus faible assistance déjà réussie sur cet exercice.
    const assisted = bodyweight && (ex.equipment === 'machine' || ['assisté', "à l'élastique", 'à la machine'].includes(variantLabel ?? ''));
    // Un vrai 1RM vaut pour la barre (ou le poids du corps), pas pour des haltères, une Smith…
    const latestTrue = !countsAsTrueOneRepMax(ex) ? undefined : (data.trueOneRepMaxes || [])
      .filter(t => t.exerciseName === movement)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const fromTrue = latestTrue && trueOneRepMaxDisplayWeight(latestTrue, data.bodyWeightLogs);
    if (assisted) {
      if (fromTrue !== undefined && fromTrue < 0) return fromTrue;
      const succeeded = data.sessions.flatMap(s => s.sets)
        .filter(s => s.exerciseName === ex.name && s.completed && !s.failed && !s.isWarmup && !s.dropSetStage && s.weight < 0)
        .map(s => s.weight);
      return succeeded.length ? Math.max(...succeeded) : undefined;
    }
    if (fromTrue !== undefined) return fromTrue !== 0 ? fromTrue : undefined;
    const method = ex.method as FiveThreeOneMethod | undefined;
    return method && method.trainingMax > 0 ? Math.round((method.trainingMax / 0.9) * 10) / 10 : undefined;
  };

  // La charge cible saisie, signée ; null tant qu'elle ne permet pas de lancer un test. Au
  // poids du corps, 0 (strict) et le négatif (assisté) sont des cibles valables.
  const getTestMaxTarget = (ex: Exercise): number | null => {
    const value = parseFloat((testMaxTargetDraft[ex.id] ?? '').replace(',', '.'));
    if (!Number.isFinite(value)) return null;
    if (!isBodyweightOptionalExercise(ex.name)) return value > 0 ? value : null;
    return testMaxAssisted[ex.id] ? 0 - Math.abs(value) : value;
  };

  const resetTestTargets = () => { setKeptTrueMaxes([]); setTestMaxTargetDraft({}); setTestMaxAssisted({}); };

  // "Jour de test" — opens the bulk screen (mode 'testMaxSetup') listing every Force
  // exercise in this session, pre-checked, each pre-filled with its own default target.
  // Nothing starts yet: confirmTestDaySetup below does that once she's reviewed/edited
  // the selection and targets.
  const openTestDaySetup = () => {
    if (!selectedType) return;
    const eligible = selectedType.exercises.filter(offersOneRepMax);
    setTestDaySelected(Object.fromEntries(eligible.map(ex => [ex.id, true])));
    const draft = { ...testMaxTargetDraft };
    const assisted = { ...testMaxAssisted };
    eligible.forEach(ex => {
      if (draft[ex.id]) return;
      const d = getDefaultTestMaxTarget(ex);
      if (d === undefined) {
        draft[ex.id] = '';
      } else if (isBodyweightOptionalExercise(ex.name)) {
        draft[ex.id] = String(Math.abs(d));
        assisted[ex.id] = d < 0;
      } else {
        draft[ex.id] = d > 0 ? String(d) : '';
      }
    });
    setTestMaxTargetDraft(draft);
    setTestMaxAssisted(assisted);
    setMode('testMaxSetup');
  };

  // Starts a ramp for every checked exercise with a valid target, then returns to the
  // session. Reuses startTestMaxRamp as-is (each call is a functional setSets update, so
  // looping over several exercises composes correctly in one synchronous batch).
  const confirmTestDaySetup = () => {
    if (!selectedType) return;
    selectedType.exercises
      .filter(ex => testDaySelected[ex.id] && getTestMaxTarget(ex) !== null)
      .forEach((ex, i) => { startTestMaxRamp(ex); if (i === 0) setOpenKey(ex.id); });
    setMode('recap');
  };

  // Swaps every set belonging to `exerciseId` for `newSets`, keeping them at that
  // exercise's ORIGINAL position in the array rather than appending at the very end —
  // the plain-exercise card's position in "Exercices réguliers" is order-sensitive
  // (see `blocks` below), so a naive filter-then-append made the exercise's whole card
  // jump to the bottom of the list the moment a ramp replaced its normal sets.
  // Un 1RM confirmé ne se perd pas quand ses séries sont remplacées (nouveau test, test annulé, autre méthode).
  const keepTrueMaxes = (exerciseId: string) => {
    const kept = confirmedTrueMaxes(sets.filter(s => s.exerciseId === exerciseId));
    if (kept.length) setKeptTrueMaxes(prev => [...prev, ...kept]);
  };

  const replaceExerciseSets = (prev: SetLog[], exerciseId: string, newSets: SetLog[]): SetLog[] => {
    const firstIdx = prev.findIndex(s => s.exerciseId === exerciseId);
    const withoutExercise = prev.filter(s => s.exerciseId !== exerciseId);
    const insertAt = firstIdx === -1 ? withoutExercise.length : firstIdx;
    return [...withoutExercise.slice(0, insertAt), ...newSets, ...withoutExercise.slice(insertAt)];
  };

  // Replaces this exercise's normal 5/3/1 sets with the ramp — session-only, the
  // WorkoutType template's week/cycle is never touched here (see isTestMax exclusion in
  // handleSummaryComplete below).
  const startTestMaxRamp = (ex: Exercise) => {
    const target = getTestMaxTarget(ex);
    if (target === null) return;
    keepTrueMaxes(ex.id);
    const bodyWeight = resolveBodyWeightAtDate(data.bodyWeightLogs, selectedDate || localToday());
    const plan = target > 0 ? generateRampPlan(target) : generateAssistedRampPlan(
      target, bodyWeight === undefined ? undefined : bodyWeight * bodyweightTonnageFraction(ex.name),
    );
    const tags = getEffectiveTags(ex);
    const rampSets: SetLog[] = plan.map((p, i) => ({
      exerciseId: ex.id, exerciseName: ex.name, setNumber: i + 1,
      reps: p.reps, weight: p.weight, completed: false, isTestMax: true,
      equipment: tags.equipment, unilateral: tags.unilateral,
    }));
    setSets(prev => {
      const own = prev.filter(s => s.exerciseId === ex.id);
      if (!own.some(s => s.isTestMax)) setsBeforeTestRef.current[ex.id] = own.map(({ trueMax, ...s }) => s); // déjà gardé par keepTrueMaxes
      return replaceExerciseSets(prev, ex.id, rampSets);
    });
  };

  // Ajoute au test, juste sous la série concernée, une tentative proposée : plus légère
  // après un échec, plus lourde après une réussite. La charge reste modifiable.
  const addAttempt = (ex: Exercise, afterIdx: number, setNumber: number, plan: { reps: number; weight: number }) => {
    const tags = getEffectiveTags(ex);
    const attempt: SetLog = {
      exerciseId: ex.id, exerciseName: ex.name, setNumber,
      reps: plan.reps, weight: plan.weight, completed: false, isTestMax: true,
      equipment: tags.equipment, unilateral: tags.unilateral,
    };
    setSets(prev => [...prev.slice(0, afterIdx + 1), attempt, ...prev.slice(afterIdx + 1)]);
  };

  // Abandons the ramp and rebuilds this exercise's normal prescribed week sets — she never
  // loses her place in the 5/3/1 program by trying (and backing out of) a test. Uses
  // getEffectiveMethod (not the raw ex.method) so a session-only Cluster/EMOM/Normal
  // override made before starting the test is respected on cancel too, instead of
  // reverting to whatever method the template has configured by default.
  const cancelTestMaxRamp = (ex: Exercise) => {
    // Après une reprise de séance, la photo d'avant test n'existe plus : on reconstruit.
    const restored = setsBeforeTestRef.current[ex.id] ?? rebuildWorkingSets(ex, getEffectiveMethod(ex));
    keepTrueMaxes(ex.id);
    setSets(prev => replaceExerciseSets(prev, ex.id, restored));
  };

  // Available on every exercise regardless of method — 531/Cluster/EMOM derive the
  // working weight from their Training Max, a plain exercise anchors on whatever weight
  // is already prefilled/entered on its own first working set instead. No cap on how many
  // can be added — see src/lib/warmup.ts for the percentage table past 5 stages.
  const getWorkingWeight = (ex: Exercise): number => {
    const method = getEffectiveMethod(ex);
    if (method?.type === '531') return getWeekSets(method.trainingMax, method.currentWeek)[0]?.weight ?? 0;
    if (method?.type === 'cluster') {
      const { miniSeries } = getClusterConfig(method);
      return getMiniSeriesWeight(method.trainingMax, miniSeries[0]?.percentage ?? 0.9);
    }
    if (method?.type === 'emom') {
      const { percentage } = getEmomConfig(method);
      return getEmomWeight(method.trainingMax, percentage);
    }
    const firstWorkingSet = sets.find(s => s.exerciseId === ex.id && !s.isWarmup);
    return firstWorkingSet?.weight ?? 0;
  };

  // Warm-up reps default to the exercise's own working reps (coach guidance: same reps as
  // the work sets primes the nervous system for the exact rep range, as long as it never
  // goes to failure) — not a fixed number.
  const getWorkingReps = (ex: Exercise): number => {
    const method = getEffectiveMethod(ex);
    if (method?.type === '531') return parseInt(getWeekSets(method.trainingMax, method.currentWeek)[0]?.reps) || 5;
    if (method?.type === 'cluster') {
      const { miniSeries } = getClusterConfig(method);
      return miniSeries[0]?.reps ?? 5;
    }
    if (method?.type === 'emom') {
      const { repsPerMinute } = getEmomConfig(method);
      return repsPerMinute ?? 5;
    }
    const firstWorkingSet = sets.find(s => s.exerciseId === ex.id && !s.isWarmup);
    return firstWorkingSet?.reps || (free && firstWorkingSet && freeLast(firstWorkingSet)?.reps[0]) || 5;
  };

  // The FIRST "+ Échauffement" tap for an exercise generates a full, sensible ramp in one
  // go (see getRecommendedWarmupCount) — every stage computed from the percentage table,
  // same as before. After that, + only ever APPENDS one more stage, a copy of the
  // previous one (she adjusts it by hand), and the trash icon only ever REMOVES one — neither ever
  // recomputes an existing stage's weight/reps/completed. Real bug this replaced: the old
  // design reshuffled every stage's percentage-of-working-weight figure whenever the count
  // changed (the coach protocol was designed as a fixed-size table), so an already-
  // displayed — sometimes already validated — weight could visibly change after adding or
  // removing a stage. She'd rather start from a good default and adjust by hand than have
  // the app second-guess something already logged.
  const addWarmupSet = (ex: Exercise) => {
    const tags = getEffectiveTags(ex);
    const existingWarmups = sets.filter(s => s.exerciseId === ex.id && s.isWarmup);

    if (existingWarmups.length === 0) {
      const workingWeight = getWorkingWeight(ex);
      const workingReps = getWorkingReps(ex);
      // "Barbell" means tagged équipement barre, or the word "barre" in the exercise's own
      // name (untagged exercises have no other way to signal it). Only the first stage is
      // ever overridden (always the empty bar) — every other stage uses the plain
      // percentage-of-working-weight formula and roundWeightSmart rounding, same as any
      // other exercise.
      const isBarbell = tags.equipment === 'barre' || /barre/i.test(ex.name);
      const percentages = getWarmupPercentages(getRecommendedWarmupCount(workingWeight));
      const roundedWeights = percentages.map(p => roundWeightSmart(workingWeight * p));
      const weights = isBarbell ? applyBarbellFirstStage(roundedWeights) : roundedWeights;
      const newStages: SetLog[] = weights.map((weight, i) => ({
        exerciseId: ex.id, exerciseName: ex.name, setNumber: i + 1,
        reps: workingReps, weight, completed: false, isWarmup: true,
        equipment: tags.equipment, unilateral: tags.unilateral,
      }));
      setSets(prev => {
        const firstIdx = prev.findIndex(s => s.exerciseId === ex.id);
        const insertAt = firstIdx === -1 ? prev.length : firstIdx;
        return [...prev.slice(0, insertAt), ...newStages, ...prev.slice(insertAt)];
      });
      return;
    }

    const previous = existingWarmups[existingWarmups.length - 1];
    const newStage: SetLog = {
      exerciseId: ex.id, exerciseName: ex.name, setNumber: existingWarmups.length + 1,
      reps: previous.reps, weight: previous.weight, completed: false, isWarmup: true,
      equipment: tags.equipment, unilateral: tags.unilateral,
    };
    setSets(prev => {
      const lastWarmupIdx = prev.reduce((acc, s, i) => (s.exerciseId === ex.id && s.isWarmup ? i : acc), -1);
      const insertAt = lastWarmupIdx === -1 ? prev.length : lastWarmupIdx + 1;
      return [...prev.slice(0, insertAt), newStage, ...prev.slice(insertAt)];
    });
  };

  const removeWarmupSet = (ex: Exercise, indexToRemove: number): void => {
    setSets(prev => {
      const warmupIdxs = prev.reduce<number[]>((acc, s, i) => {
        if (s.exerciseId === ex.id && s.isWarmup) acc.push(i);
        return acc;
      }, []);
      const removeAt = warmupIdxs[indexToRemove];
      if (removeAt === undefined) return prev;
      const filtered = prev.filter((_, i) => i !== removeAt);
      let n = 0;
      return filtered.map(s => (s.exerciseId === ex.id && s.isWarmup ? { ...s, setNumber: ++n } : s));
    });
  };

  // Réglages faits directement dans le pop-up « ⋯ » (voir ExerciseMenu). Cyan = réglage.
  const menuOption = (selected: boolean) =>
    `min-h-11 flex items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium ${
      selected ? 'border-accent-blue/60 bg-accent-blue/15 text-accent-blue' : 'border-transparent bg-background/60 text-foreground'
    }`;

  const menuSection = (title: string, content: ReactNode) => (
    <div className="border-t border-border/70 px-1 pb-2 pt-1">
      <p className="px-1 pb-1.5 text-[11px] text-muted-foreground">{title}</p>
      {content}
    </div>
  );

  // Unilatéral/équipement pour CETTE séance (getEffectiveTags/updateTagOverride), jamais le
  // réglage prévu dans Réglages. Retoucher l'équipement choisi le retire.
  const renderTagControls = (ex: Exercise, title?: string) => {
    const effective = getEffectiveTags(ex);
    return (
      <>
        {/* Superset : le nom au-dessus de ses deux réglages. */}
        {title && <p className="truncate border-t border-border/70 px-3 pt-2 text-[11px] text-muted-foreground">{title}</p>}
        <SwitchRow icon={<Repeat size={16} />} label="Unilatéral" ariaLabel={`Unilatéral pour ${ex.name}`} on={!!effective.unilateral}
          onToggle={() => updateTagOverride(ex, { unilateral: effective.unilateral ? undefined : true })} />
        <EquipmentRow name={ex.name} value={effective.equipment} onChange={equipment => updateTagOverride(ex, { equipment })} />
        <div className="px-1">
          {!free && !!tagOverrides[ex.id] && !ex.id.startsWith('temp-') && (
            <button
              type="button"
              onClick={() => setTagOverrides(prev => { const next = { ...prev }; delete next[ex.id]; return next; })}
              className="min-h-9 w-full text-[11px] text-muted-foreground underline"
            >
              Revenir au réglage par défaut
            </button>
          )}
          {!free && !!tagOverrides[ex.id] && !ex.id.startsWith('temp-') && (
            <button type="button" onClick={() => keepTags(ex)} className="min-h-11 w-full text-xs text-accent-blue underline">
              Garder pour les prochaines fois
            </button>
          )}
        </div>
      </>
    );
  };

  // Cluster / EMOM / Normal pour cette séance ; la méthode en cours reste écrite sur la
  // carte, à côté de « + Échauffement ».
  const renderMethodControls = (ex: Exercise, active: 'cluster' | 'emom' | 'none', close: () => void) => simple ? null : menuSection('Méthode', (
    <div className="grid grid-cols-3 gap-1">
      {(['cluster', 'emom', 'none'] as const).map(opt => (
        <button
          key={opt}
          type="button"
          onClick={() => { close(); applyMethodOverride(ex, opt); }}
          aria-pressed={opt === active}
          aria-label={`Méthode ${METHOD_LABELS[opt]}`}
          className={menuOption(opt === active)}
        >
          {METHOD_LABELS[opt]}
        </button>
      ))}
    </div>
  ));


  // Les pastilles « Unilatéral » / matériel se touchent pour corriger pour CETTE séance : le
  // menu s'ouvre sur la pastille (même geste que dans la fiche exercice).
  // `paired` (colonne d'un superset) : une seule pastille, « Unilatéral · Haltères », et les disques à côté.
  const renderTagChips = (ex: Exercise, className = '', paired = false, tool?: ReactNode) => {
    const effective = getEffectiveTags(ex);
    const isOverridden = !!tagOverrides[ex.id];
    // Le nom du jour : l'exercice a pu être remplacé pour cette séance.
    const own = { exerciseName: liveSetOf(ex.id)?.exerciseName ?? ex.name, ...effective };
    const other = onOtherMachine(ex.id);
    const equipmentLabel = other ? otherMachineLabel(own) : effective.equipment ? EQUIPMENT_LABELS[effective.equipment] : effective.unilateral ? undefined : 'Matériel';
    return (
      <div className={`flex items-center gap-1.5 flex-wrap ${className}`}>
        <div className={paired ? 'flex max-w-full min-w-0 items-center' : 'contents'}>
        <Popover modal>
          <PopoverAnchor asChild>
            <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5">
              {effective.unilateral && !(paired && equipmentLabel) && (
                <PopoverTrigger asChild>
                  <CardChip aria-label="Unilatéral, modifier">Unilatéral<ChevronDown size={12} aria-hidden="true" /></CardChip>
                </PopoverTrigger>
              )}
              {equipmentLabel && (
                <PopoverTrigger asChild>
                  <CardChip aria-label={equipmentLabel === 'Matériel' ? `Matériel de ${ex.name}, choisir` : `Matériel : ${equipmentLabel}${paired && effective.unilateral ? ', unilatéral' : ''}, modifier`}>
                    {/* Raccourci quand les disques prennent la place d'à côté. */}
                    <span className="truncate">{paired && effective.unilateral ? `${tool ? 'Unilat.' : 'Unilatéral'} · ` : ''}{equipmentLabel}</span><ChevronDown size={12} aria-hidden="true" />
                  </CardChip>
                </PopoverTrigger>
              )}
            </span>
          </PopoverAnchor>
          <PopoverContent
            align="start"
            aria-label={`Matériel de ${ex.name} pour cette séance`}
            className="w-56 rounded-xl border-border bg-secondary p-1 shadow-[0_12px_32px_-8px_hsl(0_0%_0%/0.7)]"
          >
            <EquipmentChoices value={effective.equipment} onChange={equipment => updateTagOverride(ex, { equipment })} />
            <button
              type="button"
              role="checkbox"
              aria-checked={!!effective.unilateral}
              onClick={() => updateTagOverride(ex, { unilateral: effective.unilateral ? undefined : true })}
              className={`flex min-h-11 w-full items-center gap-2 border-t border-border/70 px-3 text-left text-sm ${effective.unilateral ? 'text-accent-blue' : 'text-foreground'}`}
            >
              <Repeat size={14} />
              <span className="flex-1">Unilatéral</span>
              <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded border ${effective.unilateral ? 'border-accent-blue bg-accent-blue/20' : 'border-muted-foreground/60'}`}>
                {effective.unilateral && <Check size={12} />}
              </span>
            </button>
            {machineCanDiffer(own) && (
              <button
                type="button"
                role="checkbox"
                aria-checked={other}
                onClick={() => chooseMachine(ex.id, !other)}
                className={`flex min-h-11 w-full items-center gap-2 border-t border-border/70 px-3 text-left text-sm ${other ? 'text-accent-blue' : 'text-foreground'}`}
              >
                <span className="flex-1">{otherMachineLabel(own)} que d’habitude</span>
                <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded border ${other ? 'border-accent-blue bg-accent-blue/20' : 'border-muted-foreground/60'}`}>
                  {other && <Check size={12} />}
                </span>
              </button>
            )}
            {isOverridden && !free && !ex.id.startsWith('temp-') && (
              <button type="button" onClick={() => keepTags(ex)} className="min-h-11 w-full border-t border-border/70 px-3 text-left text-sm text-accent-blue">
                Garder pour les prochaines fois
              </button>
            )}
          </PopoverContent>
        </Popover>
        {tool && <span className="-ml-1 -mr-2.5 shrink-0">{tool}</span>}
        </div>
        {isOverridden && !free && (
          <span className={`text-[9px] text-muted-foreground ${paired ? '-mt-2 w-full text-center' : ''}`}>(pour cette séance)</span>
        )}
        {showSmithHint(own, data.sessions) && <span className={`w-full text-[11px] leading-snug text-muted-foreground ${paired ? '-mt-1 text-center' : ''}`}>{SMITH_HINT}</span>}
      </div>
    );
  };

  // Shared across the 531/Cluster/EMOM cards below — same muted row style regardless of
  // which method the working sets underneath use, since a warm-up set isn't tied to that
  // method's own structure (no percentage-of-TM label, no mini-series/minute grouping).
  const renderWarmupSection = (ex: Exercise, method?: 'cluster' | 'emom' | 'none', info?: string, trailing?: ReactNode) => {
    const warmupSets = sets.map((s, i) => ({ ...s, globalIdx: i })).filter(s => s.exerciseId === ex.id && s.isWarmup);
    const nextIdx = nextSetOf(sets, ex.id);
    return (
      <div className="mb-3">
        {warmupSets.map((s, i) => (
          <div
            key={s.globalIdx}
            className={`flex items-center gap-1 rounded-xl py-2 pl-3 pr-1 mb-1.5 transition-all ${
              sets[s.globalIdx].completed ? 'bg-success/10 border border-success/25' : 'bg-secondary/25 border border-border/40'
            }`}
          >
            <span className="text-xs text-muted-foreground w-12 shrink-0">Éch. {i + 1}</span>
            <input
              type="text"
              inputMode="decimal"
              value={weightDraft[s.globalIdx] ?? shownWeight(sets[s.globalIdx])}
              onChange={e => updateSet(s.globalIdx, 'weight', e.target.value)}
              onFocus={e => onWeightFocus(e, s.globalIdx)}
              onBlur={e => finalizeSimpleWeightOnBlur(s.globalIdx, e.target.value)}
              className="w-14 bg-transparent text-foreground text-sm text-center outline-none font-mono"
              placeholder="kg"
              aria-label={`Poids échauffement ${i + 1}, ${ex.name} (kg)`}
            />
            <span className="text-muted-foreground text-xs shrink-0 whitespace-nowrap">kg ×</span>
            <input
              type="number"
              inputMode="numeric"
              value={repsDraft[s.globalIdx] ?? (sets[s.globalIdx].reps || '')}
              onChange={e => updateSet(s.globalIdx, 'reps', e.target.value)}
              onFocus={e => e.target.select()}
              onBlur={e => finalizeRepsOnBlur(s.globalIdx, e.target.value)}
              className="w-10 shrink-0 bg-transparent text-foreground text-sm text-center outline-none font-mono"
              aria-label={`Répétitions échauffement ${i + 1}, ${ex.name}`}
            />
            <button
              onClick={() => removeWarmupSet(ex, i)}
              className="touch-target inline-flex items-center justify-center text-muted-foreground active:text-destructive ml-auto"
              aria-label={`Supprimer échauffement ${i + 1}`}
            >
              <Trash2 size={14} />
            </button>
            <button
              onClick={() => toggleSet(s.globalIdx)}
              className={`touch-target rounded-lg p-1.5 transition-colors ${
                sets[s.globalIdx].completed ? 'text-success glow-success'
                  : s.globalIdx === nextIdx ? 'set-next' : 'text-muted-foreground active:text-success'
              }`}
              aria-label={sets[s.globalIdx].completed ? `Échauffement ${i + 1} validé` : `Valider l'échauffement ${i + 1}`}
              aria-pressed={sets[s.globalIdx].completed}
            >
              <CheckPulse done={sets[s.globalIdx].completed} size={16} />
            </button>
          </div>
        ))}
        <div className="flex items-center gap-1.5 flex-wrap">
          <CardChip onClick={() => addWarmupSet(ex)}>
            <Plus size={14} className="text-accent-blue" aria-hidden /> Échauffement{warmupSets.length > 0 ? ` (${warmupSets.length})` : ''}
          </CardChip>
          {renderTagChips(ex)}
          {method && <span className="text-[10px] text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">{METHOD_LABELS[method]}</span>}
          {info && <span className="text-[10px] text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">{info}</span>}
          {trailing && <div className="ml-auto">{trailing}</div>}
        </div>
      </div>
    );
  };

  // The ramp itself, once active — same rows/guidance/PR-confirm/cancel regardless of
  // which card type triggered it. `liveSets` must already exclude warm-up rows (every
  // caller's liveSets/exerciseSets already does, for its own reasons).
  const renderTestMaxRamp = (ex: Exercise, liveSets: { globalIdx: number }[]) => {
    // Une seule tentative allégée par test, proposée sous le dernier échec.
    const hasFallback = liveSets.some(s => sets[s.globalIdx].setNumber === FALLBACK_SET_NUMBER);
    const lastFailedIdx = hasFallback ? undefined
      : [...liveSets].reverse().find(s => sets[s.globalIdx].completed && sets[s.globalIdx].failed)?.globalIdx;
    // La charge à ne pas reproposer : la plus lourde réussie pendant ce test.
    const successes = liveSets.map(s => sets[s.globalIdx]).filter(s => s.completed && !s.failed).map(s => s.weight);
    const bestSuccess = successes.length ? Math.max(...successes) : undefined;
    // Plus lourd : proposé sous la dernière tentative maximale (« Le PR » et au-delà) tant
    // qu'elle est réussie. Après une tentative allégée, on s'arrête là.
    const maxAttempts = liveSets.filter(s => sets[s.globalIdx].setNumber >= RAMP_STAGES.length);
    const latest = maxAttempts[maxAttempts.length - 1];
    const heavierFromIdx = !hasFallback && latest && sets[latest.globalIdx].completed && !sets[latest.globalIdx].failed
      ? latest.globalIdx : undefined;
    // Les tentatives bonus portent le numéro 8, puis 10, 11… (9 est la tentative allégée).
    const bonusNumbers = maxAttempts.map(s => sets[s.globalIdx].setNumber)
      .filter(n => n > RAMP_STAGES.length && n !== FALLBACK_SET_NUMBER).sort((a, b) => a - b);
    const nextBonusNumber = bonusNumbers.length === 0
      ? RAMP_STAGES.length + 1 : Math.max(FALLBACK_SET_NUMBER, ...bonusNumbers) + 1;
    const nextRampIdx = liveSets[nextPosition(liveSets.map(s => sets[s.globalIdx].completed))]?.globalIdx;
    return (
      <div className="space-y-2">
        {/* En haut, loin de l'endroit où l'on cherche à ajouter une série. */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">Test 1RM en cours</span>
          <button
            onClick={() => cancelTestMaxRamp(ex)}
            className="touch-target inline-flex items-center px-1 text-[11px] text-muted-foreground underline underline-offset-4 active:text-destructive"
            aria-label="Annuler le test — reprendre les séries normales"
          >
            Annuler le test
          </button>
        </div>
        {liveSets.map(s => {
          const globalIdx = s.globalIdx;
          const set = sets[globalIdx];
          const stage = RAMP_STAGES[set.setNumber - 1];
          const isFallback = set.setNumber === FALLBACK_SET_NUMBER;
          const bonusRank = bonusNumbers.indexOf(set.setNumber) + 1;
          const label = stage?.label ?? (isFallback ? 'Tentative allégée' : `Tentative bonus${bonusRank > 1 ? ` ${bonusRank}` : ''}`);
          const isMaxAttempt = set.setNumber >= RAMP_STAGES.length; // "Le PR" and any bonus
          const lighter = globalIdx === lastFailedIdx ? generateFallbackStage(set.weight, bestSuccess) : null;
          return (
            <div key={globalIdx}>
              <div
                className={`rounded-xl px-3 py-2.5 transition-all ${
                  set.completed ? (set.failed ? 'bg-destructive/10 border border-destructive/25' : 'bg-success/10 border border-success/25') : 'bg-secondary/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-2.5">
                  <span className="text-[10px] text-muted-foreground w-16 shrink-0">{label}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={weightDraft[globalIdx] ?? shownWeight(sets[globalIdx])}
                    onChange={e => updateSet(globalIdx, 'weight', e.target.value)}
                    onFocus={e => onWeightFocus(e, globalIdx)}
                    onBlur={e => finalizeSimpleWeightOnBlur(globalIdx, e.target.value)}
                    className="w-14 bg-transparent text-foreground text-sm text-center outline-none font-mono"
                    placeholder="kg"
                    aria-label={`Poids ${label}, ${ex.name} (kg)`}
                  />
                  <span className="text-muted-foreground text-xs">×</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={repsDraft[globalIdx] ?? (set.failed ? set.reps : (set.reps || ''))}
                    onChange={e => updateSet(globalIdx, 'reps', e.target.value)}
                    onFocus={e => e.target.select()}
                    onBlur={e => finalizeRepsOnBlur(globalIdx, e.target.value)}
                    className="w-10 bg-transparent text-foreground text-sm text-center outline-none font-mono"
                    aria-label={`Répétitions ${label}, ${ex.name}`}
                  />
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      onClick={() => { setSetField(globalIdx, clearMissed(set)); if (!set.completed) toggleSet(globalIdx); }}
                      className={`touch-target rounded-lg p-2 transition-colors ${
                        set.completed && !set.failed ? 'text-success glow-success'
                          : !set.completed && globalIdx === nextRampIdx ? 'set-next' : 'text-muted-foreground active:text-success'
                      }`}
                      aria-label={`${label} réussie`}
                    >
                      <CheckPulse done={set.completed && !set.failed} size={18} />
                    </button>
                    <button
                      onClick={() => { setSetField(globalIdx, markMissed(set, stage?.reps ?? 1)); if (!set.completed) toggleSet(globalIdx); }}
                      className={`touch-target rounded-lg p-2 transition-colors ${
                        set.completed && set.failed ? 'text-destructive' : 'text-muted-foreground active:text-destructive'
                      }`}
                      aria-label={`${label} échouée`}
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
                {/* Le palier se note une fois fait, réussi ou non. */}
                {set.completed && !rpeOff && (
                  <RpeSlider
                    value={set.rpe}
                    onChange={rpe => setSetField(globalIdx, { rpe })}
                    label={`RPE ${label}, ${ex.name}`}
                    className="py-1"
                  />
                )}
              </div>
              {!rpeOff && stage?.key === 'ouverture' && set.completed && set.rpe !== undefined && getOuvertureGuidance(set.rpe) && (
                <p className="text-[11px] text-warning bg-warning/10 border border-warning/30 rounded-lg px-3 py-2 mt-1.5">
                  {getOuvertureGuidance(set.rpe)}
                </p>
              )}
              {set.completed && set.failed && (
                // Plus rien à tenter après une réussite : c'est une bonne séance, dite en vert.
                <p className={`text-[11px] border rounded-lg px-3 py-2 mt-1.5 ${
                  (isFallback || (globalIdx === lastFailedIdx && !lighter)) && bestSuccess !== undefined
                    ? 'text-success bg-success/10 border-success/30'
                    : 'text-destructive bg-destructive/10 border-destructive/30'
                }`}>
                  {getFailureGuidance(
                    isFallback, globalIdx === lastFailedIdx && !lighter,
                    bestSuccess === undefined ? undefined : formatWeightDisplay(bestSuccess, ex.name),
                  )}
                </p>
              )}
              {lighter && (
                <button
                  onClick={() => addAttempt(ex, globalIdx, FALLBACK_SET_NUMBER, lighter)}
                  className="btn-secondary-outline w-full min-h-11 mt-1.5 flex items-center justify-center gap-1 rounded-lg text-xs font-medium"
                >
                  <Plus size={12} /> Tentative allégée : {lighter.weight} kg × 1
                </button>
              )}
              {!simple && isMaxAttempt && set.completed && !set.failed && set.reps === 1 && countsAsTrueOneRepMax(ex) && (
                <button
                  onClick={() => setTrueOneRMConfirm({ exerciseId: ex.id, name: ex.name, globalIdx, rpeConfirmed: false })}
                  className="btn-secondary-outline w-full mt-1.5 touch-target flex items-center justify-center gap-1 rounded-lg text-xs font-medium py-1.5"
                >
                  1RM ?
                </button>
              )}
              {globalIdx === heavierFromIdx && (
                <button
                  onClick={() => addAttempt(ex, globalIdx, nextBonusNumber, generateHeavierStage(set.weight))}
                  className="btn-secondary-outline w-full min-h-11 mt-1.5 flex items-center justify-center gap-1 rounded-lg text-xs font-medium"
                >
                  <Plus size={12} /> Tentative plus lourde : {generateHeavierStage(set.weight).weight} kg × 1
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // Historique et note : visibles sur la carte, jamais rangés dans « ⋯ ». Le texte de la note
  // reste affiché par la bannière ci-dessous.
  const openHistory = (name: string) => { setHistoryExercise(name); setMode('history'); };
  const historyChip = (name: string) => (
    <CardChip onClick={() => openHistory(name)} aria-label={`Historique de ${name}`}>
      <History size={14} className="shrink-0 text-accent-blue" aria-hidden /> Historique
    </CardChip>
  );
  const noteChip = (ex: Exercise) => (
    <CardChip
      onClick={() => setReminderNoteEditor({ exerciseId: ex.id, name: ex.name, draft: ex.reminderNote || '' })}
      aria-label={ex.reminderNote ? `Modifier la note pour ${ex.name}` : `Ajouter une note pour ${ex.name}`}
    >
      <StickyNote size={14} className="text-accent-blue" aria-hidden /> Note
    </CardChip>
  );
  const renderCardPills = (name: string, noted?: Exercise | false) => (
    <div className="ml-auto flex min-w-0 shrink-0 flex-wrap justify-end gap-x-1.5">
      {historyChip(name)}
      {noted && noteChip(noted)}
    </div>
  );

  const renderReminderNoteBanner = (ex: Exercise) => !ex.reminderNote ? null : (
    <div className="flex items-start gap-2 bg-warning/10 border border-warning/30 rounded-lg px-3 py-2 mb-3">
      <Lightbulb size={14} className="text-warning shrink-0 mt-0.5" fill="currentColor" />
      <p className="text-xs text-foreground/90 flex-1">{ex.reminderNote}</p>
      <button
        onClick={() => setExerciseReminderNote(ex.id, undefined)}
        className="touch-target p-1 -mt-1 -mr-1 text-muted-foreground active:text-foreground shrink-0"
        aria-label={`Effacer la note de ${ex.name}`}
      >
        <X size={14} />
      </button>
    </div>
  );

  // Force exercises rate RPE per set (see the slider on each set row below) — the
  // exercise-level number becomes a read-only average of those, shown beside « ⋯ », so
  // there's only one place to actually rate effort.
  const forceRpeSummary = (ex: Exercise): { text: string; color: string } | undefined => {
    if (!ratesSetsFor(data, ex.name)) return undefined;
    const rated = sets.filter(s => s.exerciseId === ex.id && !s.isWarmup && s.completed && s.rpe !== undefined).map(s => s.rpe!);
    if (rated.length === 0) return undefined;
    const average = Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10;
    return { text: `RPE ${formatRpe(average)}/10`, color: RPE_TONE_COLOR[rpeTone(average)] };
  };
  // À répandre sur <ExerciseMenu> : le résumé prend la couleur de la note moyenne.
  const rpeSummaryProps = (ex: Exercise) => {
    const summary = forceRpeSummary(ex);
    return { summary: summary?.text, summaryColor: summary?.color };
  };

  // Effort d'un exercice : demandé sur la carte dès que toutes ses séries sont validées. La note est posée sur la série la plus lourde (et sert de note
  // d'exercice), pour la comparer plus tard à charge égale.
  // `wholeBlock` (EMOM) : une seule note pour l'exercice, mouvement Force compris.
  // Ailleurs, un mouvement Force est noté série par série.
  // `inMenu` : la même question dans « ⋯ », tant qu'il reste des séries à valider.
  const renderEffortPrompt = (exerciseId: string, showName = false, wholeBlock = false, inMenu = false, label?: string) => {
    if (rpeOff) return null;
    const own = sets
      .map((set, globalIdx) => ({ ...set, globalIdx }))
      .filter(set => set.exerciseId === exerciseId && !set.isWarmup && !set.isTestMax);
    if (own.length === 0) return null;
    const name = own[0].exerciseName;
    if (!wholeBlock && ratesSetsFor(data, name)) return null;
    const value = exerciseDifficulty[exerciseId];
    // Sur la carte une fois tout validé, dans « ⋯ » avant : jamais aux deux endroits.
    if (own.every(set => set.completed) === inMenu) return null;
    const top = topSet(own);
    if (!top) return null;
    const today = selectedDate || localToday();
    return (
      <EffortPicker
        highlight={!inMenu}
        label={label}
        asked={!!label}
        exerciseName={name}
        showName={showName}
        top={top}
        value={value}
        // Seulement une fois la note posée, pour ne pas l'influencer.
        comparison={value === undefined || onOtherMachine(exerciseId) ? null : compareEffort(value, findPreviousEffort(data.sessions, name, top.weight, top.reps), today)}
        onPick={picked => {
          setExerciseDifficulty(prev => ({ ...prev, [exerciseId]: picked }));
          setSets(prev => prev.map((set, i) => {
            if (set.exerciseId !== exerciseId || set.isWarmup || set.isTestMax) return set;
            if (i === top.globalIdx) return { ...set, rpe: picked };
            return set.rpe === undefined ? set : { ...set, rpe: undefined };
          }));
        }}
      />
    );
  };

  // Une série au moins est faite mais pas toutes : la note reste possible depuis « ⋯ ».
  const renderMenuEffort = (wholeBlock: boolean, ...exerciseIds: string[]) => {
    const prompts = exerciseIds.flatMap(id => {
      const prompt = renderEffortPrompt(id, exerciseIds.length > 1, wholeBlock, true);
      return prompt ? [<Fragment key={id}>{prompt}</Fragment>] : [];
    });
    return prompts.length > 0 && menuSection('Effort', prompts);
  };

  // Calculateur de disques : réservé aux exercices à la barre.
  const plateTool = (...items: ({ id: string; name: string; equipment?: ExerciseEquipment } | false)[]) => {
    const targets = items.flatMap((item): PlateTarget[] => {
      if (!item || (item.equipment ?? suggestEquipment(item.name)) !== 'barre') return [];
      const own = sets.filter(s => s.exerciseId === item.id);
      const next = sets[nextSetOf(sets, item.id)] ?? own.filter(s => !s.isWarmup).pop();
      const weights = [...new Set(own.map(s => Number(s.weight)).filter(w => w > 0))].sort((a, b) => a - b);
      return weights.length ? [{ name: item.name, weights, current: Number(next?.weight) || weights[weights.length - 1] }] : [];
    });
    return targets.length > 0 && <PlateCalculator targets={targets} />;
  };

  const menuActions = (...items: (ExerciseMenuAction | null | undefined | false)[]) =>
    items.filter(Boolean) as ExerciseMenuAction[];


  // Mouvement Force : un curseur sous chaque série de travail dès qu'elle est validée (ou en
  // échec), sans attendre les autres. Seules les séries faites comptent dans la moyenne.
  const renderSetRpeSlider = (exerciseName: string, globalIdx: number, rowLabel: string) => {
    const set = sets[globalIdx];
    if (!ratesSetsFor(data, exerciseName) || set.isWarmup || !set.completed) return null;
    return (
      <RpeSlider
        value={sets[globalIdx].rpe}
        onChange={rpe => setSetField(globalIdx, { rpe })}
        label={`RPE ${rowLabel}, ${exerciseName}`}
        className="px-3 pt-3 pb-2"
      />
    );
  };

  const withMethodUsed = (s: SetLog): SetLog => {
    const template = selectedType?.exercises.find(e => e.id === s.exerciseId);
    return { ...s, methodUsed: (template ? getEffectiveMethod(template)?.type : undefined) ?? 'none' };
  };

  // `cardio` : la réponse à « Et ton cardio ? », quand il en restait un ni fait ni lancé.
  const finishWorkout = (cardio: SessionCardio[] = sessionCardio) => {
    if (!selectedType) return;
    const endTime = Date.now();
    const doneCardio = savedCardio(cardio, endTime);
    // Un chrono encore en route s'arrête ici, pour retrouver la même durée en revenant à la séance.
    setSessionCardio(cardio.map(c => (c.startedAt && !c.done ? finishCardio(c, endTime) : c)));

    // Chaque série garde la méthode réellement suivie (« Normal » compris) : l'historique ne la
    // déduit plus des Réglages d'aujourd'hui.
    const finalSets = (free ? freeSetsToSave(sets) : sets.filter(s => s.exerciseName !== UNNAMED_EXERCISE)).map(withMethodUsed).map(withMachine);

    const sessionDate = selectedDate || localToday();

    // For Force exercises, the exercise-level RPE isn't entered directly anymore — it's the
    // average of whatever per-set RPE she rated (see the per-set slider on their rows),
    // computed here rather than kept as a separately-entered manual value that could
    // silently drift from what the sets actually say. Grouped by exerciseId (not the
    // template's own exercise list) so this also covers a renamed/ad-hoc exercise that
    // happens to match a Force movement's name.
    const mergedExerciseDifficulty = { ...exerciseDifficulty };
    new Set(finalSets.map(s => s.exerciseId)).forEach(exerciseId => {
      const exerciseSets = finalSets.filter(s => s.exerciseId === exerciseId);
      const name = exerciseSets[0]?.exerciseName;
      if (!name || !ratesSetsFor(data, name)) return;
      // Une note posée sur une série finalement non faite ne compte pas.
      const rated = exerciseSets.filter(s => !s.isWarmup && s.completed && s.rpe !== undefined).map(s => s.rpe!);
      if (rated.length === 0) return;
      mergedExerciseDifficulty[exerciseId] = Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10;
    });

    const session: SessionLog = {
      id: `s${Date.now()}`,
      date: sessionDate,
      workoutTypeId: selectedType.id,
      workoutTypeName: selectedType.name,
      programId: selectedType.programId,
      programName: data.programs?.find(p => p.id === selectedType.programId)?.name,
      sets: finalSets.map(({ manualWeight, manualReps, trueMax, ...set }) => set),
      plan: free ? undefined : sessionPlan,
      ...(doneCardio ? { cardio: doneCardio } : {}),
      startTime,
      endTime,
      duration: Math.round((endTime - startTime) / 60000) || 60,
      exerciseDifficulty: Object.keys(mergedExerciseDifficulty).length > 0 ? mergedExerciseDifficulty : undefined,
    };

    // Le récap doit déjà savoir que la séance est allégée, sinon il affiche une baisse.
    setPendingSession(isDeloadSession(session) ? { ...session, isDeload: true } : session);
    setMode('summary');
  };

  // Une séance libre pendant un deload est allégée elle aussi, sans prendre la place d'une séance prévue.
  // Passée en mode Simple avant la fin, une séance commencée allégée reste une séance de deload :
  // sinon ses petites charges deviendraient la référence.
  const savingDeload = () => getActiveDeload(lightened ? { ...data, experienceMode: 'complete' } : data);
  const isDeloadSession = (session: SessionLog) => {
    const active = savingDeload();
    return !!active && (active.pendingWorkoutTypeIds.includes(session.workoutTypeId) || isFreeSession(session));
  };

  const handleSummaryComplete = (session: SessionLog) => {
    // Stamped here (not in finishWorkout) so it reflects whether this workout type was
    // still pending in the active deload at the moment it's actually saved — powers the
    // orange "Deload" day highlight in Calendrier (see consumeDeloadOnSessionSave below
    // for how the pending list itself is shrunk).
    const wasDeloadPending = !!savingDeload()?.pendingWorkoutTypeIds.includes(session.workoutTypeId);
    const finalSession = isDeloadSession(session) ? { ...session, isDeload: true } : session;
    onSaveSession(finalSession);

    const updatePatch: { workoutTypes?: WorkoutType[]; deload?: AppData['deload']; plannedSessions?: PlannedSession[]; trueOneRepMaxes?: AppData['trueOneRepMaxes'] } = {};

    const maxes = trueMaxEntries(session.date);
    if (maxes.length) updatePatch.trueOneRepMaxes = [...(data.trueOneRepMaxes || []), ...maxes];

    const matchingPlanned = data.plannedSessions?.find(p => p.date === session.date && p.workoutTypeId === session.workoutTypeId);
    if (matchingPlanned) {
      updatePatch.plannedSessions = (data.plannedSessions || []).filter(p => p.id !== matchingPlanned.id);
    }

    if (selectedType) {
      // Un mouvement ne passe à la séance suivante que s'il a été fait en entier (voir
      // isFiveThreeOneDone).
      const done = selectedType.exercises
        .filter(ex => ex.method?.type === '531' && isFiveThreeOneDone(session.sets, ex.id))
        .map(ex => ex.id);
      if (done.length > 0) {
        // The forced deload week is only ever committed to storage HERE, at the moment a
        // session actually happens while a deload is genuinely active/pending — never
        // eagerly at accept/activate time (see deload.ts).
        updatePatch.workoutTypes = advanceFiveThreeOne(data.workoutTypes, done, wasDeloadPending);
      }
    }

    if (wasDeloadPending) {
      const { deload } = consumeDeloadOnSessionSave(data, session.workoutTypeId);
      updatePatch.deload = deload;
    } else {
      // Closes out a manual deload that lapsed without ever being consumed (she didn't log
      // a session for one of its pending workout types before it expired) — otherwise
      // lastDeloadCompletedAt never gets stamped and the consecutive-weeks count keeps
      // counting from before that deload ever happened.
      const reconciled = reconcileExpiredDeload(data);
      if (reconciled) updatePatch.deload = reconciled;
    }

    // Always fires (not gated like the other fields above) — a real session was just
    // saved, so whatever draft led up to it is done and must be cleared unconditionally.
    onUpdateData({ ...updatePatch, draftSession: undefined });

    // Un échec en 5/3/1 propose un Training Max plus bas pour la fois suivante, une fois la
    // séance enregistrée : jamais au milieu des séries, et toujours au choix.
    if (selectedType && !simple) {
      const usedTMs = Object.fromEntries(selectedType.exercises.flatMap(ex => (
        ex.method?.type === '531' ? [[ex.id, ex.method.trainingMax]] : []
      )));
      const saved = (updatePatch.workoutTypes ?? data.workoutTypes).flatMap(t => t.exercises);
      // Un échec seul ne propose rien : il faut que la séance d'avant, pour le même mouvement,
      // ait aussi eu une série échouée (une raison notée n'y change rien).
      setTmPrompts(suggestTrainingMaxesAfterSession(session.sets, usedTMs).flatMap(({ exerciseId, newTM }) => {
        const ex = saved.find(e => e.id === exerciseId);
        const currentTM = ex?.method?.trainingMax;
        const key = movementKeyOf(exerciseId, session.sets);
        const reviewedAt = ex?.method?.type === '531' ? ex.method.tmReviewedAt : undefined;
        const twiceInARow = key !== null && failedLastTimeToo(data.sessions, session, key, reviewedAt);
        return ex && currentTM !== undefined && currentTM - newTM >= 0.5 && twiceInARow
          ? [{ exerciseId, name: ex.name, currentTM, newTM, reason: 'failedSet' as const }]
          : [];
      }));
    }

    setSavedDetail(session.workoutTypeName);
    setSavedWink(sessionWink(finalSession, data));
    setShowSavedCheck(true);
    setMode('select');
    setSelectedType(null);
    setSets([]);
    setSessionCardio([]);
    setPendingSession(null);
    // Le jour d'une séance reprise ne vaut que pour elle.
    setResumedDate(undefined);
    resetTestTargets();
    setMethodOverrides({});
    setTagOverrides({});
    setMachineChoices({});
    setTestDaySelected({});
    setRenamingExerciseId(null);
    setDropSetPickerFor(null);
    setOpenKey(null);
    setBoxReps(null);
    setExerciseDifficulty({});
    resetSuggestions();
    onClearSelectedDate?.();
  };

  // RestTimer is rendered alongside EVERY mode below that can be reached mid-session
  // (not just 'recap') — Réglages/Historique/Récap are each their own early `return`,
  // and a component that isn't in the returned tree unmounts; RestTimer's cleanup
  // effect would then silently cancel any scheduled beep and lose the running
  // countdown. Real bug she hit: open the exercise History mid-rest (now one tap away
  // via the History icon) and the beep never fires, with no error to explain why.
  // Keeping RestTimer at the same position (right after the screen's own root) in
  // every branch lets React's reconciliation preserve the same instance across mode
  // switches instead of remounting it.
  const tmDialog = tmUpdatePrompt && (
      <div
        className="fixed inset-0 bg-black/55 z-50 flex items-end justify-center p-2 animate-fade-in"
        onClick={keepTmPrompt}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mettre à jour le TM ?"
          className="popup-card popup-sheet"
          onClick={e => e.stopPropagation()}
        >
          <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/25" />
          <h3 className="popup-title">
            {tmUpdatePrompt.reason === 'failedSet' ? 'Baisser ton Training Max ?' : 'Mettre à jour ton Training Max ?'}
          </h3>
          <div className="mt-4 flex items-center justify-center gap-4" aria-hidden>
            <div className="text-center"><div className="text-xs text-muted-foreground">Actuel</div><div className="text-4xl font-extrabold tracking-tight text-muted-foreground">{tmUpdatePrompt.currentTM}</div></div>
            <ArrowRight size={22} className="text-muted-foreground" />
            <div className="text-center"><div className="text-xs text-muted-foreground">Proposé</div><div className="text-4xl font-extrabold tracking-tight text-accent-blue">{tmUpdatePrompt.newTM}</div></div>
          </div>
          <p className="popup-text">
            {tmUpdatePrompt.reason === 'trueOneRM'
              ? <>Ce vrai 1RM implique un Training Max de <span className="text-foreground font-medium">{tmUpdatePrompt.newTM} kg</span>, différent de celui enregistré (<span className="text-foreground font-medium">{tmUpdatePrompt.currentTM} kg</span>).</>
              : <>Tu as raté une série de {tmUpdatePrompt.name} deux séances de suite. Pour la prochaine fois, cela suggère un Training Max de <span className="text-foreground font-medium">{tmUpdatePrompt.newTM} kg</span>, plus bas que celui enregistré (<span className="text-foreground font-medium">{tmUpdatePrompt.currentTM} kg</span>).</>}
          </p>
          <div className="popup-actions">
            <button onClick={applyTmUpdate} className="popup-main btn-neon">
              {tmUpdatePrompt.reason === 'failedSet' ? `Baisser à ${tmUpdatePrompt.newTM} kg` : 'Mettre à jour'}
            </button>
            <button onClick={keepTmPrompt} className="popup-soft">
              {tmUpdatePrompt.reason === 'failedSet' ? `Garder ${tmUpdatePrompt.currentTM} kg` : 'Non'}
            </button>
          </div>
        </div>
      </div>
    );

  if (mode === 'summary' && pendingSession) {
    // No RestTimer here (unlike every other mid-session mode) — the session is over, and
    // the floating timer button lingering over the recap read as clutter/confusion. If
    // she taps "back" into 'recap', RestTimer remounts fresh (any rest countdown that was
    // running resets) — an acceptable tradeoff for an edge case vs. the timer visibly
    // sitting on top of the final recap every single time.
    return (
      <SessionSummary
        session={pendingSession}
        previousSessions={data.sessions}
        workoutTypes={data.workoutTypes.map(t => t.id !== selectedType?.id ? t : {
          ...t,
          // Le récap suit la méthode choisie pour cette séance, pas celle des Réglages.
          exercises: t.exercises.map(ex => {
            const override = methodOverrides[ex.id];
            if (!override || override === 'default' || ex.method?.type === '531') return ex;
            return { ...ex, method: resolveOverrideMethod(ex, override) };
          }),
        })}
        gender={data.gender}
        muscles={sessionMuscles(pendingSession, data)}
        cardioSessions={data.cardioSessions}
        muscleChoices={data.muscleChoices}
        bodyWeightLogs={data.bodyWeightLogs}
        onSave={handleSummaryComplete}
        onBack={() => setMode(selectedType ? 'recap' : 'select')}
        simple={simple}
      />
    );
  }

  // Rendus aussi sous l'historique d'un exercice : sinon l'ouvrir pendant le cardio coupait le bip de fin.
  const cardioTimers = sessionCardio.filter(c => c.startedAt && !c.done).map(c => (
    <SessionCardioTimer key={c.id} cardio={c} onChange={next => setSessionCardio(prev => prev.map(x => (x.id === next.id ? next : x)))} />
  ));

  if (mode === 'history' && historyExercise) {
    return (
      <>
        <ExerciseHistory
          exerciseName={historyExercise}
          data={data}
          onUpdateData={onUpdateData}
          onClose={() => { setHistoryExercise(null); setMode(selectedType ? 'recap' : 'select'); }}
          under={selectedType ? 'seance:recap' : 'seance:select'}
          sessionWeeks={selectedType ? selectedWeeks : undefined}
          liveSession={selectedType ? {
            date: selectedDate || localToday(),
            // Avec la méthode choisie pour aujourd'hui, sinon la fiche compterait celle des Réglages.
            sets: sets.map(withMethodUsed).map(withMachine),
            exerciseDifficulty,
          } : undefined}
        />
        {/* Même `key` qu'en séance : ouvrir l'historique ne coupe pas le repos en cours. */}
        {selectedType && <RestTimer key="rest" savedCorner={data.timerCorner} onCornerChange={saveTimerCorner} ref={restTimerRef} defaultSeconds={restSecondsFor(openIsForce.current)} onRunningChange={onRestChange} />}
        {selectedType && cardioTimers}
      </>
    );
  }

  // Settings only ever opens from this screen (see the two setMode('settings') calls
  // below), so it's rendered as a `fixed` overlay ON TOP of this same screen rather than
  // replacing it — keeping the Séance picker mounted underneath is what lets the swipe-
  // to-close gesture in SettingsPanel reveal it sliding back into view instead of a plain
  // background. selectedType is always null here (starting a session switches to 'recap'),
  // so the RestTimer condition below is dead in practice but kept for symmetry with the
  // other mode branches that share it.
  if (mode === 'select' || mode === 'settings') {
    const showBodyweightReminder = shouldShowBodyweightReminder(data);
    const pendingDeloadIds = getActiveDeload(data)?.pendingWorkoutTypeIds;
    const todayISO = localToday();
    const plannedToday = data.plannedSessions?.find(p => p.date === todayISO);
    return (
      <>
      <RememberedScreen id="seance:select" className="px-4 pt-screen pb-24 animate-tab-fade">
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-xs text-muted-foreground first-letter:uppercase">
              {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <div className="flex items-baseline gap-2">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">Séance</h1>
              {APP_VERSION && (
                <span className="text-[10px] text-muted-foreground">v{APP_VERSION}</span>
              )}
            </div>
          </div>
          <button
            onClick={() => { setSettingsOnly(settingsSplit ? 'program' : undefined); setMode('settings'); }}
            className={`touch-target p-2 text-muted-foreground ${settingsSplit ? 'flex items-center gap-1.5 text-sm font-semibold' : ''}`}
            aria-label={settingsSplit ? 'Mon programme' : 'Réglages'}
          >
            {settingsSplit ? <><ClipboardList size={20} aria-hidden />Programme</> : <Settings size={20} />}
          </button>
        </div>

        {/* Séance en cours never actually saved (app closed before "Enregistrer") — see
            DraftSession/resumeDraftSession. Shown above everything else on this screen
            since picking it back up matters more than anything below. */}
        {data.draftSession && !draftDiscardPending && (() => {
          const draftType = isFreeSession(data.draftSession!) ? FREE_SESSION : data.workoutTypes.find(t => t.id === data.draftSession!.workoutTypeId);
          const elapsedMin = Math.max(0, Math.round((Date.now() - data.draftSession.startTime) / 60000));
          return (
            <div className="popup-card popup-wide popup-pad mb-4">
              <div className="flex items-center gap-2.5">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-success" />
                <p className="text-lg font-bold tracking-tight text-foreground">
                  {draftType?.name ?? 'Séance'} en cours
                </p>
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Commencée il y a {elapsedMin < 1 ? 'moins d\'1 min' : `${elapsedMin} min`}, jamais enregistrée.
              </p>
              <div className="mt-4 flex gap-2">
                <button onClick={resumeDraftSession} className="popup-main btn-neon flex-1">
                  Reprendre
                </button>
                <button onClick={discardDraftSession} className="popup-quiet popup-inline">
                  Abandonner
                </button>
              </div>
            </div>
          );
        })()}
        <UndoToast
          open={!!weightUndo || (!!data.draftSession && draftDiscardPending)}
          message={weightUndo ? `Poids enregistré : ${String(weightUndo.weight).replace('.', ',')} kg` : 'Séance abandonnée'}
          onUndo={weightUndo ? undoSavedWeight : undoDiscardDraftSession}
        />
        {pendingStart && (() => {
          const draft = data.draftSession;
          const draftName = draft && (isFreeSession(draft) ? FREE_SESSION : data.workoutTypes.find(t => t.id === draft.workoutTypeId))?.name;
          return (
            <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={() => setPendingStart(null)}>
              <div role="dialog" aria-modal="true" aria-labelledby="replace-draft-title" className="popup-card" onClick={e => e.stopPropagation()}>
                <h3 id="replace-draft-title" className="popup-title">Supprimer la séance en cours{'\u00a0'}?</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {draftName ? `« ${draftName} »` : 'Une séance'} est en cours, jamais enregistrée. En démarrer une nouvelle la supprime.
                </p>
                <div className="popup-actions">
                  <button onClick={() => setPendingStart(null)} className="popup-main btn-neon">Annuler</button>
                  <button onClick={() => { setPendingStart(null); resumeDraftSession(); }} className="popup-soft">Reprendre la séance en cours</button>
                  <button onClick={() => { const start = pendingStart; setPendingStart(null); start(); }} className="popup-quiet danger">
                    Oui, supprimer et démarrer
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Logging retroactively from a specific Calendar day — without this banner, this
            screen looks identical to the normal "start a session" picker, so there's no
            way to tell she's about to log for a past date instead of today. */}
        {selectedDate && (
          <div className="flex items-center justify-between gap-2 bg-primary/10 border border-primary/30 rounded-xl px-3 py-2 mb-4">
            <span className="text-xs text-primary font-medium">
              Séance pour le {new Date(selectedDate + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </span>
            <button
              onClick={() => onClearSelectedDate?.()}
              className="text-[10px] text-muted-foreground underline shrink-0"
            >
              Aujourd'hui
            </button>
          </div>
        )}

        {/* One-time nudge to pick "exercices en Force" in Réglages — only for pre-existing
            users (see forceExerciseSelectionAcknowledged/migrateForceExerciseAcknowledgement),
            shown once on their very next open of the app, never again after. */}
        {!simple && showForceOnboarding && !forceOnboardingDismissed && (
          <div className="bg-warning/10 border border-warning/30 rounded-xl p-4 mb-4">
            <p className="text-sm font-semibold text-foreground mb-1">🎯 Nouveau : suivi des records Force</p>
            <p className="text-xs text-muted-foreground mb-3">
              Va dans Réglages choisir les exercices que tu fais en Force — tu pourras suivre leur 1RM dans Stats. Laisse tout décoché si aucun ne t'intéresse.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => { setForceOnboardingDismissed(true); setMode('settings'); }}
                className="flex-1 btn-neon font-medium py-2 rounded-lg text-xs touch-target"
              >
                Choisir mes exercices
              </button>
              <button
                onClick={() => setForceOnboardingDismissed(true)}
                className="bg-secondary text-secondary-foreground font-medium py-2 px-3 rounded-lg text-xs touch-target"
              >
                Plus tard
              </button>
            </div>
          </div>
        )}

        {/* Bodyweight-update reminder — ~monthly, non-blocking, only ever shown here (never
            mid-set) since this screen is the one moment where she isn't already mid-session.
            See src/lib/bodyweightReminder.ts for the trigger/snooze logic. */}
        {(showBodyweightReminder || weightLeaving) && (() => {
          const latest = data.bodyWeightLogs?.length
            ? latestBodyWeightLog(data.bodyWeightLogs)!.weight
            : undefined;
          // Le champ est déjà rempli avec le dernier poids : si rien n'a changé, un seul geste.
          const shown = bodyweightEdited ? bodyweightDraft : (latest !== undefined ? String(latest).replace('.', ',') : '');
          const nudge = (delta: number) => {
            const base = parseDecimalInput(shown) ?? latest ?? 60;
            setBodyweightDraft((Math.max(0, Math.round((base + delta) * 10) / 10)).toString().replace('.', ','));
            setBodyweightEdited(true);
          };
          const saveWeight = () => {
            const weight = parseDecimalInput(shown);
            if (!weight || weight <= 0) return;
            const newLog = { date: localToday(), weight };
            onUpdateData({ bodyWeightLogs: [...(data.bodyWeightLogs || []), newLog] });
            setWeightUndo({ previous: data.bodyWeightLogs, weight });
            setWeightLeaving(true);
            setTimeout(() => setWeightLeaving(false), 380);
            clearTimeout(weightUndoTimer.current);
            weightUndoTimer.current = setTimeout(() => setWeightUndo(null), 6000);
            setBodyweightDraft('');
            setBodyweightEdited(false);
          };
          return (
            <div className={`popup-card popup-wide popup-mini mb-4 ${weightLeaving ? 'popup-leaving' : ''}`}>
              <div className="flex items-center justify-between">
                <p className="text-[0.9375rem] font-bold text-foreground">Poids à jour ?</p>
                <button
                  onClick={() => onUpdateData({ bodyweightReminderSnoozedUntil: buildBodyweightReminderSnoozePatch().bodyweightReminderSnoozedUntil })}
                  className="-mr-2 min-h-[2.75rem] px-2 text-[0.8125rem] font-semibold text-muted-foreground"
                >
                  Plus tard
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => nudge(-0.1)} aria-label="Moins 0,1 kilo" className="popup-soft popup-step">−</button>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Poids du corps (kg)"
                  value={shown}
                  onChange={e => { setBodyweightDraft(sanitizeDecimalInput(e.target.value)); setBodyweightEdited(true); }}
                  placeholder="kg"
                  className="w-16 border-0 border-b-2 border-accent-blue bg-transparent p-0 text-center text-2xl font-extrabold tracking-tight text-foreground outline-none"
                />
                <span className="-ml-0.5 text-sm text-muted-foreground">kg</span>
                <button onClick={() => nudge(0.1)} aria-label="Plus 0,1 kilo" className="popup-soft popup-step">+</button>
                <button onClick={saveWeight} disabled={!parseDecimalInput(shown)} aria-label="Enregistrer le poids" className="popup-main btn-neon popup-ok disabled:opacity-40">
                  OK
                </button>
              </div>
            </div>
          );
        })()}

        <DeloadCard data={data} onUpdateData={onUpdateData} />

        {/* Session Selection */}
        <h2 className="sr-only">Choisis une séance</h2>
        {activeTypes.length === 0 ? (
          <div className="glass-card p-6 text-center">
            <p className="text-sm text-foreground font-medium mb-1">Aucune séance configurée</p>
            <p className="text-xs text-muted-foreground mb-4">
              Crée un type de séance dans les réglages pour pouvoir t'entraîner.
            </p>
            <button
              onClick={() => setMode('settings')}
              className="btn-neon font-medium py-2.5 px-5 rounded-xl text-sm inline-flex items-center gap-1.5 touch-target transition-transform active:scale-95"
            >
              <Settings size={14} /> Aller aux réglages
            </button>
          </div>
        ) : (
        <SessionHomeList
          types={activeTypes}
          sessions={data.sessions}
          plannedToday={plannedToday}
          pastDate={selectedDate && selectedDate !== todayISO ? selectedDate : null}
          simple={simple}
          deloadIds={pendingDeloadIds}
          onStart={type => confirmStart(() => startWorkout(type))}
          onStartCardio={cardio => { setCardioActivityType(cardio.activityType); setMode('cardio'); }}
        />
        )}

        {/* Cardio is a simple after-the-fact log (duration/distance/RPE), not an
            interactive session — its own entry point rather than mixed into the
            sets×reps workout types above. */}
        <button
          onClick={() => setMode('cardio')}
          className="w-full glass-card p-4 mt-4 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
          style={{ border: '1px solid hsl(var(--accent-blue) / 0.55)', background: 'hsl(var(--accent-blue) / 0.1)' }}
        >
          <Activity size={18} className="text-accent-blue shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block font-bold text-foreground">Activité cardio</span>
            <span className="block text-xs text-muted-foreground">Course, natation, vélo…</span>
          </span>
          <span aria-hidden className="w-11 h-11 rounded-full bg-accent-blue text-background flex items-center justify-center shrink-0">
            <Plus size={20} strokeWidth={3} />
          </span>
        </button>

        {/* Hors programme : reste disponible même sans aucune séance configurée. */}
        <button
          onClick={() => confirmStart(startFreeSession)}
          className="w-full glass-card p-4 mt-4 mb-6 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
          style={{ border: `1px solid hsl(${FREE_SESSION.color} / 0.55)`, background: `hsl(${FREE_SESSION.color} / 0.1)` }}
        >
          <Dumbbell size={18} className="shrink-0" style={{ color: `hsl(${FREE_SESSION.color})` }} />
          <span className="flex-1 min-w-0">
            <span className="block font-bold text-foreground">{FREE_SESSION.name}</span>
            <span className="block text-xs text-muted-foreground">Hors programme, tu choisis tout</span>
          </span>
          <span aria-hidden className="w-11 h-11 rounded-full text-background flex items-center justify-center shrink-0" style={{ background: `hsl(${FREE_SESSION.color})` }}>
            <Plus size={20} strokeWidth={3} />
          </span>
        </button>
      </RememberedScreen>
      {showSavedCheck && <SavedCheckOverlay detail={savedDetail} wink={savedWink} onDone={() => setShowSavedCheck(false)} />}
      {tmDialog}
      {mode === 'settings' && (
        <>
          <SettingsPanel
            data={data}
            onUpdateData={onUpdateData}
            only={settingsOnly}
            onClose={() => { setMode('select'); setSettingsOnly(undefined); }}
          />
          {selectedType && <RestTimer savedCorner={data.timerCorner} onCornerChange={saveTimerCorner} ref={restTimerRef} defaultSeconds={restSecondsFor(openIsForce.current)} />}
        </>
      )}
      </>
    );
  }

  if (mode === 'cardio' && cardioRecapOpen) {
    const activityLabel = cardioActivityType === 'Autre' ? (cardioCustomLabel.trim() || 'Autre') : cardioActivityType;
    return (
      <CardioSummary
        activityType={cardioActivityType}
        label={activityLabel}
        date={cardioSessionDate}
        durationMinutes={cardioDurationMinutes}
        distanceKm={cardioDistanceKm}
        previousSessions={(data.cardioSessions || []).filter(s => s.activityType === cardioActivityType)}
        mood={cardioMood}
        onMoodChange={setCardioMood}
        caption={cardioCaption}
        onCaptionChange={setCardioCaption}
        notes={cardioNotes}
        onNotesChange={setCardioNotes}
        onSave={saveCardioSession}
        onBack={() => setCardioRecapOpen(false)}
      />
    );
  }

  if (mode === 'cardio') {
    // Course, vélo, natation : la distance est indispensable pour calculer l'allure.
    const canSave = cardioDurationMinutes > 0 && (!cardioHasPace(cardioActivityType) || (cardioDistanceKm ?? 0) > 0);
    return (
      <>
      <SwipeBackScreen
        key="cardio"
        id="seance:cardio"
        under="seance:select"
        className="px-4 pt-screen pb-24 animate-tab-fade"
        onClose={leaveCardio}
        canClose={() => !isCardioDirty}
        onBlocked={() => setConfirmLeaveCardio(true)}
      >
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={requestLeaveCardio}
            className="touch-target p-1 text-muted-foreground"
            aria-label="Retour"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-xl font-bold text-foreground">Activité cardio</h1>
        </div>

        <input
          ref={captureInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          data-testid="cardio-capture-input"
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) importCardioCapture(file);
          }}
        />
        <button
          type="button"
          onClick={() => captureInputRef.current?.click()}
          disabled={captureStatus === 'reading'}
          className="glass-card w-full p-4 mb-4 flex items-center gap-3 text-left touch-target transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          <span aria-hidden className="w-11 h-11 rounded-full bg-accent-blue/20 text-accent-blue ring-1 ring-accent-blue/60 flex items-center justify-center shrink-0">
            {captureStatus === 'reading' ? <Loader2 size={20} className="animate-spin" /> : <ImageUp size={20} />}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-bold text-foreground">{captureStatus === 'reading' ? 'Lecture de la capture…' : 'Depuis une capture'}</span>
            <span className="block text-xs text-muted-foreground">Une capture de Strava ou de ta montre : distance, durée et date sont remplies.</span>
          </span>
        </button>
        {captureStatus !== 'idle' && captureStatus !== 'reading' && (
          <p role="status" className={`text-xs mb-4 px-1 ${captureStatus === 'done' ? 'text-accent-blue' : 'text-muted-foreground'}`}>
            {captureStatus === 'done' && 'Capture lue. Vérifie les valeurs avant d\'enregistrer.'}
            {captureStatus === 'empty' && 'Je n\'ai trouvé ni distance ni durée sur cette image. Remplis à la main.'}
            {captureStatus === 'error' && 'Impossible de lire l\'image (connexion nécessaire la première fois). Remplis à la main.'}
            {cardioLooksDuplicate && <span className="block mt-1 text-foreground">Une sortie identique est déjà enregistrée ce jour-là.</span>}
          </p>
        )}

        {cardioDate && (
          <div className="glass-card p-4 mb-4">
            <label htmlFor="cardio-date" className="text-xs text-muted-foreground mb-1.5 block">Date de la sortie</label>
            <input
              id="cardio-date"
              type="date"
              value={cardioDate}
              max={todayIso}
              onChange={e => setCardioDate(e.target.value || null)}
              className="block w-full min-w-0 max-w-full appearance-none bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none text-center min-h-[44px] [&::-webkit-date-and-time-value]:text-center"
            />
          </div>
        )}

        <div className="glass-card p-4 mb-4">
          <label className="text-xs text-muted-foreground mb-2 block">Type d'activité</label>
          <div className="grid grid-cols-5 gap-1">
            {CARDIO_ACTIVITY_TYPES.map(({ type, icon: Icon }) => {
              const on = cardioActivityType === type;
              return (
                <button
                  key={type}
                  onClick={() => { setCardioActivityType(type); setCardioDistance(''); }}
                  className="flex min-h-[44px] flex-col items-center gap-1.5 py-1 text-[11px] font-medium transition-transform active:scale-95"
                  aria-pressed={on}
                  aria-label={type}
                >
                  <span className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                    on ? 'bg-accent-blue/20 text-accent-blue ring-1 ring-accent-blue/60' : 'bg-secondary text-muted-foreground'
                  }`}>
                    <Icon size={20} />
                  </span>
                  <span className={on ? 'text-accent-blue' : 'text-muted-foreground'}>{type === 'Course à pied' ? 'Course' : type}</span>
                </button>
              );
            })}
          </div>
          {cardioActivityType === 'Autre' && (
            <input
              value={cardioCustomLabel}
              onChange={e => setCardioCustomLabel(e.target.value)}
              placeholder="Quel type d'activité ?"
              className="w-full bg-secondary text-foreground rounded-lg px-3 py-2 text-sm outline-none mt-3"
            />
          )}
        </div>

        <div className="glass-card p-4 mb-4">
          <label className="text-xs text-muted-foreground mb-1.5 block">Durée</label>
          <DurationWheels
            withSeconds
            totalSeconds={Math.round(cardioDurationMinutes * 60)}
            onChange={total => {
              setCardioDurationMin(total >= 60 ? String(Math.floor(total / 60)) : '');
              setCardioDurationSec(total % 60 ? String(total % 60) : '');
            }}
          />
        </div>

        {cardioAsksDistance(cardioActivityType) && (
        <div className="glass-card p-4 mb-4">
          <label className="text-xs text-muted-foreground mb-1.5 block">
            Distance ({cardioActivityType === 'Natation' ? 'm' : 'km'}){cardioHasPace(cardioActivityType) ? '' : ' — facultatif'}
          </label>
          <input
            type="number"
            inputMode="decimal"
            value={cardioDistance}
            onChange={e => setCardioDistance(e.target.value)}
            placeholder={cardioActivityType === 'Natation' ? '400' : '5'}
            className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none font-mono text-center text-lg"
          />
        </div>
        )}

        <button
          onClick={() => setCardioRecapOpen(true)}
          disabled={!canSave}
          className="w-full btn-neon font-medium py-2.5 rounded-xl text-sm flex items-center justify-center gap-1.5 touch-target transition-transform active:scale-95 disabled:opacity-40"
        >
          <ChevronRight size={14} /> Voir le bilan
        </button>
      </SwipeBackScreen>
      {confirmLeaveCardio && (
        <LeaveConfirmDialog
          description="L'activité cardio saisie sera perdue."
          onLeave={leaveCardio}
          onCancel={() => setConfirmLeaveCardio(false)}
        />
      )}
      </>
    );
  }

  if (mode === 'testMaxSetup' && selectedType) {
    const eligible = selectedType.exercises.filter(offersOneRepMax);
    const checkedCount = eligible.filter(ex => testDaySelected[ex.id]).length;
    const canLaunch = eligible.some(ex => testDaySelected[ex.id] && getTestMaxTarget(ex) !== null);
    return (
      <SwipeBackScreen key="test-max" under="seance:recap" className="px-4 pt-screen pb-24 animate-tab-fade" onClose={() => setMode('recap')}>
        <div className="flex items-center gap-3 mb-6">
          <button onClick={() => setMode('recap')} className="text-muted-foreground touch-target p-1" aria-label="Retour à la séance">
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-xl font-bold text-foreground">🎯 Jour de test — 1RM</h1>
        </div>

        {eligible.length === 0 ? (
          <div className="glass-card p-6 text-center">
            <p className="text-sm text-muted-foreground">Aucun exercice Force dans cette séance.</p>
          </div>
        ) : (
          <>
            <p className="text-xs text-muted-foreground mb-4">
              Choisis les exercices à tester aujourd'hui et la charge cible pour chacun. Chaque exercice coché démarre sa propre rampe de montée en charge.
            </p>
            <div className="space-y-3 mb-6">
              {eligible.map(ex => {
                const checked = !!testDaySelected[ex.id];
                return (
                  <div key={ex.id} className={`glass-card p-4 transition-colors ${checked ? 'border-accent-blue/40' : ''}`}>
                    <label className="flex items-center gap-3 touch-target">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={e => setTestDaySelected(prev => ({ ...prev, [ex.id]: e.target.checked }))}
                        className="w-5 h-5 accent-accent-blue shrink-0"
                      />
                      <span className="text-sm font-semibold text-foreground">{ex.name}</span>
                    </label>
                    {checked && (
                      <div className="flex items-center gap-2 pl-8 mt-3">
                        <label className="text-xs text-muted-foreground shrink-0">Charge cible</label>
                        {isBodyweightOptionalExercise(ex.name) && (
                          <>
                            <span className="text-xs text-muted-foreground shrink-0">pdc</span>
                            <button
                              type="button"
                              onClick={() => setTestMaxAssisted(prev => ({ ...prev, [ex.id]: !prev[ex.id] }))}
                              className="touch-target shrink-0 rounded-lg bg-secondary text-foreground text-sm font-bold"
                              aria-label={testMaxAssisted[ex.id]
                                ? `Charge cible de ${ex.name} assistée — repasser en lestée`
                                : `Charge cible de ${ex.name} lestée — passer en assistée`}
                              title={testMaxAssisted[ex.id] ? 'Assisté' : 'Lesté'}
                            >
                              {testMaxAssisted[ex.id] ? '−' : '+'}
                            </button>
                          </>
                        )}
                        <input
                          type="number"
                          inputMode="decimal"
                          value={testMaxTargetDraft[ex.id] || ''}
                          onChange={e => setTestMaxTargetDraft(prev => ({ ...prev, [ex.id]: e.target.value }))}
                          className="w-24 min-w-0 bg-secondary text-foreground rounded-lg px-3 py-2 text-sm outline-none font-mono text-center"
                          aria-label={`Charge cible, ${ex.name} (kg)`}
                        />
                        <span className="text-xs text-muted-foreground">kg</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              onClick={confirmTestDaySetup}
              disabled={!canLaunch}
              className="w-full font-semibold py-4 rounded-2xl text-sm flex items-center justify-center gap-2 touch-target transition-transform active:scale-95 disabled:opacity-40 btn-neon"
            >
              🎯 Lancer {checkedCount > 1 ? 'les tests' : 'le test'}
            </button>
          </>
        )}
      </SwipeBackScreen>
    );
  }

  // Live or Recap Mode
  const fiveThreeOneExerciseIds = new Set(
    (selectedType?.exercises || []).filter(ex => ex.method?.type === '531').map(ex => ex.id)
  );
  const clusterExerciseIds = new Set(
    (selectedType?.exercises || []).filter(ex => getEffectiveMethod(ex)?.type === 'cluster').map(ex => ex.id)
  );
  const emomExerciseIds = new Set(
    (selectedType?.exercises || []).filter(ex => getEffectiveMethod(ex)?.type === 'emom').map(ex => ex.id)
  );
  const regularSets = sets
    .map((s, i) => ({ ...s, globalIdx: i }))
    .filter(s => !s.isWarmup && !fiveThreeOneExerciseIds.has(s.exerciseId) && !clusterExerciseIds.has(s.exerciseId) && !emomExerciseIds.has(s.exerciseId));
  // Exercises with a configured Cluster/EMOM default that are currently overridden to
  // "Normal" for this session — still get the picker on their (now regular) card so
  // switching back doesn't require restarting the session.
  const methodConfigMap = new Map(
    (selectedType?.exercises || []).filter(ex => ex.method?.type === 'cluster' || ex.method?.type === 'emom').map(ex => [ex.id, ex])
  );

  // Build ordered blocks (single exercise or superset pair)
  type SingleBlock = { kind: 'single'; exerciseId: string; name: string; entries: { globalIdx: number; set: SetLog }[] };
  type SupersetBlock = {
    kind: 'superset';
    groupId: string;
    aId: string; aName: string;
    bId: string; bName: string;
    series: { aIdx: number; aDropIdxs: number[]; bIdx: number; bDropIdxs: number[] }[];
  };
  const blocks: (SingleBlock | SupersetBlock)[] = [];
  const seenSingle = new Set<string>();
  const seenSuperset = new Set<string>();
  // Un test 1RM remplace les séries d'un des deux : l'autre garde sa propre carte en attendant.
  const isPaired = (s: SetLog) => !!s.supersetGroupId && (['A', 'B'] as const).every(role =>
    regularSets.some(r => r.supersetGroupId === s.supersetGroupId && r.supersetRole === role && !r.dropSetStage));
  regularSets.forEach(s => {
    if (isPaired(s)) {
      if (seenSuperset.has(s.supersetGroupId)) return;
      seenSuperset.add(s.supersetGroupId);
      // Order-preserving (globalIdx ascending, matching `sets`) so each anchor's own drop
      // cascade — inserted immediately after it, same convention as the standalone
      // exercise cascade and addDropSet — can be picked up by scanning forward from it.
      const groupEntries = regularSets.filter(r => r.supersetGroupId === s.supersetGroupId).sort((a, b) => a.globalIdx - b.globalIdx);
      const aAnchors = groupEntries.filter(r => r.supersetRole === 'A' && !r.dropSetStage);
      const bAnchors = groupEntries.filter(r => r.supersetRole === 'B' && !r.dropSetStage);
      const first = aAnchors[0] || groupEntries[0];
      const secondSample = bAnchors[0];
      const dropsAfter = (anchorGlobalIdx: number, role: 'A' | 'B'): number[] => {
        const pos = groupEntries.findIndex(r => r.globalIdx === anchorGlobalIdx);
        const drops: number[] = [];
        for (let i = pos + 1; i < groupEntries.length; i++) {
          if (groupEntries[i].supersetRole === role && groupEntries[i].dropSetStage) drops.push(groupEntries[i].globalIdx);
          else break;
        }
        return drops;
      };
      const series = aAnchors.map((a, i) => ({
        aIdx: a.globalIdx,
        aDropIdxs: dropsAfter(a.globalIdx, 'A'),
        bIdx: bAnchors[i]?.globalIdx ?? -1,
        bDropIdxs: bAnchors[i] ? dropsAfter(bAnchors[i].globalIdx, 'B') : [],
      })).filter(x => x.bIdx !== -1);
      blocks.push({
        kind: 'superset',
        groupId: s.supersetGroupId,
        aId: first.exerciseId, aName: first.exerciseName,
        bId: secondSample?.exerciseId || '', bName: secondSample?.exerciseName || '',
        series,
      });
    } else {
      if (seenSingle.has(s.exerciseId)) return;
      seenSingle.add(s.exerciseId);
      const entries = regularSets.filter(r => r.exerciseId === s.exerciseId).map(r => ({ globalIdx: r.globalIdx, set: r }));
      blocks.push({ kind: 'single', exerciseId: s.exerciseId, name: s.exerciseName, entries });
    }
  });

  // Tous les exercices, dans l'ordre de l'écran : un seul est ouvert, les autres sur une ligne.
  type Unit = { key: string; ids: string[]; name: string; detail: ReactNode; done: boolean; unnamed: boolean; kind: '531' | 'cluster' | 'emom' | 'single' | 'superset'; ex?: Exercise; block?: SingleBlock | SupersetBlock };
  const workOf = (id: string) => sets.map((_, i) => i).filter(i => sets[i].exerciseId === id && !sets[i].isWarmup);
  const describe = (ids: string[], planned: ReactNode): Pick<Unit, 'detail' | 'done'> => {
    const rounds = workOf(ids[0]).filter(i => !sets[i].dropSetStage);
    const doneCount = rounds.filter(i => sets[i].completed).length;
    return { detail: doneCount ? `${doneCount}/${rounds.length}` : planned, done: ids.every(id => workOf(id).every(i => sets[i].completed)) };
  };
  const methodPlan = (method: ExerciseMethod): string => {
    if (method.type === '531') return 'Méthode 5-3-1';
    if (method.type === 'emom') { const { durationMinutes, repsPerMinute } = getEmomConfig(method); return `EMOM ${durationMinutes}' × ${repsPerMinute}`; }
    const { numSeries, miniSeries } = getClusterConfig(method);
    return `Cluster ${numSeries} × ${miniSeries.reduce((acc, m) => acc + m.reps, 0)}`;
  };
  const repsOf = (id: string): string => {
    const first = sets[workOf(id)[0]];
    return first?.amrap ? 'max' : first?.reps ? `${first.reps}${first.timed ? ' s' : ''}` : '—';
  };
  // Semaine de deload : une charge préremplie plus légère, ou un nombre de séries réduit, s'écrit en jaune.
  // Une charge changée à la main redevient blanche.
  const lighterWeight = (index: number): boolean => {
    const set = sets[index];
    if (set.isWarmup || set.isTestMax || !set.weight) return false;
    const own = workOf(set.exerciseId);
    if (set.dropSetStage) {
      const anchor = own.filter(i => i < index && !sets[i].dropSetStage).pop();
      return !set.manualWeight && anchor !== undefined && lighterWeight(anchor);
    }
    const position = own.filter(i => !sets[i].dropSetStage).indexOf(index);
    if (free) {
      if (!deloadHere || deloadHere.type === 'volume') return false;
      const [proposed, last] = [freeLast(set), freeLast(set, true)].map(h => h?.weights[position] ?? h?.weights[h.weights.length - 1]);
      return set.weight === proposed && (proposed !== last || !!freeLast(set)?.deload);
    }
    return deloadWeights.get(set.exerciseId)?.(position, set) === set.weight;
  };
  /** Le nombre de séries habituel, quand le deload en a retiré. */
  const usualSets = (id: string): number | undefined => {
    const ex = selectedType?.exercises.find(e => e.id === id);
    if (!ex || !deloadHere || free || getEffectiveMethod(ex) || !shouldReduceSets(deloadHere.type)) return undefined;
    // Superset du programme : c'est le nombre de séries du premier exercice qui compte.
    const first = ex.supersetGroupId && ex.supersetRole === 'B' ? selectedType?.exercises.find(e => e.supersetGroupId === ex.supersetGroupId && e.id !== id) : undefined;
    const planned = first?.sets ?? ex.sets;
    const now = workOf(id).filter(i => !sets[i].dropSetStage).length;
    return now < planned && now === getDeloadSetCount(planned, deloadHere.intensity) ? planned : undefined;
  };
  const setCount = (id: string, count: number): ReactNode => (usualSets(id) ? <b className="text-warning">{count}</b> : count);
  const fewerSets = (id: string, count: number, twoLines = false) => {
    const usual = usualSets(id);
    return usual ? <span className={`shrink-0 whitespace-nowrap text-xs font-semibold text-warning ${twoLines ? 'block text-center leading-tight' : ''}`}>{count} série{count > 1 ? 's' : ''} au {twoLines && <br />}lieu de {usual}</span> : null;
  };
  const units: Unit[] = [
    ...(['531', 'cluster', 'emom'] as const).flatMap(kind => (selectedType?.exercises ?? [])
      .filter(ex => (kind === '531' ? ex.method?.type : getEffectiveMethod(ex)?.type) === kind && workOf(ex.id).length > 0)
      .map((ex): Unit => ({ key: ex.id, ids: [ex.id], name: ex.name, unnamed: false, kind, ex, ...describe([ex.id], methodPlan(kind === '531' ? ex.method! : getEffectiveMethod(ex)!)) }))),
    ...blocks.map((block): Unit => (block.kind === 'superset'
      ? { key: block.groupId, ids: [block.aId, block.bId], name: `${block.aName} + ${block.bName}`, unnamed: [block.aName, block.bName].includes(UNNAMED_EXERCISE), kind: 'superset', block,
          ...describe([block.aId, block.bId], <>{setCount(block.aId, block.series.length)} × {repsOf(block.aId)}/{repsOf(block.bId)}</>) }
      : { key: block.exerciseId, ids: [block.exerciseId], name: block.name, unnamed: block.name === UNNAMED_EXERCISE, kind: 'single', block,
          ...describe([block.exerciseId], <>{setCount(block.exerciseId, workOf(block.exerciseId).filter(i => !sets[i].dropSetStage).length)} × {repsOf(block.exerciseId)}</>) })),
  ];
  // Lié en superset, un exercice garde sa carte ouverte. Fini, il le reste jusqu'à « Suivant ».
  const openUnit = units.find(u => u.key === openKey) ?? units.find(u => openKey !== null && u.ids.includes(openKey)) ?? units.find(u => !u.done) ?? units[0];
  if (openUnit && openUnit.key !== openKey) setOpenKey(openUnit.key);
  // Repliée, la carte reste montée : un EMOM lancé continue et coche ses minutes.
  const exerciseCard = (key: string, card: ReactNode) => {
    const unit = units.find(u => u.key === key);
    if (!unit) return null;
    const open = unit === openUnit && dragging !== key;
    return (
      <div key={key} data-exercise-card={key} className="mb-2 scroll-mt-session">
        {!open && <ExerciseRow name={unit.name} detail={unit.detail} done={unit.done} onOpen={() => openExercise(key)} />}
        <div hidden={!open}>{card}</div>
      </div>
    );
  };

  // « Série en cours » : la série à faire de l'exercice ouvert.
  const liveIdxs = openUnit ? openUnit.ids.flatMap(workOf) : [];
  const dockTest = liveIdxs.some(i => sets[i].isTestMax);
  openIsForce.current = liveIdxs.some(i => isForceFocusExercise({ name: sets[i].exerciseName }));
  // En superset, un tour entier ; sinon la prochaine série, échauffements d'abord.
  const dockRound = openUnit?.block?.kind === 'superset'
    ? openUnit.block.series[nextPosition(openUnit.block.series.map(s => [s.aIdx, ...s.aDropIdxs, s.bIdx, ...s.bDropIdxs].every(i => sets[i].completed)))]
    : undefined;
  const dockNext = !openUnit || openUnit.done || openUnit.kind === 'superset' ? undefined
    : dockTest ? liveIdxs[nextPosition(liveIdxs.map(i => sets[i].completed))] : nextSetOf(sets, openUnit.ids[0]);
  const lastBox = openUnit?.kind === 'cluster' ? liveIdxs.filter(i => sets[i].completed).pop() : undefined;
  const dockRest = openUnit?.kind === 'cluster' && openUnit.ex && !dockTest && lastBox !== undefined ? clusterRest(openUnit.ex, lastBox) : undefined;

  const dockField = (index: number, field: 'weight' | 'reps', what: string) => {
    const set = sets[index];
    const label = `${field === 'weight' ? 'Poids' : 'Répétitions'} en cours, ${what}`;
    return field === 'weight' ? (
      <DockStepper
        label={label} unit="kg" decimal placeholder="0" lighter={lighterWeight(index)}
        value={weightDraft[index] ?? shownWeight(set)}
        onStep={d => stepSet(index, 'weight', d)}
        onChange={e => updateSet(index, 'weight', e.target.value)}
        onFocus={e => onWeightFocus(e, index)}
        onBlur={e => (editSpreads(index) ? finalizeWeightOnBlur : finalizeSimpleWeightOnBlur)(index, e.target.value)}
      />
    ) : (
      <DockStepper
        label={label} unit={set.timed ? 'secondes' : 'reps'} dataReps={index}
        placeholder={repsHint(index, workOf(set.exerciseId).filter(i => !sets[i].dropSetStage).indexOf(index)) ?? (set.amrap || openUnit?.kind === '531' ? 'Max' : undefined)}
        value={repsDraft[index] ?? (set.reps || '')}
        onStep={d => stepSet(index, 'reps', d)}
        onChange={e => updateSet(index, 'reps', e.target.value)}
        onFocus={e => e.target.select()}
        onBlur={e => finalizeRepsOnBlur(index, e.target.value)}
      />
    );
  };
  const dockSign = (index: number) => isBodyweightOptionalExercise(sets[index].exerciseName) && (
    <button type="button" onClick={() => toggleWeightSign(index)} className="min-h-11 shrink-0 rounded-xl bg-foreground/[0.07] px-3 text-xs font-medium text-foreground">
      {sets[index].weight < 0 ? '− Assisté' : '+ Lesté'}
    </button>
  );

  // La dernière série faite d'un mouvement Force, celle dont on demande le RPE.
  const lastForceSet = (unit: Unit, id: string) => {
    const mini = unit.kind === 'cluster' && unit.ex ? getClusterConfig(getEffectiveMethod(unit.ex) as ClusterMethod).miniSeries.length : 1;
    const rows = workOf(id).filter(i => !sets[i].dropSetStage);
    if (!rows.length || !ratesSetsFor(data, sets[rows[0]].exerciseName)) return undefined;
    // Cluster : la note d'une série va sur sa dernière mini-série, la série entière faite.
    const index = rows.filter((i, p) => p % mini === mini - 1 && rows.slice(p - mini + 1, p + 1).every(x => sets[x].completed)).pop();
    return index === undefined ? undefined : { index, rank: Math.floor(rows.indexOf(index) / mini) + 1 };
  };
  rpeMissing.current = !!openUnit && !dockTest && openUnit.kind !== 'emom'
    && openUnit.ids.some(id => { const last = lastForceSet(openUnit, id); return last && sets[last.index].rpe === undefined; });

  // Le RPE à noter : celui de la dernière série faite (force), ou de l'exercice une fois fini.
  const renderDockRpe = (unit: Unit): ReactNode => {
    if (dockTest) {
      const last = liveIdxs.filter(i => sets[i].completed).pop();
      return last !== undefined && !rpeOff && (
        <div className={`mb-2 ${effortFrame(sets[last].rpe)}`}>
          <RpeSlider invite value={sets[last].rpe} onChange={rpe => setSetField(last, { rpe })} label={`RPE en cours, ${sets[last].exerciseName}`} />
        </div>
      );
    }
    if (unit.kind === 'emom') return renderEffortPrompt(unit.ids[0], false, true, false, `RPE en cours, ${unit.name}`);
    return unit.ids.map(id => {
      const work = workOf(id);
      if (!work.length) return null;
      const name = sets[work[0]].exerciseName;
      if (!ratesSetsFor(data, name)) return <Fragment key={id}>{renderEffortPrompt(id, unit.ids.length > 1, false, false, `RPE en cours, ${name}`)}</Fragment>;
      const last = lastForceSet(unit, id);
      if (!last) return null;
      return (
        <div key={id} className={`mb-2 ${effortFrame(sets[last.index].rpe)}`}>
          <p className="mb-2.5 truncate text-xs text-muted-foreground">{unit.ids.length > 1 ? `${name}, série` : 'Série'} {last.rank}</p>
          <RpeSlider invite value={sets[last.index].rpe} onChange={rpe => setSetField(last.index, { rpe })} label={`RPE en cours, ${name}`} />
        </div>
      );
    });
  };

  // Les boutons d'en bas changent de rôle sous le doigt (série 1, série 2, « Suivant »,
  // « Terminer ») : un double toucher ne compte qu'une fois. Un chiffre en cours de saisie est
  // d'abord pris en compte, l'iPhone gardant le champ actif quand on touche un bouton.
  const press = (what: 'run' | 'miss' | 'remove' | 'add') => {
    if (what !== 'add') {
      if (Date.now() - lastPress.current < 500) return;
      lastPress.current = Date.now();
    }
    const field = document.activeElement;
    if (field instanceof HTMLInputElement && field.closest('[data-dock]')) flushSync(() => field.blur());
    dockActions.current?.[what]?.();
  };

  const renderDock = () => {
    const unit = openUnit;
    if (!unit || unit.unnamed || (free && unit.ids.includes(renamingExerciseId ?? ''))) return null;
    const emom = unit.kind === 'emom' && !dockTest;
    const cluster = unit.kind === 'cluster' && !dockTest;
    const next = dockNext;
    const finished = next === undefined && !dockRound;
    const anchors = liveIdxs.filter(i => !sets[i].dropSetStage && sets[i].exerciseId === unit.ids[0]);
    const cascade = next === undefined || sets[next].isWarmup ? [] : cascadeOf(sets, next);
    const shown = cascade[0] ?? next;
    const main = 'btn-neon flex min-h-[52px] min-w-0 flex-[2] items-center justify-center gap-2 rounded-2xl px-3 text-base font-semibold active:scale-[0.98] transition-transform disabled:opacity-40';
    const icon = 'touch-target inline-flex shrink-0 items-center justify-center rounded-lg';

    // Où elle en est, et ce que fait le bouton rose.
    let where = 'Terminé';
    let action: { label: string; run: () => void; miss?: () => void } | undefined;
    let fields: ReactNode = null;
    if (dockRound && unit.block?.kind === 'superset') {
      const round = dockRound;
      const position = unit.block.series.indexOf(round) + 1;
      where = `Série ${position} sur ${unit.block.series.length}`;
      action = { label: `Valider la série ${position}`, run: () => toggleGroup([round.aIdx, ...round.aDropIdxs, round.bIdx, ...round.bDropIdxs]) };
      fields = [round.aIdx, round.bIdx].map(i => (
        <div key={i} className="pb-2">
          <div className="flex items-center justify-between gap-2 pb-1"><p className="min-w-0 truncate text-xs text-muted-foreground">{sets[i].exerciseName}</p>{dockSign(i)}</div>
          <div className="flex gap-2">{dockField(i, 'weight', sets[i].exerciseName)}{dockField(i, 'reps', sets[i].exerciseName)}</div>
        </div>
      ));
    } else if (shown !== undefined) {
      const set = sets[shown];
      const both = <div className="flex gap-2 pb-2">{dockField(shown, 'weight', set.exerciseName)}{dockField(shown, 'reps', set.exerciseName)}</div>;
      if (set.isWarmup) {
        const rank = sets.slice(0, shown + 1).filter(s => s.exerciseId === set.exerciseId && s.isWarmup).length;
        where = `Échauffement ${rank}`;
        action = { label: `Valider l’échauffement ${rank}`, run: () => toggleSet(shown) };
        fields = both;
      } else if (dockTest) {
        where = RAMP_STAGES[set.setNumber - 1]?.label ?? (set.setNumber === FALLBACK_SET_NUMBER ? 'Tentative allégée' : 'Tentative bonus');
        action = {
          label: 'Réussie',
          run: () => { setSetField(shown, clearMissed(set)); toggleSet(shown); },
          miss: () => { setSetField(shown, markMissed(set, RAMP_STAGES[set.setNumber - 1]?.reps ?? 1)); toggleSet(shown); },
        };
        fields = both;
      } else if (cluster || emom) {
        const position = liveIdxs.indexOf(shown);
        const mini = cluster && unit.ex ? getClusterConfig(getEffectiveMethod(unit.ex) as ClusterMethod).miniSeries.length : 1;
        const planned = set.targetReps ?? set.reps;
        const reps = boxRepsOf(shown);
        const prepare = (d: 1 | -1) => setBoxReps({ box: setKey(set), reps: Math.min(planned, Math.max(0, reps + d)) });
        where = cluster ? `Série ${Math.floor(position / mini) + 1} sur ${liveIdxs.length / mini}, bloc ${(position % mini) + 1} sur ${mini}` : `Minute ${position + 1} sur ${liveIdxs.length}`;
        action = {
          label: cluster ? `Valider le bloc ${(position % mini) + 1}` : `Valider la minute ${position + 1}`,
          run: () => { recordBox(shown, reps); setBoxReps(null); if (cluster && unit.ex) restAfterBox(unit.ex, shown); },
        };
        fields = (
          <div className="flex gap-2 pb-2">
            <p className={`flex min-w-0 flex-1 items-center justify-center rounded-2xl bg-foreground/[0.07] font-mono text-xl font-semibold ${lighterWeight(shown) ? 'text-warning' : 'text-foreground'}`}>{String(set.weight).replace('.', ',')} kg</p>
            <DockStepper label={`Répétitions en cours, ${set.exerciseName}`} unit="reps" value={reps} onStep={prepare} />
          </div>
        );
      } else {
        const position = anchors.indexOf(shown) + 1;
        const drops = cascade.length > 1 ? ' et son drop set' : '';
        where = `Série ${position} sur ${anchors.length}`;
        action = { label: `Valider la série ${position}${drops}`, run: () => toggleGroup(cascade) };
        fields = both;
        if (unit.kind === '531' && unit.ex) {
          const plan = getWeekSets((unit.ex.method as FiveThreeOneMethod).trainingMax, selectedWeeks[unit.ex.id] ?? (unit.ex.method as FiveThreeOneMethod).currentWeek)[position - 1];
          const amrap = !!plan?.reps.includes('+');
          action = { label: `Valider la série ${position}`, run: () => check531(shown, amrap), miss: () => miss531(shown, parseInt(plan?.reps, 10) || 1) };
          // Les reps prescrites ne se changent pas, sauf un AMRAP ; moins de reps, c'est « Échec ».
          if (!amrap) fields = (
            <div className="flex gap-2 pb-2">
              {dockField(shown, 'weight', set.exerciseName)}
              <p className="flex min-w-0 flex-1 items-center justify-center rounded-2xl bg-foreground/[0.07] font-mono text-xl font-semibold text-foreground">{plan?.reps ?? set.reps} reps</p>
            </div>
          );
        }
      }
    }

    const here = units.indexOf(unit);
    const following = [...units.slice(here + 1), ...units.slice(0, here)].find(u => !u.done && !u.unnamed);
    const editable = (unit.kind === 'single' || unit.kind === 'superset') && !dockTest;
    const superset = unit.block?.kind === 'superset' ? unit.block : undefined;
    // Le repos prend la place de la série : son temps en grand, le RPE, et de quoi le passer.
    const skip = () => restTimerRef.current?.stop();
    if (resting && !finished) action = { label: 'Passer le repos', run: skip };
    // Le RPE se note pendant le repos ; sans repos (chrono arrêté, jour passé), avec la série d'après.
    const rests = autoRest && !dockTest && !emom && !(selectedDate && selectedDate !== localToday());
    const showRpe = resting || finished || !rests || rpeLate;
    dockActions.current = {
      run: action?.run ?? (following ? () => openExercise(following.key) : requestFinish),
      miss: action?.miss,
      remove: () => (dockRound ? removeSupersetRound(dockRound) : setSets(prev => prev.filter((_, i) => !cascade.includes(i)))),
      add: () => (superset ? addSupersetRound(superset) : addSetToExercise(unit.ids[0], unit.name)),
    };
    return (
      <SessionDock open={dockOpen} onOpenChange={setDockOpen} title={emom ? 'Minute en cours' : 'Série en cours'}
        slideKey={`${unit.key}:${resting ? 'repos' : finished ? 'fin' : dockRound ? dockRound.aIdx : shown}`} header={(
        <>
          <p className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-foreground">{unit.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{resting && !finished ? `Repos, puis ${where.charAt(0).toLowerCase()}${where.slice(1)}` : where}</span>
          </p>
          {!resting && !finished && !superset && shown !== undefined && !dockTest && editable && dockSign(shown)}
          {editable && !resting && !finished && !(shown !== undefined && sets[shown].isWarmup) && (
            <button type="button" aria-label="Supprimer la série en cours" className={`${icon} text-muted-foreground active:text-destructive`}
              onClick={() => press('remove')}>
              <Trash2 size={18} aria-hidden />
            </button>
          )}
          {editable && (
            <button type="button" aria-label="Ajouter une série à l’exercice en cours" className={`${icon} text-muted-foreground`}
              onClick={() => press('add')}>
              <Plus size={20} aria-hidden />
            </button>
          )}
        </>
      )} footer={(
        <>
        <div className="flex gap-2 pt-1">
          {!resting && !emom && !(finished && !following) && <div ref={setRestSlot} className="min-w-0 flex-1" />}
          {action?.miss && (
            <button type="button" onClick={() => press('miss')} className="min-h-[52px] shrink-0 rounded-2xl bg-foreground/[0.07] px-3 text-sm font-semibold text-destructive">
              {dockTest ? 'Échouée' : 'Échec'}
            </button>
          )}
          {action ? (
            <button type="button" onClick={() => press('run')} className={emom || resting ? 'flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-foreground/[0.07] text-sm font-semibold text-foreground' : main}>
              {!resting && <Check size={18} className="shrink-0" aria-hidden />} <span className="min-w-0 leading-tight">{action.label}</span>
            </button>
          ) : following ? (
            <button type="button" onClick={() => press('run')} className={main}><span className="line-clamp-2 leading-tight">Suivant : {following.name}</span></button>
          ) : (
            <button type="button" onClick={() => press('run')} disabled={!!finishBlock} aria-label="Finir la séance" className={main}>Terminer la séance</button>
          )}
        </div>
        {!emom && !dockTest && (
          <label className="flex min-h-11 cursor-pointer items-center justify-between px-1">
            <span className="flex items-center gap-2 text-xs text-foreground">
              <Timer size={16} className="shrink-0 text-accent-blue" aria-hidden />
              <span>
                <span className="block">Chrono automatique</span>
                <span id="dock-rest-hint" className="flex items-center gap-1 text-[11px] text-muted-foreground">Repos par défaut à régler en haut <span className="sr-only">dans les réglages de la séance</span><SlidersHorizontal size={13} aria-hidden /></span>
              </span>
            </span>
            <input type="checkbox" checked={autoRest} onChange={e => setAutoRest(e.target.checked)} aria-label="Chrono automatique" aria-describedby="dock-rest-hint" className="h-5 w-5 accent-accent-blue" />
          </label>
        )}
        </>
      )}>
        {resting && <div ref={setRestSlot} />}
        {!resting && emom && !finished && <div ref={setEmomSlot} />}
        {showRpe && renderDockRpe(unit)}
        {!resting && fields}
      </SessionDock>
    );
  };

  // Shared by both exit paths below — always leaves 'recap' and clears this component's
  // own local session state. `deleteDraft` is the only thing that differs: keeping it
  // false leaves AppData.draftSession exactly as the continuous-sync effect above last
  // wrote it (that effect no-ops once selectedType/mode change here, so nothing gets
  // silently overwritten) — resuming from the Séance picker finds that same draft.
  const leaveSession = (deleteDraft: boolean) => {
    setMode('select');
    setResumedDate(undefined);
    setSelectedType(null);
    setSets([]);
    setSessionCardio([]);
    resetTestTargets();
    setMethodOverrides({});
    setTagOverrides({});
    setMachineChoices({});
    setTestDaySelected({});
    setRenamingExerciseId(null);
    setDropSetPickerFor(null);
    setOpenKey(null);
    setBoxReps(null);
    setExerciseDifficulty({});
    resetSuggestions();
    if (deleteDraft) onUpdateData({ draftSession: undefined });
  };

  const cardioTemplate = data.workoutTypes.find(t => t.id === selectedType?.id)?.cardio;
  const cardioHistory = sessionsBefore(data.sessions, { id: '', date: selectedDate || localToday(), startTime } as SessionLog);
  const saveSessionCardio = (c: SessionCardio, keep: boolean) => {
    const editing = cardioSheet !== 'new' ? cardioSheet : null;
    // Ce qui était fait le reste, et un chrono lancé continue (il ne repart de zéro que si la durée change).
    setSessionCardio(prev => (editing ? prev.map(x => (x.id === editing.id ? { ...c, ...(x.done ? { done: true } : x.startedAt && x.durationMinutes === c.durationMinutes ? { startedAt: x.startedAt } : {}) } : x)) : [...prev, c]));
    setCardioSheet(null);
    if (!selectedType) return;
    // Corriger un cardio déjà fait ne change que cette séance, pas ce qui est proposé la prochaine fois.
    if (editing?.done && keep && isInTemplate(cardioTemplate, c)) return;
    // La machine a pu changer : l'ancienne ne doit pas rester proposée à côté de la nouvelle.
    let template = editing && isInTemplate(cardioTemplate, editing) ? keepInTemplate(cardioTemplate, editing, false) : cardioTemplate;
    template = keepInTemplate(template, c, keep);
    if (keep || cardioTemplate) {
      onUpdateData({ workoutTypes: data.workoutTypes.map(t => (t.id === selectedType.id ? { ...t, cardio: template } : t)) });
    }
  };

  const addButton = 'flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium leading-tight transition-transform active:scale-95';
  const finishBlock = free ? freeFinishBlock(sets) : null;
  const requestFinish = () => (sessionCardio.some(c => !c.done && !c.startedAt) ? setAskCardioDone(true) : finishWorkout());
  const doAbandon = () => { trackUsage('session_abandon', 'delete'); leaveSession(true); };
  const leaveAsDraft = () => { trackUsage('session_draft'); leaveSession(false); };
  const dock = renderDock();

  return (
    <>
    <SwipeBackScreen
      key="recap"
      id="seance:recap"
      under="seance:select"
      // Toujours la même place en bas, que « Série en cours » soit remontée ou baissée.
      className="px-4 pb-[27rem] animate-tab-fade"
      onClose={() => setShowAbandonConfirm(true)}
      canClose={() => false}
      tabReturn="stay"
      onBlocked={() => setShowAbandonConfirm(true)}
    >
      {/* Toujours visible en haut, même en bas de la séance. */}
      <div data-session-head className="session-head -mx-4 mb-3 flex items-center gap-3 bg-background px-4 pb-2 pt-screen">
        <button onClick={() => setShowAbandonConfirm(true)} className="text-muted-foreground touch-target p-1" aria-label="Quitter la séance">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-foreground truncate">{selectedType?.name}</h1>
          {/* Dessous : à côté, il coupait le nom de la séance. */}
          {deloadHere && <DeloadBadge />}
          {free && <p className="text-xs" style={{ color: `hsl(${FREE_SESSION.color})` }}>Hors programme</p>}
        </div>
        <SessionElapsedBadge startTime={startTime} />
        <SessionMenu
          {...(() => {
            const changeRest = (seconds: number) => { setRestDuration(seconds); onUpdateData({ restDuration: seconds }); };
            const changeForce = (seconds: number) => { setForceRestDuration(seconds); onUpdateData({ forceRestDuration: seconds }); };
            const forces = sets.filter(s => s.exerciseName !== UNNAMED_EXERCISE).map(s => isForceFocusExercise({ name: s.exerciseName }));
            // Mode Complet et séance mixte : les deux repos. Sinon une seule ligne, celle de l'exercice ouvert.
            if (!simple && forces.includes(true) && forces.includes(false)) {
              return { rest: restDuration, onRestChange: changeRest, forceRest: forceRestDuration, onForceRestChange: changeForce };
            }
            return { rest: restSecondsFor(openIsForce.current), onRestChange: openIsForce.current ? changeForce : changeRest };
          })()}
          dockOpen={dockOpen}
          onDockChange={setDockOpen}
          onTestMax={!simple && selectedType?.exercises.some(offersOneRepMax) ? openTestDaySetup : undefined}
          onAbandon={() => setShowAbandonConfirm(true)}
        />
      </div>

      {/* 5/3/1 Block(s) in session — editable weights, one card per exercise using the method */}
      {selectedType && selectedType.exercises.filter(ex => ex.method?.type === '531').map(ex => {
        const method = ex.method as FiveThreeOneMethod;
        const liveSets = sets
          .map((s, i) => ({ ...s, globalIdx: i }))
          .filter(s => s.exerciseId === ex.id && !s.isWarmup);
        if (liveSets.length === 0) return null;
        const week = selectedWeeks[ex.id] ?? method.currentWeek;
        const weekSetsForDisplay = getWeekSets(method.trainingMax, week);
        const isAmrap = (setIdx: number) => weekSetsForDisplay[setIdx]?.reps?.includes('+');
        const isTestMaxActive = liveSets.some(s => sets[s.globalIdx].isTestMax);

        return exerciseCard(ex.id,
          <div className="glass-card px-4 pb-4 pt-1.5">
            <ExerciseMenu
              className="mb-1"
              label={`Options de ${ex.name}`}
              tool={plateTool({ id: ex.id, name: ex.name, equipment: getEffectiveTags(ex).equipment })}
              actions={[]}
              panel={() => <>{renderTagControls(ex)}{renderMenuEffort(false, ex.id)}</>}
              {...rpeSummaryProps(ex)}
            >
              <div className="flex min-w-0 flex-1 items-center">
              <h3 className="flex min-h-11 items-center text-base font-bold text-foreground">{ex.name}</h3>
              </div>
            </ExerciseMenu>
            <div className="mb-2 flex">{renderCardPills(ex.name, ex)}</div>
            {isTestMaxActive && renderTagChips(ex, 'mb-2')}
            {renderReminderNoteBanner(ex)}
            {!(method.trainingMax > 0) && (
              <div className="flex items-start gap-2 bg-warning/10 border border-warning/30 rounded-lg px-3 py-2 mb-3" role="note">
                <Gauge size={14} className="text-warning shrink-0 mt-0.5" />
                <p className="text-xs text-foreground/90 flex-1">Training Max à 0 : renseigne-le pour avoir tes charges.</p>
                <button type="button" onClick={() => setMode('settings')} className="touch-target -my-2 -mr-1 px-2 text-xs font-semibold text-foreground underline underline-offset-2 shrink-0">Réglages</button>
              </div>
            )}
            {!isTestMaxActive && renderWarmupSection(ex, undefined, `TM ${method.trainingMax} kg`)}

            {/* Où elle en est dans le programme : au bout de la ligne des séries. */}
            <div className="mb-3 flex items-center gap-3">
              {!isTestMaxActive && <SetDots states={liveSets.map(s => sets[s.globalIdx].completed)} next={liveSets.findIndex(s => s.globalIdx === nextSetOf(sets, ex.id))} className="min-w-0 flex-1" />}
              <span className={`ml-auto shrink-0 whitespace-nowrap text-[11px] font-medium ${week === 4 ? 'text-warning' : 'text-muted-foreground'}`}>
                Cycle {method.currentCycle} - {week === 4 ? 'deload' : `semaine ${week}`}
              </span>
            </div>

            {isTestMaxActive ? renderTestMaxRamp(ex, liveSets) : (
              <>
                <div className="space-y-2">
                  {liveSets.map((s, localIdx) => {
                    const globalIdx = s.globalIdx;
                    const amrap = isAmrap(localIdx);
                    const failed = sets[globalIdx].failed;
                    return (
                      <div key={globalIdx}>
                      <div
                        className={`flex items-center gap-2 rounded-xl px-3 py-2.5 transition-all ${
                          sets[globalIdx].completed ? (failed ? 'bg-destructive/10 border border-destructive/25' : 'bg-success/10 border border-success/25') : 'bg-secondary/50'
                        }`}
                      >
                        <span className="text-xs text-muted-foreground w-6 shrink-0">S{localIdx + 1}</span>
                        {/* Centers the weight/reps cluster in whatever room is left instead
                            of packing it flush left with one big dead gap before %/Check —
                            most rows here have no AMRAP badge or e1RM to fill that space. */}
                        <div className="flex items-center gap-2 flex-1 justify-center">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={weightDraft[globalIdx] ?? shownWeight(sets[globalIdx])}
                            onChange={e => updateSet(globalIdx, 'weight', e.target.value)}
                            onFocus={e => onWeightFocus(e, globalIdx)}
                            onBlur={e => finalizeSimpleWeightOnBlur(globalIdx, e.target.value)}
                            className={`w-14 bg-transparent text-sm text-center outline-none font-mono ${lighterWeight(globalIdx) ? 'text-warning' : 'text-foreground'}`}
                            placeholder="kg"
                            aria-label={`Poids série ${localIdx + 1}, ${ex.name} (kg)`}
                          />
                          <span className="text-muted-foreground text-xs">×</span>
                          {amrap ? (
                            // Le repère « AMRAP » passe sous le champ : à côté, la croix d'échec
                            // ne tenait plus sur la ligne.
                            <div className="flex w-12 flex-col items-center">
                              <input
                                type="number"
                                inputMode="numeric"
                                // Les reps sont rangées dans la série elle-même : elles la
                                // suivent quand d'autres séries sont ajoutées, et le
                                // brouillon les conserve.
                                id={`amrap-${globalIdx}`}
                                // Un échec garde son chiffre affiché, même 0.
                                value={repsDraft[globalIdx] ?? (failed ? sets[globalIdx].reps : (sets[globalIdx].reps || ''))}
                                onChange={e => updateSet(globalIdx, 'reps', e.target.value)}
                                onFocus={e => e.target.select()}
                                onBlur={e => finalizeRepsOnBlur(globalIdx, e.target.value)}
                                className={`w-12 text-sm text-center outline-none font-mono rounded-lg py-1 border ${
                                  failed ? 'bg-destructive/10 text-destructive border-destructive/30' : 'bg-background/60 text-foreground border-accent-blue/40'
                                }`}
                                placeholder="Max"
                                aria-label={`Répétitions AMRAP série ${localIdx + 1}, ${ex.name}`}
                              />
                              <span className="text-[9px] leading-tight text-muted-foreground font-bold">AMRAP</span>
                            </div>
                          ) : failed ? (
                            // Échec : le nombre de reps prescrites devient éditable pour
                            // qu'elle note ce qu'elle a réellement fait (jamais toutes) —
                            // la proposition de Training Max vient en fin de séance.
                            <input
                              type="number"
                              inputMode="numeric"
                              value={repsDraft[globalIdx] ?? sets[globalIdx].reps}
                              min={0}
                              max={Math.max(0, (parseInt(weekSetsForDisplay[localIdx]?.reps, 10) || 1) - 1)}
                              onChange={e => updateSet(globalIdx, 'reps', e.target.value)}
                              onFocus={e => e.target.select()}
                              onBlur={e => finalizeRepsOnBlur(globalIdx, e.target.value)}
                              className="w-12 bg-destructive/10 text-destructive text-sm text-center outline-none font-mono rounded-lg py-1 border border-destructive/30"
                              placeholder="reps"
                              aria-label={`Répétitions réellement faites, série ${localIdx + 1}, ${ex.name}`}
                            />
                          ) : (
                            <span className="text-sm text-foreground font-mono w-12 text-center">
                              {weekSetsForDisplay[localIdx]?.reps}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {Math.round((weekSetsForDisplay[localIdx]?.percentage || 0) * 100)}%
                        </span>
                        <button
                          onClick={() => check531(globalIdx, !!amrap)}
                          className={`touch-target rounded-lg p-2 transition-colors ${
                            sets[globalIdx].completed && !failed ? 'text-success glow-success'
                              : !sets[globalIdx].completed && globalIdx === nextSetOf(sets, ex.id) ? 'set-next' : 'text-muted-foreground active:text-success'
                          }`}
                          aria-label={sets[globalIdx].completed ? `Série ${localIdx + 1} validée` : `Valider la série ${localIdx + 1}`}
                          aria-pressed={sets[globalIdx].completed && !failed}
                        >
                          <CheckPulse done={sets[globalIdx].completed && !failed} size={18} />
                        </button>
                        <button
                            onClick={() => miss531(globalIdx, parseInt(weekSetsForDisplay[localIdx]?.reps, 10) || 1)}
                            className={`touch-target rounded-lg p-2 transition-colors ${
                              sets[globalIdx].completed && failed ? 'text-destructive' : 'text-muted-foreground active:text-destructive'
                            }`}
                            aria-label={`Série ${localIdx + 1} échouée — pas fait le nombre de reps prescrit`}
                            aria-pressed={sets[globalIdx].completed && failed}
                            title="Échec"
                          >
                            <X size={18} />
                          </button>
                      </div>
                      {renderSetRpeSlider(ex.name, globalIdx, `Série ${localIdx + 1}`)}
                      </div>
                    );
                  })}
                </div>
                {renderEffortPrompt(ex.id)}
              </>
            )}
          </div>
        );
      })}

      {/* Cluster Block(s) in session — rest timers (manual, or auto via the per-block toggle) */}
      {selectedType && selectedType.exercises.filter(ex => getEffectiveMethod(ex)?.type === 'cluster').map(ex => {
        const method = getEffectiveMethod(ex) as ClusterMethod;
        const { numSeries, miniSeries, restMiniSeries, restSeries } = getClusterConfig(method);
        const liveSets = sets
          .map((s, i) => ({ ...s, globalIdx: i }))
          .filter(s => s.exerciseId === ex.id && !s.isWarmup);
        if (liveSets.length === 0) return null;
        const miniPerSeries = miniSeries.length;
        const isTestMaxActive = liveSets.some(s => sets[s.globalIdx].isTestMax);

        const onTapMiniSeries = (globalIdx: number) => {
          const wasCompleted = sets[globalIdx].completed;
          toggleBox(globalIdx);
          if (!wasCompleted) restAfterBox(ex, globalIdx);
        };

        return exerciseCard(ex.id,
          <div className="glass-card px-4 pb-4 pt-1.5">
            <ExerciseMenu
              className="mb-1"
              label={`Options de ${ex.name}`}
              tool={plateTool({ id: ex.id, name: ex.name, equipment: getEffectiveTags(ex).equipment })}
              actions={[]}
              panel={close => <>{renderTagControls(ex)}{!isTestMaxActive && renderMethodControls(ex, 'cluster', close)}{renderMenuEffort(false, ex.id)}</>}
              {...rpeSummaryProps(ex)}
            >
              <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <h3 className="flex min-h-11 items-center text-base font-bold text-foreground">{ex.name}</h3>
              </div>
            </ExerciseMenu>
            <div className="mb-2 flex items-center gap-2"><p className="text-xs text-muted-foreground">TM {method.trainingMax} kg</p>{renderCardPills(ex.name, ex)}</div>
            {isTestMaxActive && renderTagChips(ex, 'mb-2')}
            {renderReminderNoteBanner(ex)}
            {!isTestMaxActive && renderWarmupSection(ex, 'cluster')}
            {isTestMaxActive ? renderTestMaxRamp(ex, liveSets) : (
              <>
                <p className="mb-2 text-[11px] text-muted-foreground">Reps en moins : appui long.</p>
                <div className="space-y-2">
                  {Array.from({ length: numSeries }).map((_, seriesIdx) => {
                    const seriesSets = liveSets.slice(seriesIdx * miniPerSeries, (seriesIdx + 1) * miniPerSeries);
                    const allDone = seriesSets.every(s => sets[s.globalIdx].completed);
                    return (
                      <Fragment key={seriesIdx}>
                      <div
                        data-cluster-series={seriesIdx + 1}
                        className={`rounded-xl p-2.5 border transition-all ${
                          allDone ? 'bg-success/15 border-success/40' : 'bg-secondary/40 border-transparent'
                        }`}
                      >
                        <span className="block mb-1.5 text-[11px] font-semibold text-muted-foreground">Série {seriesIdx + 1}</span>
                        <div className="flex items-center gap-1.5">
                          {seriesSets.map(s => (
                            <div key={s.globalIdx} className="flex items-center flex-1">
                              <Pulse done={sets[s.globalIdx].completed} className="flex flex-1">
                              <button
                                {...holdHandlers(s.globalIdx, () => onTapMiniSeries(s.globalIdx), () => restAfterBox(ex, s.globalIdx))}
                                className={`flex-1 min-h-11 flex items-center justify-center rounded-lg text-xs font-mono font-medium transition-colors ${
                                  sets[s.globalIdx].completed && sets[s.globalIdx].failed ? 'bg-destructive/20 text-destructive'
                                    : sets[s.globalIdx].completed ? 'bg-success text-success-foreground'
                                    : s.globalIdx === nextSetOf(sets, ex.id) ? 'bg-background/60 set-next-box' : 'bg-background/60 text-foreground'
                                }`}
                                aria-pressed={sets[s.globalIdx].completed}
                              >
                                <span className={lighterWeight(s.globalIdx) && !sets[s.globalIdx].completed ? 'text-warning' : ''}>{sets[s.globalIdx].weight}kg</span>&nbsp;× {sets[s.globalIdx].reps}{sets[s.globalIdx].failed && `/${sets[s.globalIdx].targetReps}`}
                              </button>
                              </Pulse>
                            </div>
                          ))}
                        </div>
                        {/* Mouvement Force : une note par série, posée sur sa dernière mini-série. */}
                        {allDone && renderSetRpeSlider(ex.name, seriesSets[seriesSets.length - 1].globalIdx, `Série ${seriesIdx + 1}`)}
                        {/* Chrono automatique décoché : le mini-repos se lance à la main. */}
                        {!autoRest && miniPerSeries > 1 && (
                          <button
                            onClick={() => restTimerRef.current?.startWithDuration(restMiniSeries, { quiet: dockOpen })}
                            className="mt-1.5 w-full min-h-11 flex items-center justify-center gap-1.5 rounded-lg border border-border text-[11px] font-medium text-accent-blue active:bg-accent-blue/10"
                          >
                            <Timer size={12} /> Mini-repos {formatRestLabel(restMiniSeries)}
                          </button>
                        )}
                      </div>
                      {/* Le repos entre deux séries se place là où il se prend : entre elles. */}
                      {seriesIdx < numSeries - 1 && (
                        <div className="flex items-center gap-2 !-my-0.5">
                          <span aria-hidden="true" className="h-px flex-1 bg-border" />
                          <button
                            onClick={() => restTimerRef.current?.startWithDuration(restSeries, { quiet: dockOpen })}
                            className="touch-target flex items-center gap-1 px-2 text-[11px] font-medium text-accent-blue"
                          >
                            <Timer size={12} /> Repos {formatRestLabel(restSeries)}
                          </button>
                          <span aria-hidden="true" className="h-px flex-1 bg-border" />
                        </div>
                      )}
                      </Fragment>
                    );
                  })}
                </div>
                {renderEffortPrompt(ex.id)}
              </>
            )}
          </div>
        );
      })}

      {/* EMOM Block(s) in session — continuous auto-beeping countdown, one card per exercise using the method */}
      {selectedType && selectedType.exercises.filter(ex => getEffectiveMethod(ex)?.type === 'emom').map(ex => {
        const method = getEffectiveMethod(ex) as EMOMMethod;
        const { durationMinutes } = getEmomConfig(method);
        const liveSets = sets
          .map((s, i) => ({ ...s, globalIdx: i }))
          .filter(s => s.exerciseId === ex.id && !s.isWarmup);
        if (liveSets.length === 0) return null;
        const isTestMaxActive = liveSets.some(s => sets[s.globalIdx].isTestMax);

        const handleMinuteComplete = (minuteNumber: number) => {
          if (!emomAutoCheck) return;
          const target = liveSets[minuteNumber - 1];
          if (target && !sets[target.globalIdx].completed) recordBox(target.globalIdx, boxRepsOf(target.globalIdx));
        };

        // Même charge et mêmes reps à chaque minute (le cas normal) : dites une seule fois
        // sous le chrono, les cases ne portent plus que leur numéro.
        const first = sets[liveSets[0].globalIdx];
        const plannedReps = (s: SetLog) => s.targetReps ?? s.reps;
        const sameEveryMinute = liveSets.every(s => sets[s.globalIdx].weight === first.weight && plannedReps(sets[s.globalIdx]) === plannedReps(first));

        return exerciseCard(ex.id,
          <div className="glass-card px-4 pb-4 pt-1.5">
            <ExerciseMenu
              className="mb-1"
              label={`Options de ${ex.name}`}
              tool={plateTool({ id: ex.id, name: ex.name, equipment: getEffectiveTags(ex).equipment })}
              actions={[]}
              panel={close => <>{renderTagControls(ex)}{!isTestMaxActive && renderMethodControls(ex, 'emom', close)}{renderMenuEffort(true, ex.id)}</>}
              {...rpeSummaryProps(ex)}
            >
              <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <h3 className="flex min-h-11 items-center text-base font-bold text-foreground">{ex.name}</h3>
              </div>
            </ExerciseMenu>
            <div className="mb-2 flex items-center gap-2"><p className="text-xs text-muted-foreground">TM {method.trainingMax} kg</p>{renderCardPills(ex.name, ex)}</div>
            {isTestMaxActive && renderTagChips(ex, 'mb-2')}
            {renderReminderNoteBanner(ex)}
            {!isTestMaxActive && renderWarmupSection(ex, 'emom')}
            {isTestMaxActive ? renderTestMaxRamp(ex, liveSets) : (
              <>
                <label className="flex min-h-11 items-center justify-between mb-1 -mt-1 cursor-pointer">
                  <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Check size={12} className="text-accent-blue" /> Validation automatique
                  </span>
                  <input
                    type="checkbox"
                    checked={emomAutoCheck}
                    onChange={e => setEmomAutoCheck(e.target.checked)}
                    className="w-4 h-4 accent-accent-blue"
                  />
                </label>
                <div className="mb-3">
                  <EmomTimer
                    slot={openUnit?.key === ex.id ? emomSlot : null}
                    parked={emomParked.current[ex.id]}
                    parking={() => (modeRef.current === 'history' ? { current: emomParked.current, key: ex.id } : null)}
                    totalMinutes={durationMinutes}
                    onMinuteComplete={handleMinuteComplete}
                    detail={!sameEveryMinute ? undefined : lighterWeight(liveSets[0].globalIdx) ? <><span className="text-warning">{first.weight} kg</span> × {plannedReps(first)}</> : `${first.weight} kg × ${plannedReps(first)}`}
                  />
                </div>
                <p className="mb-2 text-[11px] text-muted-foreground">Reps en moins : appui long.</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {liveSets.map((s, minuteIdx) => (
                    <Pulse key={s.globalIdx} done={sets[s.globalIdx].completed} className="grid">
                    <button
                      {...holdHandlers(s.globalIdx, () => toggleBox(s.globalIdx))}
                      className={`min-h-12 rounded-lg py-1.5 text-lg font-mono font-semibold transition-colors ${
                        sets[s.globalIdx].completed && sets[s.globalIdx].failed ? 'bg-destructive/20 text-destructive'
                          : sets[s.globalIdx].completed ? 'bg-success text-success-foreground'
                          : s.globalIdx === nextSetOf(sets, ex.id) ? 'bg-secondary/50 set-next-box' : 'bg-secondary/50 text-foreground'
                      }`}
                      aria-label={`Min ${minuteIdx + 1} · ${sets[s.globalIdx].weight} kg × ${sets[s.globalIdx].reps}`}
                      aria-pressed={sets[s.globalIdx].completed}
                    >
                      {minuteIdx + 1}
                      {sets[s.globalIdx].failed ? (
                        <span className="block text-[11px] font-medium">{sets[s.globalIdx].reps}/{sets[s.globalIdx].targetReps} reps</span>
                      ) : !sameEveryMinute && (
                        <span className="block text-[11px] font-medium">{sets[s.globalIdx].weight}kg×{sets[s.globalIdx].reps}</span>
                      )}
                    </button>
                    </Pulse>
                  ))}
                </div>
                {renderEffortPrompt(ex.id, false, true)}
              </>
            )}
          </div>
        );
      })}

      {/* Regular exercises + Supersets */}
      <div className="mb-4 space-y-2">
        {(() => {
          const sortableBlocks = blocks.map(b => ({
            key: b.kind === 'superset' ? b.groupId : b.exerciseId,
            block: b,
          }));
          const reorderBlocks = (newOrder: typeof sortableBlocks) => {
            const pinnedIdxs = sets.map((_, i) => i).filter(i =>
              fiveThreeOneExerciseIds.has(sets[i].exerciseId) || clusterExerciseIds.has(sets[i].exerciseId) || emomExerciseIds.has(sets[i].exerciseId)
            );
            const idxsByKey = new Map<string, number[]>();
            blocks.forEach(b => {
              const key = b.kind === 'superset' ? b.groupId : b.exerciseId;
              const idxs = b.kind === 'superset'
                ? b.series.flatMap(s => [s.aIdx, ...s.aDropIdxs, s.bIdx, ...s.bDropIdxs])
                : b.entries.map(e => e.globalIdx);
              idxsByKey.set(key, idxs);
            });
            const newRegular = newOrder.flatMap(item => (idxsByKey.get(item.key) || []).map(i => sets[i]));
            const pinnedSets = pinnedIdxs.map(i => sets[i]);
            setSets([...pinnedSets, ...newRegular]);
          };
          // Merges two currently-standalone exercises into one superset for the rest of
          // this session — existing sets on each side keep their own logged weight/reps
          // (just gain a shared supersetGroupId/role), the shorter side is padded up to
          // match the longer one's round count by repeating its own last round, same
          // convention addSupersetRound already uses when adding a fresh round.
          const linkExercisesIntoSuperset = (aId: string, bId: string) => {
            const groupId = `ss-${Date.now()}`;
            setSets(prev => {
              const aAnchors = prev.filter(s => s.exerciseId === aId && !s.dropSetStage);
              const bAnchors = prev.filter(s => s.exerciseId === bId && !s.dropSetStage);
              const roundCount = Math.max(aAnchors.length, bAnchors.length);
              const tagged = prev.map(s => {
                if (s.exerciseId === aId) return { ...s, supersetGroupId: groupId, supersetRole: 'A' as const };
                if (s.exerciseId === bId) return { ...s, supersetGroupId: groupId, supersetRole: 'B' as const };
                return s;
              });
              const padded = [...tagged];
              const addRounds = (exerciseId: string, role: 'A' | 'B', existing: SetLog[]) => {
                if (existing.length === 0) return;
                const name = existing[0].exerciseName;
                for (let i = existing.length; i < roundCount; i++) {
                  if (free) { padded.push(nextFreeSet(padded.filter(s => s.exerciseId === exerciseId))); continue; }
                  const lastOfThis = [...padded].reverse().find(s => s.exerciseId === exerciseId && !s.dropSetStage);
                  padded.push({
                    exerciseId, exerciseName: name, setNumber: i + 1,
                    reps: lastOfThis?.reps ?? 10, weight: lastOfThis?.weight ?? 0,
                    completed: false, supersetGroupId: groupId, supersetRole: role,
                    equipment: lastOfThis?.equipment, unilateral: lastOfThis?.unilateral,
                  });
                }
              };
              addRounds(aId, 'A', aAnchors);
              addRounds(bId, 'B', bAnchors);
              return padded;
            });
          };
          // Splits a superset back into its two standalone exercises for the rest of this
          // session — each side keeps its own already-logged rounds/weights, just loses the
          // shared supersetGroupId/role. Reversible (Lier can re-pair them any time), so no
          // confirmation prompt, same as the drop-set toggle right next to it.
          const unlinkSuperset = (groupId: string) => {
            setOpenKey(sets.find(s => s.supersetGroupId === groupId)?.exerciseId ?? null);
            setSets(prev => prev.map(s => (
              s.supersetGroupId === groupId ? { ...s, supersetGroupId: undefined, supersetRole: undefined } : s
            )));
          };
          return (
            <>
            <div ref={listRef}>
            <SortableList items={sortableBlocks} onReorder={reorderBlocks} onDragStart={foldWhileDragging} onDragStop={unfoldAfterDrag}>
              {({ key, block }) => exerciseCard(key, (() => {
          // Séance libre : tant qu'un exercice n'a pas de nom (ou qu'elle le change), sa carte est la saisie du nom.
          const naming = (block.kind === 'superset' ? [[block.aId, block.aName], [block.bId, block.bName]] : [[block.exerciseId, block.name]])
            .find(([id, n]) => (free && id === renamingExerciseId) || n === UNNAMED_EXERCISE);
          if (naming) {
            const [id, current] = naming;
            const unnamed = current === UNNAMED_EXERCISE;
            return (
              <FreeExerciseName
                key={`${id}-name`}
                title={unnamed ? (blocks.length === 1 ? 'Premier exercice' : 'Exercice') : 'Changer d’exercice'}
                initial={unnamed ? '' : current}
                sessions={freeSource}
                workoutTypes={data.workoutTypes}
                autoFocus={id === renamingExerciseId}
                onPick={tags => (free ? setFreeExercise : nameAddedExercise)(id, { exerciseName: tags.exerciseName, equipment: tags.equipment, unilateral: tags.unilateral })}
                onCancel={unnamed ? undefined : () => setRenamingExerciseId(null)}
                onRemove={!free || blocks.length > 1 ? () => setSets(prev => {
                  // Le partenaire d'un superset redevient un exercice seul, ses séries visibles.
                  const group = prev.find(s => s.exerciseId === id)?.supersetGroupId;
                  return prev.filter(s => s.exerciseId !== id)
                    .map(s => (group && s.supersetGroupId === group ? { ...s, supersetGroupId: undefined, supersetRole: undefined } : s));
                }) : undefined}
              />
            );
          }

          if (block.kind === 'superset') {
            // A round's Check completes BOTH sides together, each side along with its own
            // drop-set cascade (if any) — same "anchor + its drops validate as one group"
            // convention as the standalone exercise cascade (toggleCascade).
            const toggleSeries = (serie: SupersetBlock['series'][number]) => toggleGroup([serie.aIdx, ...serie.aDropIdxs, serie.bIdx, ...serie.bDropIdxs]);
            // One reminder note per superset (not one per exercise inside it) — attached
            // to the A exercise, same "A is canonical for the pair" convention as sets
            // count above. Absent for a temp/ad-hoc exercise with no template to attach to.
            // Un exercice de passage (ajouté pendant la séance) a droit au matériel et au RPE comme sur sa carte seule.
            const standIn = (id: string, name: string): Exercise => ({ id, name, sets: 0, reps: 0, equipment: liveSetOf(id)?.equipment, unilateral: liveSetOf(id)?.unilateral });
            // La note se garde dans le programme : sur le premier des deux qui y est.
            const noteEx = free ? undefined : selectedType?.exercises.find(e => e.id === block.aId) ?? selectedType?.exercises.find(e => e.id === block.bId);
            const templateAEx = selectedType?.exercises.find(e => e.id === block.aId) ?? standIn(block.aId, block.aName);
            const templateBEx = selectedType?.exercises.find(e => e.id === block.bId) ?? standIn(block.bId, block.bName);
            return (
              <div key={block.groupId} className="glass-card p-4">
                <ExerciseMenu
                  className="mb-2"
                  label={`Options du superset ${block.aName} + ${block.bName}`}
                  actions={menuActions(
                    // Même bascule que sur un exercice simple : montre « + Drop set » sous A
                    // et B à chaque tour.
                    {
                      key: 'drop-set',
                      label: 'Drop set',
                      ariaLabel: 'Activer le mode drop set pour ce superset',
                      icon: <TrendingDown size={16} />,
                      onSelect: () => setDropSetPickerFor(dropSetPickerFor === block.groupId ? null : block.groupId),
                      toggle: true,
                      first: true,
                      active: dropSetPickerFor === block.groupId,
                    },
                  )}
                  panel={() => (
                    <>
                      {templateAEx && renderTagControls(templateAEx, block.aName)}
                      {templateBEx && renderTagControls(templateBEx, block.bName)}
                      {renderMenuEffort(false, block.aId, block.bId)}
                    </>
                  )}
                >
                  <DragHandle />
                  {/* Ce qui concerne les deux exercices ; le reste est dans la colonne de chacun. */}
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <p className={`mr-auto min-w-0 text-xs text-muted-foreground ${usualSets(block.aId) ? '' : 'truncate'}`}><span className="sr-only">Superset</span> {fewerSets(block.aId, block.series.length, true) ?? <>{block.series.length} série{block.series.length > 1 ? 's' : ''}</>}</p>
                    {noteEx && noteChip(noteEx)}
                    <CardChip onClick={() => unlinkSuperset(block.groupId)} aria-label={`Délier le superset ${block.aName} + ${block.bName}`} title="Délier ce superset">
                      <Unlink2 size={14} className="text-accent-blue" aria-hidden /> Délier
                    </CardChip>
                  </div>
                </ExerciseMenu>
                <div className="mb-2 grid grid-cols-2">
                  {[{ id: block.aId, name: block.aName, ex: templateAEx }, { id: block.bId, name: block.bName, ex: templateBEx }].map(({ id, name, ex }, column) => {
                    const rpe = ex && forceRpeSummary(ex);
                    return (
                      <div key={id} role="group" aria-label={name} className={`flex min-w-0 flex-col items-center px-0.5 ${column ? 'border-l border-border' : ''}`}>
                        {renamingExerciseId === id ? (
                          <input
                            autoFocus
                            value={renameValue}
                            onChange={e => setRenameValue(e.target.value)}
                            onBlur={() => { updateExerciseName(id, renameValue.trim() || name); setRenamingExerciseId(null); }}
                            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                            className="min-h-11 w-full min-w-0 border-b border-accent-blue/60 bg-transparent text-center text-sm font-semibold text-foreground outline-none"
                            placeholder="Nom de l'exercice"
                          />
                        ) : (
                          <button
                            onClick={() => { setRenamingExerciseId(id); setRenameValue(name); }}
                            className="flex min-h-11 w-full min-w-0 items-center justify-center gap-1 text-center text-sm font-semibold text-foreground transition-colors active:text-accent-blue"
                            title="Renommer pour cette séance"
                          >
                            <span className="line-clamp-2 leading-tight">{name}</span>
                            <Pencil size={10} className="text-muted-foreground shrink-0" />
                          </button>
                        )}
                        {rpe && <p className="font-mono text-[11px]" style={{ color: rpe.color }}>{rpe.text}</p>}
                        {historyChip(name)}
                        {ex ? renderTagChips(ex, '-mt-1.5 max-w-full justify-center', true, plateTool({ id, name, equipment: getEffectiveTags(ex).equipment })) : plateTool({ id, name })}
                      </div>
                    );
                  })}
                </div>
                {noteEx && renderReminderNoteBanner(noteEx)}
                {renderOtherMachine(block.aId, block.aName)}
                {renderOtherMachine(block.bId, block.bName)}

                <div className="space-y-2">
                  {block.series.map((serie, localIdx, rounds) => {
                    const nextRound = nextPosition(rounds.map(r => [r.aIdx, ...r.aDropIdxs, r.bIdx, ...r.bDropIdxs].every(i => sets[i].completed)));
                    const allIdxs = [serie.aIdx, ...serie.aDropIdxs, serie.bIdx, ...serie.bDropIdxs];
                    const allDone = allIdxs.every(i => sets[i].completed);
                    const rows = [
                      { role: 'A' as const, name: block.aName, idx: serie.aIdx, dropIdxs: serie.aDropIdxs, templateEx: templateAEx },
                      { role: 'B' as const, name: block.bName, idx: serie.bIdx, dropIdxs: serie.bDropIdxs, templateEx: templateBEx },
                    ];
                    return (
                      <div
                        key={localIdx}
                        className={`rounded-xl px-2.5 py-1.5 border transition-all ${
                          allDone ? 'bg-success/15 border-success/40' : 'bg-secondary/40 border-transparent'
                        }`}
                      >
                        <div className="relative z-10 -mb-1 flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-muted-foreground">Série {localIdx + 1}</span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => removeSupersetRound(serie)}
                              className="touch-target inline-flex items-center justify-center text-muted-foreground active:text-destructive"
                              aria-label={`Supprimer la série ${localIdx + 1} (${block.aName} + ${block.bName})`}
                            >
                              <Trash2 size={14} />
                            </button>
                            <button
                              onClick={() => toggleSeries(serie)}
                              className={`touch-target rounded-lg p-1.5 transition-colors ${
                                allDone ? 'text-success glow-success'
                                  : localIdx === nextRound ? 'set-next' : 'text-muted-foreground active:text-success'
                              }`}
                              aria-label={allDone ? `Série ${localIdx + 1} validée` : `Valider la série ${localIdx + 1}`}
                              aria-pressed={allDone}
                            >
                              <CheckPulse done={allDone} size={18} />
                            </button>
                          </div>
                        </div>
                        {/* Les deux exercices côte à côte, chacun sous sa colonne du haut. */}
                        <div className="grid grid-cols-2">
                          {rows.map((row, column) => (
                            <div key={row.role} className={`min-w-0 pb-1.5 ${column ? SECOND_COLUMN : ''}`}>
                              <div className="flex items-center justify-center gap-1">
                                <p className="min-w-0 truncate py-1 text-xs text-foreground/80">{row.name}</p>
                                {isBodyweightOptionalExercise(row.name) && (
                                  <span className="flex shrink-0 items-center gap-1">
                                    <span className="text-[9px] text-muted-foreground">pdc</span>
                                    <button
                                      type="button"
                                      onClick={() => toggleWeightSign(row.idx)}
                                      className="w-5 h-5 shrink-0 rounded-md bg-background/60 text-muted-foreground text-[10px] leading-none font-bold"
                                      aria-label={sets[row.idx].weight < 0 ? 'Assisté (élastique/machine) — repasser en lesté' : 'Lesté — passer en assisté (élastique/machine)'}
                                      title={sets[row.idx].weight < 0 ? 'Assisté' : 'Lesté'}
                                    >
                                      {sets[row.idx].weight < 0 ? '−' : '+'}
                                    </button>
                                  </span>
                                )}
                              </div>
                              <div className={SUPERSET_ROW}>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={weightDraft[row.idx] ?? shownWeight(sets[row.idx])}
                                onChange={e => updateSet(row.idx, 'weight', e.target.value)}
                                onFocus={e => onWeightFocus(e, row.idx)}
                                onBlur={e => finalizeWeightOnBlur(row.idx, e.target.value)}
                                className={`w-full min-w-0 bg-background/60 rounded-md text-sm text-center outline-none font-mono py-1 ${lighterWeight(row.idx) ? 'text-warning' : 'text-foreground'}`}
                                placeholder="kg"
                                aria-label={`Poids série ${localIdx + 1}, ${row.name} (kg)`}
                              />
                              <span className="text-muted-foreground text-xs">×</span>
                              <input
                                type="number"
                                inputMode="numeric"
                                value={repsDraft[row.idx] ?? (sets[row.idx].reps || '')}
                                onChange={e => updateSet(row.idx, 'reps', e.target.value)}
                                onFocus={e => e.target.select()}
                                onBlur={e => finalizeRepsOnBlur(row.idx, e.target.value)}
                                className={`w-full min-w-0 bg-background/60 rounded-md text-sm text-center outline-none font-mono py-1 ${
                                  sets[row.idx].amrap ? 'text-foreground placeholder:text-muted-foreground' : free ? 'text-foreground placeholder:text-muted-foreground/60' : 'text-foreground'
                                }`}
                                aria-label={`Répétitions série ${localIdx + 1}, ${row.name}`}
                                data-reps={row.idx}
                                placeholder={repsHint(row.idx, localIdx) ?? (sets[row.idx].amrap ? 'Max' : sets[row.idx].timed ? 'sec' : 'reps')}
                              />
                              <span className="text-center text-[10px] text-muted-foreground">{repsUnit(sets[row.idx])}</span>
                              </div>
                              {renderLastTime(row.name, localIdx, row.idx)}
                              {row.dropIdxs.map((dropIdx, dropI) => (
                                <div key={dropIdx} className={`mt-1.5 ${SUPERSET_ROW}`} data-drop={row.role}>
                                  <span className="col-span-3 text-center text-[11px] font-medium leading-4 text-muted-foreground">Drop {dropI + 1}</span>
                                  <button
                                    onClick={() => removeSet(dropIdx)}
                                    className="touch-target col-start-4 row-span-2 row-start-1 inline-flex items-end justify-center pb-1.5 text-muted-foreground active:text-destructive"
                                    aria-label={`Supprimer Drop ${dropI + 1} ${row.role}`}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={weightDraft[dropIdx] ?? shownWeight(sets[dropIdx])}
                                    onChange={e => updateSet(dropIdx, 'weight', e.target.value)}
                                    onFocus={e => onWeightFocus(e, dropIdx)}
                                    onBlur={e => finalizeSimpleWeightOnBlur(dropIdx, e.target.value)}
                                    className={`w-full min-w-0 bg-background/60 rounded-md text-sm text-center outline-none font-mono py-1 ${lighterWeight(dropIdx) ? 'text-warning' : 'text-foreground'}`}
                                    placeholder="kg"
                                    aria-label={`Poids Drop ${dropI + 1} ${row.role}, ${row.name} (kg)`}
                                  />
                                  <span className="text-muted-foreground text-xs">×</span>
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    value={repsDraft[dropIdx] ?? (sets[dropIdx].reps || '')}
                                    onChange={e => updateSet(dropIdx, 'reps', e.target.value)}
                                    onFocus={e => e.target.select()}
                                    onBlur={e => finalizeRepsOnBlur(dropIdx, e.target.value)}
                                    className="w-full min-w-0 bg-background/60 rounded-md text-sm text-center outline-none font-mono py-1 text-foreground"
                                    aria-label={`Répétitions Drop ${dropI + 1} ${row.role}, ${row.name}`}
                                  />
                                </div>
                              ))}
                            {dropSetPickerFor === block.groupId && (
                              <button
                                onClick={() => addDropSet(row.role === 'A' ? block.aId : block.bId, row.name, row.idx)}
                                className="btn-secondary-outline mx-auto mt-1.5 w-[calc(100%-0.75rem)] min-h-11 flex items-center justify-center gap-1 rounded-lg text-[10px] font-medium"
                              >
                                <TrendingDown size={10} /> + Drop set
                              </button>
                            )}
                            </div>
                          ))}
                        </div>
                        {rows.map(row => (
                          <div key={row.role}>
                            {sets[row.idx].completed && ratesSetsFor(data, row.name) && <p className="truncate px-3 pt-2 text-[11px] text-muted-foreground">{row.name}</p>}
                            {renderSetRpeSlider(row.name, row.idx, `Série ${localIdx + 1}`)}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
                {renderEffortPrompt(block.aId, true)}
                {renderEffortPrompt(block.bId, true)}
                {renderSuggestion(block.aId, block.aName, true)}
                {renderSuggestion(block.bId, block.bName, true)}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    onClick={() => addSupersetRound(block)}
                    className="btn-secondary-outline min-h-11 flex items-center gap-1 px-3 rounded-lg text-xs font-medium"
                  >
                    <Plus size={12} /> Ajouter une série
                  </button>
                  <div className="ml-auto flex flex-wrap justify-end gap-2">
                    {renderSuggestion(block.aId, block.aName, true, 'pill')}
                    {renderSuggestion(block.bId, block.bName, true, 'pill')}
                  </div>
                </div>
              </div>
            );
          }

          const { exerciseId, name, entries: exerciseSets } = block;
          const isTestMaxActive = exerciseSets.some(s => sets[s.globalIdx].isTestMax);
          const variantKey = comparisonKey(sets[exerciseSets[0].globalIdx]);
          // Séance libre : la même dernière fois que celle qui a rempli la charge.
          const other = onOtherMachine(exerciseId);
          const lastPerf = other ? lastOnOtherMachine(freeSource, liveSetOf(exerciseId)!, topWeightOf(exerciseSets.map(e => sets[e.globalIdx])))
            : free ? freeLast(sets[exerciseSets[0].globalIdx])?.best : getLastPerformance(name, variantKey);
          const absRecord = other ? null : getAbsoluteRecord(name, variantKey);
          const isTemp = exerciseId.startsWith('temp-');
          const methodEx = methodConfigMap.get(exerciseId);
          // Reminder notes persist on the WorkoutType template — a temp exercise (added
          // ad hoc for this session only, never saved to the template) has nothing to
          // attach a note to, so it just doesn't get the button.
          const templateEx = !isTemp ? selectedType?.exercises.find(e => e.id === exerciseId) : undefined;
          // RPE has no such constraint — it's local session state keyed by exerciseId
          // (exerciseDifficulty), not persisted on the template — so a temp exercise gets
          // a lightweight stand-in Exercise for the helpers that expect one.
          const rpeEx: Exercise = templateEx ?? { id: exerciseId, name, sets: 0, reps: 0 };
          // Other standalone exercises in this session she could link this one with — the
          // "Lier" button/list replacing the drag-to-link gesture (found unintuitive).
          // 531/cluster/emom exercises are pinned/rendered separately and never appear in
          // `blocks`, so they're naturally excluded here too, same as before.
          // Un exercice encore sans nom ne peut pas encore être lié.
          const linkTargets = blocks.filter((b): b is SingleBlock => b.kind === 'single' && b.exerciseId !== exerciseId && b.name !== UNNAMED_EXERCISE);
          // "Série N" numbers only the plain rows, skipping over any interleaved drop-set
          // rows — a drop set inserted after Série 2 must not bump the plain Série 3 that
          // follows it to "Série 4". Shared between the row list and the picker chips
          // below so both always agree.
          const seriesNumberByGlobalIdx = new Map<number, number>();
          // Every drop-set row (and its own anchor) maps back to the anchor's globalIdx —
          // needed so "+ Drop set", rendered under the *last* stage of a cascade, still
          // cascades off the original reference set (P0/R0), never off a prior drop stage.
          const anchorGlobalIdxByGlobalIdx = new Map<number, number>();
          // A series + its drop(s) is validated as ONE unit (a bit like a superset pairs
          // A+B under one checkmark) — this maps an anchor's globalIdx to every globalIdx
          // in its own cascade (itself included), so toggling the anchor's Check marks the
          // whole group done/undone together instead of each stage needing its own tap.
          const cascadeGlobalIdxsByAnchor = new Map<number, number[]>();
          {
            let seriesCounter = 0;
            let currentAnchor = -1;
            exerciseSets.forEach(e => {
              if (!sets[e.globalIdx].dropSetStage) {
                seriesNumberByGlobalIdx.set(e.globalIdx, ++seriesCounter);
                currentAnchor = e.globalIdx;
                cascadeGlobalIdxsByAnchor.set(currentAnchor, [currentAnchor]);
              } else if (currentAnchor !== -1) {
                cascadeGlobalIdxsByAnchor.get(currentAnchor)!.push(e.globalIdx);
              }
              anchorGlobalIdxByGlobalIdx.set(e.globalIdx, currentAnchor);
            });
          }
          return (
            <div key={exerciseId} className="glass-card px-4 pb-4 pt-1.5">
              {/* Les actions secondaires sont rangées dans « ⋯ » pour que les séries restent
                  au premier plan. Équipement et RPE sont un état de séance indexé par
                  exerciseId : un exercice temporaire y a droit via rpeEx. La note reste liée
                  au modèle : elle n'a de sens que pour une prochaine fois. */}
              <ExerciseMenu
                label={`Options de ${name}`}
                tool={plateTool({ id: exerciseId, name, equipment: getEffectiveTags(rpeEx).equipment })}
                {...rpeSummaryProps(rpeEx)}
                actions={menuActions(
                  // Reveals a "+ Drop set" trigger under each plain series below — lets her
                  // cascade from any of them, not just the last one.
                  {
                    key: 'drop-set',
                    label: 'Drop set',
                    ariaLabel: 'Activer le mode drop set pour cet exercice',
                    icon: <TrendingDown size={16} />,
                    onSelect: () => setDropSetPickerFor(dropSetPickerFor === exerciseId ? null : exerciseId),
                    toggle: true,
                    first: true,
                    active: dropSetPickerFor === exerciseId,
                  },
                )}
                showAll={linkTargets.length > 0}
                panel={close => (
                  <>
                    {renderTagControls(rpeEx)}
                    {methodEx && !isTestMaxActive && renderMethodControls(methodEx, 'none', close)}
                    {linkTargets.length > 0 && menuSection('Lier en superset avec', (
                      // Deux noms par ligne, tous affichés : jamais de liste qui défile (demande de Lisa).
                      <div className="grid grid-cols-2 gap-1">
                        {linkTargets.map(b => (
                          <button
                            key={b.exerciseId}
                            type="button"
                            onClick={() => { close(); linkExercisesIntoSuperset(exerciseId, b.exerciseId); }}
                            aria-label={`Lier avec ${b.name}`}
                            className={`${menuOption(false)} min-w-0 !px-1.5 !text-[10px] leading-tight`}
                          >
                            <span className="line-clamp-2">{b.name}</span>
                          </button>
                        ))}
                      </div>
                    ))}
                    {renderMenuEffort(false, exerciseId)}
                  </>
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <DragHandle />

                  {renamingExerciseId === exerciseId ? (
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={e => setRenameValue(e.target.value)}
                      onBlur={() => { updateExerciseName(exerciseId, renameValue.trim() || name); setRenamingExerciseId(null); }}
                      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      className="bg-transparent text-foreground font-semibold outline-none flex-1 min-w-0 text-sm border-b border-accent-blue/60"
                      placeholder="Nom de l'exercice"
                    />
                  ) : (
                    <>
                      <h3 className="min-w-0 truncate text-base font-bold text-foreground">{name}</h3>
                      <button
                        onClick={() => { setRenamingExerciseId(exerciseId); setRenameValue(name); }}
                        className="touch-target -ml-1.5 inline-flex items-center justify-start p-1 text-muted-foreground active:text-accent-blue shrink-0"
                        aria-label={`Changer le nom de ${name} pour cette séance`}
                        title="Renommer pour cette séance (ex. quel équipement utilisé)"
                      >
                        <Pencil size={12} />
                      </button>
                    </>
                  )}
                </div>
              </ExerciseMenu>

              <div className="mb-2 flex items-center gap-2">
                <div className="min-w-0">
                  {lastPerf && (
                    <p className="text-[11px] text-muted-foreground">
                      Dernière: <span className={`font-medium ${absRecord && lastPerf.weight === absRecord.weight && lastPerf.reps === absRecord.reps ? 'text-success' : 'text-foreground/80'}`}>{lastPerf.weight}kg × {lastPerf.reps}</span>
                    </p>
                  )}
                  {absRecord && (
                    <p className="text-[11px] text-muted-foreground">
                      Max: <span className="font-medium text-success">{absRecord.weight}kg × {absRecord.reps}</span>
                    </p>
                  )}
                </div>
                {renderCardPills(name, templateEx)}
              </div>

              {isTestMaxActive && renderTagChips(rpeEx, 'mb-2')}

              {templateEx && renderReminderNoteBanner(templateEx)}
              {!isTestMaxActive && renderWarmupSection(rpeEx, methodEx ? 'none' : undefined, undefined, renderSuggestion(exerciseId, name, false, 'pill'))}

              {isTestMaxActive && templateEx ? renderTestMaxRamp(templateEx, exerciseSets) : (
              <>
              <div className="mb-2 ml-6 flex min-h-4 items-center gap-3">
                <SetDots states={exerciseSets.map(e => sets[e.globalIdx].completed)} next={exerciseSets.findIndex(e => e.globalIdx === nextSetOf(sets, exerciseId))} className="min-w-0 flex-1" />
                {fewerSets(exerciseId, exerciseSets.filter(e => !sets[e.globalIdx].dropSetStage).length)}
              </div>

              {free && (() => {
                const own = exerciseSets.map(e => sets[e.globalIdx]);
                if (other) return null;
                const last = freeLast(own[0]);
                if (last) return <p className="mb-1 text-[11px] text-foreground/80">Dernière fois : {new Date(`${last.date}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}, {last.typeName}</p>;
                // Exercice inconnu : elle dit s'il se compte en répétitions ou en secondes.
                if (own.some(s => s.completed)) return null;
                return (
                  <div className="mb-2 grid grid-cols-2 gap-1" role="group" aria-label={`Compter ${name} en`}>
                    {[{ label: 'Répétitions', timed: undefined }, { label: 'Secondes', timed: true }].map(o => (
                      <button key={o.label} type="button" aria-pressed={!!own[0].timed === !!o.timed} className={menuOption(!!own[0].timed === !!o.timed)}
                        onClick={() => setSets(prev => prev.map(s => (s.exerciseId === exerciseId && !s.isWarmup ? { ...s, timed: o.timed } : s)))}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                );
              })()}


              {renderOtherMachine(exerciseId)}

              <div className="space-y-2">
                {(() => {
                  // Groups each anchor series with its own drop-set cascade (if any) into
                  // one array per group — exerciseSets is already ordered so a drop always
                  // immediately follows its anchor (same convention as addDropSet). Purely a
                  // rendering grouping: doesn't touch which rows are individually draggable
                  // (none are, at the set level — only whole exercises/supersets are, via
                  // the SortableList a few levels up), so this can't affect reordering.
                  const cascadeGroups: (typeof exerciseSets)[] = [];
                  exerciseSets.forEach(s => {
                    if (!sets[s.globalIdx].dropSetStage) cascadeGroups.push([s]);
                    else cascadeGroups[cascadeGroups.length - 1]?.push(s);
                  });
                  return cascadeGroups.map(group => {
                    const anchorIdx = group[0].globalIdx;
                    const groupIdxs = cascadeGlobalIdxsByAnchor.get(anchorIdx) ?? [anchorIdx];
                    const groupDone = groupIdxs.every(i => sets[i].completed);
                    return (
                      <div
                        key={anchorIdx}
                        className={`rounded-xl p-2.5 border transition-all ${
                          groupDone ? 'bg-success/10 border-success/25' : 'bg-secondary/40 border-transparent'
                        }`}
                      >
                        {group.map((s, gi) => {
                          const globalIdx = s.globalIdx;
                          const stage = sets[globalIdx].dropSetStage;
                          const rowLabel = stage ? `Drop ${stage}` : `Série ${seriesNumberByGlobalIdx.get(globalIdx)}`;
                          return (
                            <div key={globalIdx}>
                            {!stage && renderLastTime(name, seriesNumberByGlobalIdx.get(globalIdx)! - 1, globalIdx)}
                            <div className={`flex items-center gap-1 py-1 ${stage ? 'ml-4' : ''} ${gi > 0 ? 'mt-1' : ''}`}>
                              <span className={`text-xs shrink-0 whitespace-nowrap ${stage ? 'text-accent-blue font-medium' : 'text-muted-foreground'}`}>
                                {rowLabel}
                              </span>
                              {isBodyweightOptionalExercise(name) && (
                                <button
                                  type="button"
                                  onClick={() => toggleWeightSign(globalIdx)}
                                  className="w-5 h-5 shrink-0 rounded-md bg-background/60 text-muted-foreground text-[10px] leading-none font-bold"
                                  aria-label={sets[globalIdx].weight < 0 ? 'Poids du corps, assisté (élastique/machine) — repasser en lesté' : 'Poids du corps, lesté — passer en assisté (élastique/machine)'}
                                  title={sets[globalIdx].weight < 0 ? 'Assisté' : 'Lesté'}
                                >
                                  {sets[globalIdx].weight < 0 ? '−' : '+'}
                                </button>
                              )}
                              <input
                                type="text"
                                inputMode="decimal"
                                value={weightDraft[globalIdx] ?? shownWeight(sets[globalIdx])}
                                onChange={e => updateSet(globalIdx, 'weight', e.target.value)}
                                onFocus={e => onWeightFocus(e, globalIdx)}
                                onBlur={e => finalizeWeightOnBlur(globalIdx, e.target.value)}
                                className={`w-12 min-w-0 bg-background/60 rounded-md text-sm text-center outline-none font-mono py-1 ${lighterWeight(globalIdx) ? 'text-warning' : 'text-foreground'}`}
                                placeholder="kg"
                                aria-label={`Poids ${rowLabel}, ${name} (kg)`}
                              />
                              <span className="text-muted-foreground text-[10px] shrink-0 whitespace-nowrap">kg ×</span>
                              <input
                                type="number"
                                inputMode="numeric"
                                value={repsDraft[globalIdx] ?? (sets[globalIdx].reps || '')}
                                onChange={e => updateSet(globalIdx, 'reps', e.target.value)}
                                onFocus={e => e.target.select()}
                                onBlur={e => finalizeRepsOnBlur(globalIdx, e.target.value)}
                                className={`w-9 min-w-0 bg-background/60 rounded-md text-sm text-center outline-none font-mono py-1 ${
                                  sets[globalIdx].amrap ? 'text-foreground placeholder:text-muted-foreground' : free ? 'text-foreground placeholder:text-muted-foreground/60' : 'text-foreground'
                                }`}
                                data-reps={globalIdx}
                                placeholder={repsHint(globalIdx, seriesNumberByGlobalIdx.get(globalIdx)! - 1) ?? (sets[globalIdx].amrap ? 'Max' : sets[globalIdx].timed ? 'sec' : 'reps')}
                                aria-label={`Répétitions ${rowLabel}, ${name}`}
                              />
                              <span className="text-[9px] text-muted-foreground shrink-0">{repsUnit(sets[globalIdx])}</span>
                              {!simple && templateEx && offersOneRepMax(templateEx) && countsAsTrueOneRepMax(templateEx) && sets[globalIdx].reps === 1 && (
                                <button
                                  onClick={() => setTrueOneRMConfirm({ exerciseId, name, globalIdx, rpeConfirmed: false })}
                                  className="touch-target shrink-0 flex items-center gap-0.5 px-1.5 rounded-lg text-[10px] font-medium text-accent-blue bg-accent-blue/10"
                                  aria-label={`Valider cette série comme vrai 1RM pour ${name}`}
                                  title="1RM testé ?"
                                >
                                  1RM ?
                                </button>
                              )}
                              <button
                                onClick={() => removeSet(globalIdx)}
                                className={`touch-target ml-auto inline-flex shrink-0 items-center justify-center text-muted-foreground active:text-destructive ${stage ? 'mr-12' : ''}`}
                                aria-label={`Supprimer ${rowLabel}`}
                              >
                                <Trash2 size={14} />
                              </button>
                              {/* One Check for the whole group (on the anchor row only) — now
                                  that anchor + drops share a single visual block, a second
                                  (passive, non-interactive) Check echoed on every drop row
                                  read as "two checkmarks, only one of them works." */}
                              {!stage && (
                                <button
                                  onClick={() => toggleGroup(groupIdxs)}
                                  className={`touch-target inline-flex shrink-0 items-center justify-center rounded-lg p-2 transition-colors ${
                                    groupDone ? 'text-success glow-success'
                                      : groupIdxs.includes(nextSetOf(sets, exerciseId) ?? -1) ? 'set-next' : 'text-muted-foreground active:text-success'
                                  }`}
                                  aria-label={groupDone ? `${rowLabel}${groupIdxs.length > 1 ? ' et son drop set' : ''} validée` : `Valider ${rowLabel}${groupIdxs.length > 1 ? ' et son drop set' : ''}`}
                                  aria-pressed={groupDone}
                                >
                                  <CheckPulse done={groupDone} size={18} />
                                </button>
                              )}
                            </div>
                            {!stage && renderSetRpeSlider(name, globalIdx, rowLabel)}
                            </div>
                          );
                        })}
                        {dropSetPickerFor === exerciseId && (
                          <button
                            onClick={() => addDropSet(exerciseId, name, anchorIdx)}
                            className="btn-secondary-outline w-full min-h-9 flex items-center justify-center gap-1 rounded-lg text-[10px] font-medium mt-1"
                          >
                            <TrendingDown size={10} /> + Drop set
                          </button>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
              {renderEffortPrompt(exerciseId)}
              {renderSuggestion(exerciseId, name)}
              <button
                onClick={() => addSetToExercise(exerciseId, name)}
                className="btn-secondary-outline min-h-11 flex items-center gap-1 px-3 rounded-lg text-xs font-medium mt-2"
              >
                <Plus size={12} /> Ajouter une série
              </button>
              </>
              )}
            </div>
          );
              })())}
            </SortableList>
            </div>
            </>
          );
        })()}

      </div>

      {sessionCardio.map(c => (
        <SessionCardioCard
          key={c.id}
          cardio={c}
          last={lastSameMachine(cardioHistory, c)}
          onChange={next => setSessionCardio(prev => prev.map(x => (x.id === next.id ? next : x)))}
          onEdit={() => setCardioSheet(c)}
          onRemove={() => setSessionCardio(prev => prev.filter(x => x.id !== c.id))}
        />
      ))}
      <div className="mb-6 grid grid-cols-2 gap-2">
        <button onClick={addExerciseToSession} className={`btn-secondary-outline ${addButton}`}>
          <Plus size={16} className="shrink-0" aria-hidden /> Ajouter un exercice
        </button>
        <button onClick={() => setCardioSheet('new')} className={`btn-secondary-outline ${addButton}`} aria-label={sessionCardio.length ? 'Ajouter un autre cardio' : undefined}>
          <Activity size={16} className="shrink-0" aria-hidden /> {sessionCardio.length ? 'Autre cardio' : 'Finir par du cardio'}
        </button>
      </div>

      <button
        onClick={requestFinish}
        disabled={!!finishBlock}
        className="w-full btn-neon font-semibold py-4 rounded-2xl touch-target text-lg flex items-center justify-center gap-2 transition-transform active:scale-95 disabled:opacity-40"
      >
        Terminer la séance <ChevronRight size={20} />
      </button>
      {finishBlock && <p className="mt-2 text-center text-xs text-muted-foreground">{finishBlock}</p>}

    </SwipeBackScreen>

    {/* Floating rest timer — rendered outside the animated wrapper so position:fixed
        stays anchored to the viewport (an animated `transform` ancestor makes iOS Safari
        treat `fixed` descendants as if they were `absolute` to that ancestor instead) */}
    <UndoToast open={!!usualUndo && !programUndo} message={usualUndo?.message ?? ''} onUndo={undoUsual} />
    <UndoToast open={!!programUndo} message="Programme modifié" onUndo={undoProgram} />
    {renderMissedDialog()}
    {mode === 'recap' && (
      <RestTimer key="rest" savedCorner={data.timerCorner} onCornerChange={saveTimerCorner} ref={restTimerRef} defaultSeconds={restSecondsFor(openIsForce.current)} slot={restSlot} slotSeconds={dockRest} docked={dockOpen && !!dock} onRunningChange={onRestChange} />
    )}
    {mode === 'recap' && cardioTimers}
    {dock}

    {methodSwitchConfirm && (
      <div
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setMethodSwitchConfirm(null)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="method-switch-title"
          className="glass-card p-6 max-w-sm w-full"
          onClick={e => e.stopPropagation()}
        >
          <h3 id="method-switch-title" className="text-lg font-bold text-foreground mb-2">
            Changer de méthode va effacer le drop set en cours sur cet exercice. Continuer ?
          </h3>
          <div className="flex gap-3 mt-4">
            <button
              onClick={() => setMethodSwitchConfirm(null)}
              className="flex-1 bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Annuler
            </button>
            <button
              onClick={() => { const c = methodSwitchConfirm; setMethodSwitchConfirm(null); if (c) doApplyMethodOverride(c.ex, c.opt); }}
              className="flex-1 bg-destructive text-destructive-foreground font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Oui, changer
            </button>
          </div>
        </div>
      </div>
    )}

    {cardioSheet && selectedType && (
      <SessionCardioSheet
        initial={cardioSheet === 'new' ? undefined : cardioSheet}
        earlier={cardioHistory}
        template={free ? undefined : { sessionName: selectedType.name, has: c => isInTemplate(cardioTemplate, c) }}
        submitLabel={cardioSheet === 'new' ? 'Ajouter à la séance' : 'Enregistrer'}
        onSubmit={saveSessionCardio}
        onClose={() => setCardioSheet(null)}
      />
    )}

    {askCardioDone && (
      <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={() => setAskCardioDone(false)}>
        <div role="dialog" aria-modal="true" aria-labelledby="cardio-done-title" className="popup-card" onClick={e => e.stopPropagation()}>
          <h3 id="cardio-done-title" className="popup-title">Et ton cardio ?</h3>
          <p className="popup-text">{cardioPhrase(sessionCardio.filter(c => !c.done && !c.startedAt))} : tu l’as fait ?</p>
          <div className="popup-actions">
            <button onClick={() => { setAskCardioDone(false); finishWorkout(sessionCardio.map(c => (c.done || c.startedAt ? c : { ...c, done: true }))); }} className="popup-main btn-neon">
              Oui, c’est fait
            </button>
            <button onClick={() => { setAskCardioDone(false); finishWorkout(); }} className="popup-soft">Non, pas cette fois</button>
          </div>
        </div>
      </div>
    )}

    {showAbandonConfirm && (
      <div
        className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setShowAbandonConfirm(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="abandon-title"
          className="popup-card"
          onClick={e => e.stopPropagation()}
        >
          <h3 id="abandon-title" className="popup-title">
            Voulez-vous vraiment quitter cette séance ?
          </h3>
          <div className="popup-actions">
            <button onClick={() => setShowAbandonConfirm(false)} className="popup-main btn-neon">
              Annuler
            </button>
            <button
              onClick={() => { setShowAbandonConfirm(false); leaveAsDraft(); }}
              className="popup-soft"
            >
              Enregistrer comme brouillon
            </button>
            <button
              onClick={() => { setShowAbandonConfirm(false); doAbandon(); }}
              className="popup-quiet danger"
            >
              Oui, supprimer la séance
            </button>
          </div>
        </div>
      </div>
    )}

    {reminderNoteEditor && (
      <NoteDialog
        name={reminderNoteEditor.name}
        initial={reminderNoteEditor.draft}
        onSave={note => setExerciseReminderNote(reminderNoteEditor.exerciseId, note)}
        onClose={() => setReminderNoteEditor(null)}
      />
    )}

    {trueOneRMConfirm && (
      <div
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setTrueOneRMConfirm(null)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="true-1rm-title"
          className="glass-card p-6 max-w-sm w-full"
          onClick={e => e.stopPropagation()}
        >
          <h3 id="true-1rm-title" className="text-sm font-bold text-foreground mb-1 flex items-center gap-1.5">
            🏆 Vrai 1RM — {trueOneRMConfirm.name}
          </h3>
          <p className="text-[11px] text-muted-foreground mb-4">
            {sets[trueOneRMConfirm.globalIdx].weight} kg × 1 — à valider uniquement si c'était un vrai maximum.
          </p>
          <label className="flex items-start gap-2 text-sm text-foreground mb-4">
            <input
              type="checkbox"
              checked={trueOneRMConfirm.rpeConfirmed}
              onChange={e => setTrueOneRMConfirm({ ...trueOneRMConfirm, rpeConfirmed: e.target.checked })}
              className="w-4 h-4 mt-0.5 accent-accent-blue shrink-0"
            />
            RPE 9-10 sur cette série (proche de l'échec)
          </label>
          <div className="flex gap-3">
            <button
              onClick={() => setTrueOneRMConfirm(null)}
              className="flex-1 bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Annuler
            </button>
            <button
              disabled={!trueOneRMConfirm.rpeConfirmed}
              onClick={() => {
                confirmTrueOneRM(trueOneRMConfirm.exerciseId, trueOneRMConfirm.globalIdx, sets[trueOneRMConfirm.globalIdx].weight);
                setTrueOneRMConfirm(null);
              }}
              className="flex-1 btn-neon font-medium py-2.5 rounded-xl text-sm touch-target disabled:opacity-40"
            >
              Confirmer
            </button>
          </div>
        </div>
      </div>
    )}

    {painNotice !== null && (
      <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={() => setPainNotice(null)}>
        <div role="dialog" aria-modal="true" aria-labelledby="pain-title" className="glass-card p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
          <h3 id="pain-title" className="text-sm font-bold text-warning mb-2">Douleur notée {painNotice} fois</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Tu as coché « Douleur » sur {painNotice} séances en 2 semaines. Adapte la séance si besoin ; si elle persiste, parles-en à un professionnel de santé.
          </p>
          <button onClick={() => setPainNotice(null)} className="w-full btn-neon font-medium py-2.5 rounded-xl text-sm touch-target">
            Compris
          </button>
        </div>
      </div>
    )}

    {tmDialog}
    </>
  );
};

export default WorkoutTab;
