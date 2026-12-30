import { todayIso as localToday } from '@/lib/today';
import DeloadBadge from './DeloadBadge';
import { trackUsage } from '@/lib/usageLog';
import SkippedWork from './SkippedWork';
import FitLine from './FitLine';
import { SupersetSeries, SupersetTitle } from './SupersetRecap';
import { makeSupersetId, pairSupersets, supersetRows } from '@/lib/superset';
import SessionCardioLines from './SessionCardioLines';
import SessionCardioSheet, { MACHINE_ICONS } from './SessionCardioSheet';
import { cardioDetail, includedCardio, machineLabel } from '@/lib/sessionCardio';
import { formatCardioDuration, formatSessionDuration } from '@/lib/cardio';
import type { SessionCardio } from '@/lib/types';
import { formatRepsOrTime, repsUnit } from '@/lib/timedExercise';
import { ReactNode, Fragment, useState, useMemo, useCallback, useRef, useEffect, useLayoutEffect } from 'react';
import { SessionLog, SetLog, AppData, ExerciseMethod, resolveProgramName } from '@/lib/types';
import { isFreeSession } from '@/lib/freeSession';
import { lastTimeFor, sameExercise, sessionRef } from '@/lib/freeHistory';
import { RPE_TONE_COLOR, rpeTone } from '@/lib/exerciseProgress';
import EditExerciseMenu from './EditExerciseMenu';
import MethodDialog from './MethodDialog';
import type { MethodKind } from './ExerciseCard';
import { buildSetMethodResolver } from '@/lib/setMethod';
import SwipeBackScreen from './SwipeBackScreen';
import { isBodyweightOptionalExercise, formatWeightDisplay, otherMachineLabel } from '@/lib/exerciseNormalize';
import { computeSessionTonnage, resolveBodyWeightAtDate, computeBodyweightAdjustedE1RM, bestSuccessfulSet } from '@/lib/tonnage';
import { fairPair } from '@/lib/otherMachine';
import { comparisonKey } from '@/lib/statsPage';
import { isForceFocusExercise, ratesEachSet } from '@/lib/strengthStandards';
import { Trash2, Share2, Plus, TrendingUp, TrendingDown, Minus, ChevronLeft, ChevronDown, Pencil, Activity, Unlink2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatLoad } from '@/lib/formatLoad';
import { countSeries, sessionMethodOf } from '@/lib/seriesCount';
import { loadShareFonts } from '@/hooks/useSessionShare';
import ShareScreen from './ShareScreen';
import { sessionsBefore } from '@/lib/sessionOrder';
import { getPlannedReps, isAllowedReps } from '@/lib/missedReps';
import RpeSlider from './RpeSlider';
import { isSimpleMode } from '@/lib/experienceMode';
import { formatRpe } from '@/lib/effort';
import FeelingPicker from './FeelingPicker';
import SessionNotes, { SavedNotes } from './SessionNotes';
import CardChip from './CardChip';
import Collapse from './Collapse';
import { EquipmentChoices } from './EquipmentPicker';
import FreeExerciseName from './FreeExerciseName';
import { ExerciseTags, freeHistory } from '@/lib/freeHistory';
import { EQUIPMENT_LABELS } from '@/lib/types';
import { roundWeightSmart } from '@/lib/weightRounding';
import { applyBarbellFirstStage, getRecommendedWarmupCount, getWarmupPercentages } from '@/lib/warmup';
import { friendsEnabled } from '@/lib/friendsLaunch';
import type { ScreenId } from '@/lib/screenMemory';
import { useScrollLock } from '@/lib/useScrollLock';
import LegacyDifficulty from './LegacyDifficulty';
import SessionBody from '@/components/SessionBody';
import { sessionMuscles } from '@/lib/muscles';
import { describeFeeling, isWeakSession, FeelingRecord } from '@/lib/feeling';

interface SessionDetailViewProps {
  /** Pour qu'on ne ferme pas d'un balayage une modification en cours. */
  onEditingChange?: (editing: boolean) => void;
  session: SessionLog;
  data: AppData;
  onClose: () => void;
  onUpdate: (updated: SessionLog) => void;
  onDelete?: (sessionId: string) => void;
  /** Nom de la page d'où l'on vient, affiché sur la flèche retour. */
  backLabel?: string;
  /** Si présent : bouton « Ajouter une autre séance ce jour » en bas du récap. */
  onAddAnother?: () => void;
  /** Page montrée dessous quand on glisse pour revenir. */
  under?: ScreenId;
  /** Sous le récap : j'aime et commentaires, quand la séance s'ouvre depuis mon profil. */
  social?: ReactNode;
}

// The "1RM" shown per exercise (recap card) needs the bodyweight-adjusted
// formula for tractions/dips lestés — plain calculate1RM(weight, reps) guards weight<=0
// to 0, which is right for a barbell lift (0kg = "not filled in") but wrong here: 0kg is a
// real bodyweight-only rep and a negative weight is a real assisted rep, both of which
// have a genuine (if small) 1RM once bodyweight is factored in. Using calculate1RM
// directly on the raw delta silently showed "1RM: 0 kg" (or hid the line entirely) for
// most of her actual dips/tractions sets.
function effectiveE1RM(set: Pick<SetLog, 'weight' | 'reps' | 'exerciseName' | 'timed'>, bodyWeightKg: number | undefined): number {
  return computeBodyweightAdjustedE1RM(set, bodyWeightKg); // 0 pour une série au temps
}

const SessionDetailView = ({ session, data, onClose, onUpdate, onDelete, onEditingChange, backLabel = 'Retour', onAddAnother, under = 'calendar:month', social }: SessionDetailViewProps) => {
  const simple = isSimpleMode(data);
  // Mode Simple : la note « Difficulté x/10 » d'avant le ressenti reste masquée aussi en relecture.
  const sessionFeeling = simple ? { ...session, difficulty: undefined } : session;
  const [showConfirm, setShowConfirm] = useState(false);
  useEffect(() => { trackUsage('screen_view', 'session_detail'); }, [session.id]); // journal d'usage
  const resolveMethod = useMemo(() => buildSetMethodResolver(data.workoutTypes), [data.workoutTypes]);
  const [editing, setEditing] = useState(false);
  useEffect(() => { onEditingChange?.(editing); }, [editing, onEditingChange]);
  // Le récap reste monté sous la modification : figé, sinon les deux pages défilent.
  useScrollLock(editing);
  const sharing = friendsEnabled();
  // La séance, puis sa modification, s'ouvrent chacune en haut.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [editing, session.id]);
  const recapRef = useRef<HTMLDivElement>(null);
  const [sharingImage, setSharingImage] = useState(false);
  useEffect(() => { void loadShareFonts(); }, []);

  // Edit state
  const [editSets, setEditSets] = useState<SetLog[]>([]);
  // Same fix as WorkoutTab's weightDraft: raw text of a weight field while she's actively
  // typing it (keyed by set index), decoupled from the committed editSets[i].weight — a
  // controlled <input value={s.weight}> would otherwise get reformatted back to a bare
  // number on every keystroke, silently deleting a decimal separator she just typed before
  // the digits after it land. Cleared on blur (finalizeEditWeightOnBlur).
  const [editWeightDraft, setEditWeightDraft] = useState<Record<number, string>>({});
  // Same pattern as editWeightDraft, for reps — a plain backspace-to-empty otherwise
  // gets reverted on the next re-render since updateEditSet's empty-value guard skips
  // committing it, forcing a full select-all to overwrite instead of just deleting.
  const [editRepsDraft, setEditRepsDraft] = useState<Record<number, string>>({});
  const [editDuration, setEditDuration] = useState(0);
  // Un seul exercice (ou superset) ouvert à la fois, comme pendant la séance.
  const [openExercise, setOpenExercise] = useState<string | null>(null);
  // La carte de recherche : 'new' pour un ajout, sinon l'exercice ajouté dont on change le nom.
  const [naming, setNaming] = useState<string | null>(null);
  const [editCardio, setEditCardio] = useState<SessionCardio[]>([]);
  const [cardioSheet, setCardioSheet] = useState<'new' | SessionCardio | null>(null);
  const [editMood, setEditMood] = useState<FeelingRecord>({});
  const [editDifficulty, setEditDifficulty] = useState<number | undefined>(undefined);
  const [editNotes, setEditNotes] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editDate, setEditDate] = useState('');
  const [leavingSets, setLeavingSets] = useState<SetLog[]>([]);
  const [editMethodSettings, setEditMethodSettings] = useState<Record<string, ExerciseMethod>>({});
  const [methodDlg, setMethodDlg] = useState<{ exerciseId: string; name: string; method: ExerciseMethod; filled: boolean; sets: number; reps: number } | null>(null);
  const [confirmLeaveEdit, setConfirmLeaveEdit] = useState(false);
  const editInitial = useRef('');
  // Méthode choisie à la main par exercice (clé = exerciseId). Absent = on ne touche à rien.
  const [editMethods, setEditMethods] = useState<Record<string, 'none' | '531' | 'cluster' | 'emom'>>({});
  const [editExerciseDifficulty, setEditExerciseDifficulty] = useState<Record<string, number>>({});

  const completedSets = useMemo(() => session.sets.filter(s => s.completed), [session.sets]);
  const sessionBodyWeight = useMemo(
    () => resolveBodyWeightAtDate(data.bodyWeightLogs, session.date),
    [data.bodyWeightLogs, session.date]
  );
  // Warm-up sets stay in completedSets (they're still shown, badged, in the card below)
  // but don't count toward tonnage — a warm-up ramp isn't real training volume.
  const totalVolume = computeSessionTonnage(session.sets, sessionBodyWeight);

  // Toutes les comparaisons de cette vue partent des séances antérieures à celle affichée.
  const earlierSessions = useMemo(() => sessionsBefore(data.sessions, session), [data.sessions, session]);

  const getLastPerformance = useCallback((exerciseName: string, key: string, set: SetLog) => {
    // Séance libre : la même dernière fois que la comparaison affichée dessous.
    const reference = isFreeSession(session) ? lastTimeFor(earlierSessions, set, data.workoutTypes) : undefined;
    for (const s of reference ? [reference] : earlierSessions) {
      const matchingSets = s.sets.filter(set => comparisonKey(set) === key && set.completed && !set.failed && !set.isWarmup && (set.weight > 0 || isBodyweightOptionalExercise(exerciseName)));
      if (matchingSets.length > 0) {
        const best = matchingSets.reduce((b, set) => set.weight > b.weight ? set : b, matchingSets[0]);
        return { weight: best.weight, reps: best.reps, date: s.date };
      }
    }
    return null;
  }, [earlierSessions, session, data.workoutTypes]);

  const groupSets = (sets: SetLog[]) => {
    const map: Record<string, SetLog[]> = {};
    sets.forEach(s => {
      if (!map[s.exerciseName]) map[s.exerciseName] = [];
      map[s.exerciseName].push(s);
    });
    return Object.entries(map);
  };

  // En modification, un exercice ajouté garde sa propre carte : taper « Curl marteau » ne le range pas dans « Curl » en route.
  const groupEditSets = (sets: SetLog[]): [string, SetLog[]][] => {
    const map = new Map<string, SetLog[]>();
    sets.forEach(s => {
      const key = s.exerciseId.startsWith('edit-') ? s.exerciseId : `nom:${s.exerciseName}`;
      map.set(key, [...(map.get(key) ?? []), s]);
    });
    return [...map.values()].map(group => [group[0].exerciseName, group]);
  };

  const groupedExercises = useMemo(() => groupSets(completedSets), [completedSets]);

  // Les deux exercices d'un superset forment un seul bloc, présenté comme un seul exercice.
  const renderBlocks = useMemo(() => pairSupersets(groupedExercises), [groupedExercises]);

  // Progression vs last session of same type
  const progressions = useMemo(() => {
    // Séance libre : chaque exercice se compare à sa dernière fois à lui, dans n'importe quelle séance.
    const free = isFreeSession(session);
    const sameType = free ? undefined : earlierSessions.find(s => s.workoutTypeId === session.workoutTypeId);
    if (!sameType && !free) return {};

    const result: Record<string, { weightDiff: number; repDiff: number; e1rmDiff: number; e1rmPct: number; ref?: string }> = {};
    groupedExercises.forEach(([name, sets]) => {
      const bestSet = bestSuccessfulSet(sets, s => effectiveE1RM(s, sessionBodyWeight));
      const lastSession = free ? bestSet && lastTimeFor(earlierSessions, bestSet, data.workoutTypes) : sameType;
      if (!lastSession || bestSet?.otherMachine) return;
      const lastSessionBodyWeight = resolveBodyWeightAtDate(data.bodyWeightLogs, lastSession.date);
      const lastSets = lastSession.sets.filter(s => !!bestSet && (free ? sameExercise(s, bestSet) : comparisonKey(s) === comparisonKey(bestSet)) && s.completed && (s.weight > 0 || isBodyweightOptionalExercise(name)));
      const lastBest = bestSuccessfulSet(lastSets, s => effectiveE1RM(s, lastSessionBodyWeight));
      if (!bestSet || !lastBest) return;
      const current1RM = effectiveE1RM(bestSet, sessionBodyWeight);
      const last1RM = effectiveE1RM(lastBest, lastSessionBodyWeight);
      result[name] = {
        weightDiff: Math.round((bestSet.weight - lastBest.weight) * 10) / 10,
        repDiff: bestSet.reps - lastBest.reps,
        e1rmDiff: Math.round((current1RM - last1RM) * 10) / 10,
        e1rmPct: last1RM > 0 ? Math.round(((current1RM - last1RM) / last1RM) * 1000) / 10 : 0,
        ...(free ? { ref: sessionRef(lastSession) } : {}),
      };
    });
    return result;
  }, [earlierSessions, data.bodyWeightLogs, session, groupedExercises, sessionBodyWeight]);

  // Baisse voulue par le deload : en jaune, jamais en rouge.
  const down = session.isDeload ? 'text-warning' : 'text-destructive';

  // Overall session comparison
  const overallComparison = useMemo(() => {
    // Allégée exprès : la dire « en dessous » serait trompeur (même règle que le récap).
    if (isFreeSession(session) || session.isDeload) return null;
    const lastSession = earlierSessions.find(s => s.workoutTypeId === session.workoutTypeId);
    if (!lastSession) return null;

    const lastSessionBodyWeight = resolveBodyWeightAtDate(data.bodyWeightLogs, lastSession.date);
    const [now, then] = fairPair(session.sets, lastSession.sets);
    const lastVolume = computeSessionTonnage(then, lastSessionBodyWeight);
    const volDiff = lastVolume > 0 ? ((computeSessionTonnage(now, sessionBodyWeight) - lastVolume) / lastVolume) * 100 : 0;

    const progValues = Object.values(progressions);
    // Tout a été fait sur une autre machine : rien à comparer.
    if (!then.length && lastSession.sets.length && !progValues.length) return null;
    const avg1RMDiff = progValues.length > 0
      ? progValues.reduce((sum, p) => sum + p.e1rmPct, 0) / progValues.length
      : 0;

    // Règle de Lisa : le 1RM estimé pèse plus que le tonnage (+3 % de 1RM compense −10 % de
    // tonnage). Score ≥ 1 : progression ; ≤ −1 : retrait ; entre les deux : stable.
    const score = avg1RMDiff / 3 + volDiff / 10;
    let verdict: 'better' | 'similar' | 'below' = 'similar';
    if (score >= 1) verdict = 'better';
    else if (score <= -1) verdict = 'below';

    return { volDiff: Math.round(volDiff * 10) / 10, avg1RMDiff: Math.round(avg1RMDiff * 10) / 10, verdict };
  }, [earlierSessions, data.bodyWeightLogs, session, sessionBodyWeight, progressions]);

  const sessionDate = new Date(session.date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });

  // --- Edit mode helpers ---
  const enterEditMode = () => {
    // Per-object clone, not just a new array — updateEditSet/etc. below mutate a SetLog
    // in place (`updated[index][field] = value`); without this, that mutation would land
    // directly on the same objects referenced by session.sets/AppData, so typing a value
    // and then hitting "Annuler" would leave the change applied anyway.
    setEditSets(completedSets.map(s => ({ ...s })));
    setEditDuration(session.duration || 0);
    setOpenExercise(completedSets[0]?.exerciseId ?? null);
    setNaming(null);
    setEditCardio(session.cardio ?? []);
    setCardioSheet(null);
    setEditMood({ feeling: session.feeling, feelingReasons: session.feelingReasons });
    setEditDifficulty(session.difficulty);
    setEditNotes(session.notes || '');
    setEditCaption(session.friendCaption || '');
    setEditDate(session.date);
    setEditExerciseDifficulty(session.exerciseDifficulty || {});
    setEditMethods({});
    setEditMethodSettings({});
    setMethodDlg(null);
    setLeavingSets([]);
    setConfirmLeaveEdit(false);
    editInitial.current = JSON.stringify({
      editSets: completedSets.map(s => ({ ...s })), editDuration: session.duration || 0, editCardio: session.cardio ?? [],
      editMood: { feeling: session.feeling, feelingReasons: session.feelingReasons },
      editDifficulty: session.difficulty, editNotes: session.notes || '', editCaption: session.friendCaption || '', editDate: session.date,
      editExerciseDifficulty: session.exerciseDifficulty || {}, editMethods: {}, editMethodSettings: {},
    });
    setEditing(true);
  };

  const cancelEdit = () => setEditing(false);

  const saveEdit = () => {
    // Same rule as WorkoutTab: a Force exercise's RPE is the average of its own sets'
    // per-set rating, not a separately-entered manual value — recomputed here in case a
    // per-set slider changed since editExerciseDifficulty was last set.
    const mergedExerciseDifficulty = { ...editExerciseDifficulty };
    new Set(editSets.map(s => s.exerciseId)).forEach(exerciseId => {
      const exerciseSets = editSets.filter(s => s.exerciseId === exerciseId);
      const exName = exerciseSets[0]?.exerciseName;
      if (!exName || !ratesEachSet(exName, data.forceExercises)) return;
      const rated = exerciseSets.filter(s => !s.isWarmup && s.rpe !== undefined).map(s => s.rpe!);
      if (rated.length === 0) return;
      mergedExerciseDifficulty[exerciseId] = Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10;
    });
    onUpdate({
      ...session,
      date: editDate,
      sets: editSets.map(st => editMethods[st.exerciseId] !== undefined ? { ...st, methodUsed: editMethods[st.exerciseId] } : st),
      duration: editDuration || 60,
      cardio: editCardio.length ? editCardio : undefined,
      ...editMood,
      difficulty: editDifficulty,
      exerciseDifficulty: mergedExerciseDifficulty,
      notes: editNotes,
      ...(sharing && { friendCaption: editCaption.trim() || undefined }),
      methodSettings: (() => {
        const merged: Record<string, ExerciseMethod> = { ...(session.methodSettings || {}), ...editMethodSettings };
        Object.entries(editMethods).forEach(([id, m]) => { if (m === 'none') delete merged[id]; });
        return Object.keys(merged).length ? merged : undefined;
      })(),
    });
    setEditing(false);
  };

  const updateEditSet = (index: number, field: 'reps' | 'weight', value: string) => {
    // Same fix as WorkoutTab's updateSet: don't commit an empty field to 0 immediately while
    // she's clearing it to type a new number — finalized on blur instead
    // (finalizeEditWeightOnBlur/finalizeEditRepsOnBlur). 0kg is a legitimate value on any
    // exercise.
    // Même règle qu'en séance : une série échouée reste sous le nombre de reps prévu.
    if (field === 'reps' && value !== '' && !isAllowedReps(editSets[index], parseInt(value.replace(',', '.'), 10) || 0)) {
      setEditRepsDraft(prev => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
      return;
    }
    if (field === 'weight') {
      // Track exactly what she's typing, independent of the committed number below — a
      // controlled <input value={s.weight}> would otherwise get reformatted back to a bare
      // number on every keystroke: "90," parses fine to 90 and immediately re-renders as
      // "90", deleting the decimal separator before she can type the digits after it.
      setEditWeightDraft(prev => ({ ...prev, [index]: value }));
    } else {
      setEditRepsDraft(prev => ({ ...prev, [index]: value }));
    }
    if (value === '') return;
    const updated = [...editSets];
    updated[index][field] = field === 'weight'
      ? parseFloat(value.replace(',', '.')) || 0
      : parseInt(value.replace(',', '.'), 10) || 0;
    setEditSets(updated);
  };

  const finalizeEditWeightOnBlur = (index: number, rawValue: string) => {
    setEditWeightDraft(prev => {
      if (!(index in prev)) return prev;
      const next = { ...prev };
      delete next[index];
      return next;
    });
    if (rawValue.trim() !== '') return;
    const updated = [...editSets];
    updated[index] = { ...updated[index], weight: 0 };
    setEditSets(updated);
  };

  const finalizeEditRepsOnBlur = (index: number, rawValue: string) => {
    setEditRepsDraft(prev => {
      if (!(index in prev)) return prev;
      const next = { ...prev };
      delete next[index];
      return next;
    });
    if (rawValue.trim() !== '') return;
    const updated = [...editSets];
    updated[index] = { ...updated[index], reps: 0 };
    setEditSets(updated);
  };

  // Retroactive équipement/unilatéral/échauffement/drop-set correction — everything except
  // reps/weight (above) and method, which stays out of scope for a past session (531/
  // Cluster/EMOM's week/cycle bookkeeping isn't something this screen re-derives).
  const updateEditSetTags = (index: number, patch: Partial<Pick<SetLog, 'equipment' | 'unilateral' | 'isWarmup' | 'dropSetStage' | 'rpe'>>) => {
    const updated = [...editSets];
    updated[index] = { ...updated[index], ...patch };
    setEditSets(updated);
  };

  const withAddedSet = (list: SetLog[], exerciseId: string, exerciseName: string): SetLog[] => {
    const existing = list.filter(s => s.exerciseId === exerciseId);
    const lastSet = existing[existing.length - 1];
    let insertIndex = list.length;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].exerciseId === exerciseId) { insertIndex = i + 1; break; }
    }
    const newSet: SetLog = {
      exerciseId, exerciseName, setNumber: existing.length + 1,
      reps: lastSet?.reps || 10, weight: lastSet?.weight || 0, completed: true,
      // Même matériel, même comptage et même superset que les séries voisines, sinon elle compterait à part.
      ...(lastSet && {
        equipment: lastSet.equipment, unilateral: lastSet.unilateral, timed: lastSet.timed, methodUsed: lastSet.methodUsed,
        supersetGroupId: lastSet.supersetGroupId, supersetRole: lastSet.supersetRole,
      }),
      ...(lastSet?.otherMachine !== undefined ? { otherMachine: lastSet.otherMachine, otherMachineGroup: lastSet.otherMachineGroup } : {}),
    };
    const updated = [...list];
    updated.splice(insertIndex, 0, newSet);
    return updated;
  };
  const addEditSet = (exerciseId: string, exerciseName: string) => setEditSets(prev => withAddedSet(prev, exerciseId, exerciseName));
  // Un tour de plus : une série pour chacun des deux exercices.
  const addSupersetRound = (...sides: [string, SetLog[]][]) =>
    setEditSets(prev => sides.reduce((list, [name, sets]) => withAddedSet(list, sets[0].exerciseId, name), prev));

  // Même échauffement qu'en séance : la montée complète la première fois, puis un palier de plus.
  const addWarmup = (exerciseId: string) => setEditSets(prev => {
    const own = prev.filter(s => s.exerciseId === exerciseId);
    const warmups = own.filter(s => s.isWarmup);
    const work = own.find(s => !s.isWarmup);
    const base = warmups[warmups.length - 1] ?? work;
    if (!base) return prev;
    const stage = (weight: number, i: number): SetLog => ({
      exerciseId, exerciseName: base.exerciseName, setNumber: i + 1, reps: base.reps || 5, weight, completed: true, isWarmup: true,
      equipment: base.equipment, unilateral: base.unilateral, methodUsed: base.methodUsed,
      supersetGroupId: base.supersetGroupId, supersetRole: base.supersetRole,
      ...(base.otherMachine !== undefined ? { otherMachine: base.otherMachine, otherMachineGroup: base.otherMachineGroup } : {}),
    });
    if (warmups.length) {
      const at = prev.lastIndexOf(base) + 1;
      return [...prev.slice(0, at), stage(base.weight, warmups.length), ...prev.slice(at)];
    }
    const rounded = getWarmupPercentages(getRecommendedWarmupCount(base.weight)).map(p => roundWeightSmart(base.weight * p));
    const barbell = base.equipment === 'barre' || /barre/i.test(base.exerciseName);
    const at = prev.indexOf(own[0]);
    return [...prev.slice(0, at), ...(barbell ? applyBarbellFirstStage(rounded) : rounded).map(stage), ...prev.slice(at)];
  });

  const removeExercise = (exerciseId: string) => {
    setEditSets(prev => {
      // Le partenaire d'un superset redevient un exercice seul.
      const group = prev.find(s => s.exerciseId === exerciseId)?.supersetGroupId;
      return prev.filter(s => s.exerciseId !== exerciseId)
        .map(s => (group && s.supersetGroupId === group ? { ...s, supersetGroupId: undefined, supersetRole: undefined } : s));
    });
  };

  // Choisi par la recherche, comme en séance : un ajout reprend les séries de la dernière fois.
  const pickExercise = ({ exerciseName, equipment, unilateral }: ExerciseTags) => {
    if (naming && naming !== 'new') {
      setEditSets(prev => prev.map(s => s.exerciseId === naming ? { ...s, exerciseName, equipment, unilateral, otherMachine: undefined, equipmentUnknown: undefined } : s));
    } else {
      const exerciseId = `edit-${Date.now()}`;
      const last = freeHistory(earlierSessions, data.workoutTypes, { exerciseName, equipment, unilateral });
      setEditSets(prev => [...prev, ...(last?.weights ?? [0]).map((weight, i): SetLog => ({
        exerciseId, exerciseName, setNumber: i + 1, reps: last?.reps[i] || (last?.timed ? 30 : 10), weight, completed: true,
        timed: last?.timed || undefined, equipment, unilateral,
      }))]);
      setOpenExercise(exerciseId);
      // L'exercice ajouté est en bas : on l'amène à l'écran une fois l'autre carte repliée.
      setTimeout(() => document.querySelector(`[data-exercise="${exerciseId}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 320);
    }
    setNaming(null);
  };

  // =========== EDIT LAYER (page qui arrive par-dessus le récap) ===========
  const editLayer = editing ? (() => {
    const editGrouped = groupEditSets(editSets);
    const currentSnapshot = JSON.stringify({ editSets, editDuration, editCardio, editMood, editDifficulty, editNotes, editCaption, editDate, editExerciseDifficulty, editMethods, editMethodSettings });
    const dirty = currentSnapshot !== editInitial.current;
    const requestCancel = () => { if (dirty) setConfirmLeaveEdit(true); else cancelEdit(); };
    const patchExercise = (exerciseId: string, patch: Partial<SetLog>, onlyWorking = false) =>
      setEditSets(prev => prev.map(st => st.exerciseId === exerciseId && !(onlyWorking && st.isWarmup) ? { ...st, ...patch } : st));
    const pairExercises = (a: string, b: string) => {
      const gid = makeSupersetId();
      // Les deux exercices deviennent voisins : c'est ainsi que le récap reconnaît un superset.
      setEditSets(prev => {
        const second = prev.filter(st => st.exerciseId === b).map(st => ({ ...st, supersetGroupId: gid, supersetRole: 'B' as const }));
        const rest = prev.filter(st => st.exerciseId !== b).map(st => st.exerciseId === a ? { ...st, supersetGroupId: gid, supersetRole: 'A' as const } : st);
        const at = rest.reduce((last, st, k) => (st.exerciseId === a ? k : last), -1) + 1;
        return [...rest.slice(0, at), ...second, ...rest.slice(at)];
      });
      setOpenExercise(a);
    };
    const unpairGroup = (gid: string) =>
      setEditSets(prev => prev.map(st => st.supersetGroupId === gid ? { ...st, supersetGroupId: undefined, supersetRole: undefined } : st));
    const leaveSet = (target: SetLog) => {
      setLeavingSets(prev => [...prev, target]);
      setTimeout(() => {
        setEditSets(prev => prev.filter(x => x !== target));
        setLeavingSets(prev => prev.filter(x => x !== target));
      }, 280);
    };
    const openMethodDialog = (exerciseId: string, name: string, kind: ExerciseMethod['type'], sets: SetLog[]) => {
      const template = data.workoutTypes.flatMap(t => t.exercises).find(e => e.id === exerciseId)?.method;
      const known = editMethodSettings[exerciseId] ?? session.methodSettings?.[exerciseId] ?? (template?.type === kind ? template : undefined);
      const trainingMax = known?.trainingMax ?? template?.trainingMax ?? 0;
      const method: ExerciseMethod = known?.type === kind ? known
        : kind === '531' ? { type: '531', trainingMax, currentCycle: 1, currentWeek: 1, increment: 2.5 }
        : kind === 'emom' ? { type: 'emom', trainingMax, durationMinutes: 10, repsPerMinute: 3 }
        : { type: kind, trainingMax };
      const working = sets.filter(x => !x.isWarmup);
      setMethodDlg({ exerciseId, name, method, filled: known?.type === kind, sets: working.length, reps: working[0]?.reps ?? 0 });
    };
    const addButton = 'flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium leading-tight transition-transform active:scale-95';
    // Une carte s'ouvre pendant que l'autre se replie : la ligne touchée reste à la même hauteur de l'écran.
    const toggleCard = (id: string, open: boolean, target: HTMLElement) => {
      const card = target.closest<HTMLElement>('.pj-exo'), page = target.closest<HTMLElement>('.overflow-y-auto');
      setOpenExercise(open ? id : null);
      if (!card || !page) return;
      const top = card.getBoundingClientRect().top, end = performance.now() + 380;
      let free = false;
      const release = () => { free = true; };
      page.addEventListener('touchstart', release, { once: true, passive: true });
      page.addEventListener('wheel', release, { once: true, passive: true });
      const hold = () => {
        if (free || !card.isConnected || performance.now() > end) {
          page.removeEventListener('touchstart', release);
          page.removeEventListener('wheel', release);
          return;
        }
        const drift = card.getBoundingClientRect().top - top;
        if (Math.abs(drift) >= 0.5) page.scrollTop += drift;
        requestAnimationFrame(hold);
      };
      requestAnimationFrame(hold);
    };
    const seriesText = (sets: SetLog[]) => {
      const work = sets.filter(x => !x.isWarmup && !x.dropSetStage);
      const same = work.every(x => x.reps === work[0].reps);
      return work.length && same && !work[0].timed ? `${work.length} × ${work[0].reps}` : `${work.length} série${work.length > 1 ? 's' : ''}`;
    };
    const nameCard = (initial: string) => (
      <FreeExerciseName
        title={initial ? 'Changer d’exercice' : 'Exercice'}
        initial={initial}
        sessions={earlierSessions}
        workoutTypes={data.workoutTypes}
        autoFocus
        onPick={pickExercise}
        onCancel={initial ? () => setNaming(null) : undefined}
        onRemove={initial ? undefined : () => setNaming(null)}
      />
    );
    const methodNowOf = (sets: SetLog[]) => editMethods[sets[0].exerciseId] ?? (resolveMethod(sets[0])?.type ?? 'none');

    // Le nom : un exercice ajouté ici peut encore en changer, les autres gardent le leur.
    const renderName = (name: string, sets: SetLog[], className: string) => sets[0].exerciseId.startsWith('edit-') ? (
      <button type="button" onClick={() => setNaming(sets[0].exerciseId)} aria-label={`Changer le nom de ${name}`} className={`flex min-h-11 min-w-0 items-center gap-1.5 font-bold text-foreground ${className}`}>
        <span className="line-clamp-2">{name}</span><Pencil size={12} className="shrink-0 text-muted-foreground" />
      </button>
    ) : <h4 className={`min-w-0 ${className}`}>{name}</h4>;

    const renderMenu = (name: string, sets: SetLog[]) => {
      const exerciseId = sets[0].exerciseId;
      const working = sets.filter(s => !s.isWarmup);
      const methodNow = methodNowOf(sets);
      const hasMethod = methodNow !== 'none';
      const groupId = sets[0].supersetGroupId;
      const partners = editGrouped
        .filter(([, ss]) => ss[0].exerciseId !== exerciseId && !ss[0].supersetGroupId && methodNowOf(ss) === 'none')
        .map(([n, ss]) => ({ id: ss[0].exerciseId, name: n }));
      return (
        <EditExerciseMenu
          name={name}
          equipment={sets[0].equipment}
          unilateral={working.length > 0 && working.every(s => s.unilateral)}
          dropset={working.some(s => s.dropSetStage)}
          timed={working.some(s => s.timed)}
          maxReps={working.length > 0 && working.every(s => s.amrap)}
          method={hasMethod ? methodNow as MethodKind : undefined}
          inSuperset={!!groupId}
          partners={partners}
          showMethods={!simple && !exerciseId.startsWith('edit-')}
          onEquipment={v => patchExercise(exerciseId, { equipment: v, otherMachine: undefined })}
          onFlag={(flag, on) => {
            if (flag === 'unilateral') patchExercise(exerciseId, { unilateral: on || undefined }, true);
            else if (flag === 'dropset') patchExercise(exerciseId, { dropSetStage: on ? 1 : undefined }, true);
            else patchExercise(exerciseId, { timed: on || undefined, amrap: undefined }, true);
          }}
          onMaxReps={on => patchExercise(exerciseId, { amrap: on || undefined }, true)}
          onMethod={m => {
            if (!m) {
              setEditMethods(prev => ({ ...prev, [exerciseId]: 'none' }));
              setEditMethodSettings(prev => { const next = { ...prev }; delete next[exerciseId]; return next; });
            } else openMethodDialog(exerciseId, name, m, sets);
          }}
          onPair={partnerId => pairExercises(exerciseId, partnerId)}
          onUnpair={() => groupId && unpairGroup(groupId)}
          onRemove={() => removeExercise(exerciseId)}
        />
      );
    };

    const renderEquipment = (name: string, sets: SetLog[]) => {
      const { exerciseId, equipment, otherMachine } = sets[0];
      const text = otherMachine ? otherMachineLabel(sets[0]) : equipment ? EQUIPMENT_LABELS[equipment] : 'Matériel';
      return (
        <Popover>
          <PopoverTrigger asChild>
            <CardChip aria-label={equipment || otherMachine ? `Matériel de ${name} : ${text}, modifier` : `Matériel de ${name}, choisir`}>
              <span className="truncate">{text}</span><ChevronDown size={12} aria-hidden="true" />
            </CardChip>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-56 p-1" onOpenAutoFocus={ev => ev.preventDefault()}>
            <EquipmentChoices value={equipment} onChange={v => patchExercise(exerciseId, { equipment: v, otherMachine: undefined })} />
          </PopoverContent>
        </Popover>
      );
    };

    const renderEffort = (name: string, sets: SetLog[], className: string, named = false) => simple || ratesEachSet(name, data.forceExercises) ? null : (
      <div key={sets[0].exerciseId} className={className}>
        {named && <p className="truncate text-xs text-muted-foreground">{name}</p>}
        <RpeSlider
          value={editExerciseDifficulty[sets[0].exerciseId]}
          onChange={rpe => setEditExerciseDifficulty(prev => ({ ...prev, [sets[0].exerciseId]: rpe }))}
          label={`RPE, ${name}`}
          className="py-1"
        />
      </div>
    );

    // Les morceaux d'une série : les mêmes dans une carte simple et dans une colonne de superset.
    const setParts = (s: SetLog, name: string, n: number) => {
      const gi = editSets.indexOf(s);
      const tone = s.rpe !== undefined ? RPE_TONE_COLOR[rpeTone(s.rpe)] : undefined;
      return {
        weight: (
          <input
            type="text"
            inputMode="decimal"
            value={editWeightDraft[gi] ?? s.weight}
            aria-label={`Poids série ${n}, ${name}`}
            onChange={e => updateEditSet(gi, 'weight', e.target.value)}
            onFocus={e => e.target.select()}
            onBlur={e => finalizeEditWeightOnBlur(gi, e.target.value)}
            placeholder="kg"
          />
        ),
        reps: (
          <input
            type="number"
            style={{ width: 46 }}
            value={editRepsDraft[gi] ?? (s.failed ? s.reps : (s.reps || ''))}
            aria-label={`${s.timed ? 'Secondes' : 'Répétitions'} série ${n}, ${name}`}
            onChange={e => updateEditSet(gi, 'reps', e.target.value)}
            onFocus={e => e.target.select()}
            onBlur={e => finalizeEditRepsOnBlur(gi, e.target.value)}
            placeholder={s.timed ? 'sec' : 'reps'}
          />
        ),
        rpe: !simple && ratesEachSet(name, data.forceExercises) && !s.isWarmup && (
          <Popover>
            <PopoverTrigger
              className="min-h-11 min-w-11 whitespace-nowrap rounded-lg text-xs font-semibold active:scale-95"
              style={{ color: tone ?? 'hsl(var(--muted-foreground))' }}
              aria-label={`RPE série ${n}, ${name}`}
            >
              RPE {s.rpe !== undefined ? formatRpe(s.rpe) : '–'}
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-3" onOpenAutoFocus={ev => ev.preventDefault()}>
              <RpeSlider value={s.rpe} onChange={rpe => updateEditSetTags(gi, { rpe })} label={`Curseur RPE série ${n}, ${name}`} />
            </PopoverContent>
          </Popover>
        ),
        trash: (
          <button onClick={() => leaveSet(s)} className="x active:text-destructive" aria-label={`Supprimer la série ${n}, ${name}`}>
            <Trash2 size={18} />
          </button>
        ),
        failed: s.failed && (
          <p className="mt-1 text-[11px] text-destructive">
            Échec{getPlannedReps(s) !== undefined ? ` · moins de ${getPlannedReps(s)} rep${getPlannedReps(s)! > 1 ? 's' : ''}` : ''}
          </p>
        ),
      };
    };

    const renderSingleCard = ([name, sets]: [string, SetLog[]]) => {
      const exerciseId = sets[0].exerciseId;
      return (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <CardChip onClick={() => addWarmup(exerciseId)}><Plus size={12} className="text-accent-blue" aria-hidden /> Échauffement</CardChip>
            {renderEquipment(name, sets)}
          </div>
          {renderEffort(name, sets, 'mt-1')}
          {sets.map((s, i) => {
            const part = setParts(s, name, i + 1);
            return (
              // L'échauffement se détache des séries de travail par un filet et un peu d'air.
              <div key={editSets.indexOf(s)} data-after-warmup={(!s.isWarmup && !!sets[i - 1]?.isWarmup) || undefined}
                className={`${leavingSets.includes(s) ? 'row-leaving' : ''} ${!s.isWarmup && sets[i - 1]?.isWarmup ? 'mt-3 border-t border-border pt-1.5' : ''}`}>
                <div className="pj-eset">
                  <span className="s">{s.isWarmup ? 'É' : `S${sets.slice(0, i + 1).filter(x => !x.isWarmup).length}`}</span>
                  {part.weight}<small>kg ×</small>{part.reps}<small>{repsUnit(s)}</small>
                  <span className="ml-auto" />
                  {part.rpe}{part.trash}
                </div>
                {part.failed && <div className="pl-10">{part.failed}</div>}
              </div>
            );
          })}
          <button onClick={() => addEditSet(exerciseId, name)} className="pj-more"><Plus size={14} /> Ajouter une série</button>
        </>
      );
    };

    // Superset : une seule carte, les deux exercices côte à côte, une ligne par tour.
    const renderSupersetCard = (a: [string, SetLog[]], b: [string, SetLog[]]) => {
      const sides = [a, b];
      const rows = supersetRows(a[1], b[1]);
      return (
        <>
          <div className="grid grid-cols-2">
            {sides.map(([name, sets], column) => (
              <div key={sets[0].exerciseId} role="group" aria-label={name} className={`flex min-w-0 flex-col items-center px-1 text-center ${column ? 'border-l border-border' : ''}`}>
                {renderName(name, sets, 'flex min-h-11 items-center justify-center !text-sm leading-tight')}
                <div className="flex max-w-full items-center">{renderEquipment(name, sets)}{renderMenu(name, sets)}</div>
              </div>
            ))}
          </div>
          {rows.map((row, r) => (
            <Fragment key={r}>
            {r > 0 && !(row.a ?? row.b)!.isWarmup && (rows[r - 1].a ?? rows[r - 1].b)!.isWarmup && <div data-after-warmup className="mt-3 border-t border-border pt-1.5" />}
            <div className="mt-1.5 rounded-xl bg-white/[0.04] pt-1.5">
              <p className="px-3 text-[11px] font-semibold text-muted-foreground">{row.label}</p>
              <div className="grid grid-cols-2">
                {[row.a, row.b].map((s, column) => {
                  const [name, sets] = sides[column];
                  const part = s && setParts(s, name, sets.indexOf(s) + 1);
                  return (
                    <div key={column} className={`min-w-0 px-1 ${column ? 'border-l border-border' : ''}`}>
                      {part ? (
                        <div className={leavingSets.includes(s!) ? 'row-leaving' : ''}>
                          <div className="pj-eset !mt-0 justify-center !gap-1 !bg-transparent !p-0">{part.weight}<small>×</small>{part.reps}<small className="text-[10px]">{repsUnit(s!)}</small></div>
                          <div className="pj-eset !mt-0 justify-center !bg-transparent !p-0">{part.rpe}{part.trash}</div>
                          {part.failed && <div className="pb-1.5 text-center">{part.failed}</div>}
                        </div>
                      ) : (
                        <button type="button" onClick={() => addEditSet(sets[0].exerciseId, name)} aria-label={`Ajouter une série à ${name}`} className="grid min-h-11 w-full place-items-center text-accent-blue"><Plus size={16} /></button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            </Fragment>
          ))}
          {sides.map(([name, sets]) => renderEffort(name, sets, 'mt-2', true))}
          <button onClick={() => addSupersetRound(a, b)} className="pj-more"><Plus size={14} /> Ajouter une série</button>
        </>
      );
    };

    return (
      <>
      <SwipeBackScreen
        fixed
        className="fixed inset-0 z-40 bg-background overflow-y-auto overscroll-contain [overflow-anchor:none] px-4 pt-screen pb-0 animate-page-in motion-reduce:animate-none"
        onClose={cancelEdit}
        canClose={() => !dirty}
        onBlocked={() => setConfirmLeaveEdit(true)}
      >
        <div className="pj-nav">
          <button onClick={requestCancel} className="pj-back" aria-label="Annuler">
            <ChevronLeft size={22} strokeWidth={2.6} />Annuler
          </button>
        </div>
        <p className="pj-sub" style={{ marginTop: 0 }}>Modifier la séance</p>
        <h1 className="pj-big truncate">{session.workoutTypeName}</h1>

        <div className="pj-sec" style={{ marginTop: 18 }}>Quand</div>
        <label className="pj-field">
          <span>Date</span>
          <input
            type="date"
            aria-label="Date"
            value={editDate}
            max={localToday()}
            onChange={e => e.target.value && setEditDate(e.target.value)}
            className="pj-datein"
          />
        </label>
        <div className="pj-field">
          <span>Durée</span>
          <div className="pj-stepper">
            <button onClick={() => setEditDuration(Math.max(5, (editDuration || 60) - 5))} aria-label="Moins 5 minutes">−</button>
            {/* Largeur fixe : − et + ne bougent pas sous le doigt quand le texte s'allonge. */}
            <b aria-live="polite" className="whitespace-nowrap" style={{ minWidth: 112 }}>{formatSessionDuration(editDuration || 60)}</b>
            <button onClick={() => setEditDuration((editDuration || 60) + 5)} aria-label="Plus 5 minutes">+</button>
          </div>
        </div>

        <div className="pj-sec">Exercices</div>
        {pairSupersets(editGrouped).map(pair => {
          const ids = pair.map(([, sets]) => sets[0].exerciseId);
          const label = pair.map(([name]) => name).join(' + ');
          const isOpen = ids.includes(openExercise ?? '');
          if (naming && ids.includes(naming)) return <div key={ids[0]} className="mb-2.5">{nameCard(pair.find(([, sets]) => sets[0].exerciseId === naming)![0])}</div>;
          const [name, sets] = pair[0];
          const paired = pair.length > 1;
          const method = paired ? 'none' : methodNowOf(sets);
          const toggle = (e: React.MouseEvent<HTMLElement>) => toggleCard(ids[0], !isOpen, e.currentTarget);
          return (
            <div key={ids[0]} data-exercise={ids[0]} className="pj-exo scroll-mt-14 !py-2" {...(isOpen && { role: 'group', 'aria-label': label })}>
              <div className="flex min-h-11 items-center gap-1">
                <h4 className="min-w-0 flex-1">
                  <button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? 'Refermer' : 'Ouvrir'} ${label}`} onClick={toggle} className="flex min-h-11 w-full items-center gap-3 text-left">
                    <span className={`line-clamp-2 min-w-0 flex-1 ${isOpen && paired ? 'text-xs font-medium text-muted-foreground' : ''}`}>{isOpen && paired ? 'Superset' : label}</span>
                    {!isOpen && <span className="shrink-0 text-xs font-normal text-muted-foreground">{paired ? 'superset · ' : ''}{seriesText(sets)}</span>}
                  </button>
                </h4>
                {isOpen && !paired && (
                  <>
                    {method !== 'none' && <span className="text-sm font-semibold text-[#ff1fa9]">{method === '531' ? '5/3/1' : method === 'cluster' ? 'Cluster' : 'EMOM'}</span>}
                    {ids[0].startsWith('edit-') && (
                      <button type="button" onClick={() => setNaming(ids[0])} aria-label={`Changer le nom de ${name}`} className="touch-target grid shrink-0 place-items-center text-muted-foreground"><Pencil size={14} /></button>
                    )}
                    {renderMenu(name, sets)}
                  </>
                )}
                {isOpen && paired && (
                  <CardChip onClick={() => unpairGroup(sets[0].supersetGroupId!)} aria-label={`Délier le superset ${label}`}>
                    <Unlink2 size={14} className="text-accent-blue" aria-hidden /> Délier
                  </CardChip>
                )}
                <button type="button" tabIndex={-1} aria-hidden="true" onClick={toggle} className="grid h-11 w-7 shrink-0 place-items-center text-muted-foreground">
                  <ChevronDown size={16} className={`transition-transform duration-300 motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>
              <Collapse open={isOpen}>{paired ? renderSupersetCard(pair[0], pair[1]) : renderSingleCard(pair[0])}</Collapse>
            </div>
          );
        })}
        {naming === 'new' && <div className="mb-2.5">{nameCard('')}</div>}
        {editCardio.length > 0 && <div className="pj-sec">Cardio en fin de séance</div>}
        {editCardio.map(c => {
          const Icon = MACHINE_ICONS[c.machine] ?? MACHINE_ICONS.Autre;
          return (
            <div key={c.id} className="pj-exo flex items-center gap-3 !py-2">
              <Icon size={18} className="shrink-0 text-accent-blue" aria-hidden="true" />
              <button type="button" onClick={() => setCardioSheet(c)} aria-label={`Modifier ${machineLabel(c)}`} className="min-h-11 min-w-0 flex-1 text-left">
                <span className="block truncate font-bold text-foreground">{machineLabel(c)}</span>
                <span className="block text-xs text-muted-foreground">{[formatCardioDuration(c.durationMinutes), cardioDetail(c)].filter(Boolean).join(' · ')}</span>
              </button>
              <button type="button" onClick={() => setEditCardio(prev => prev.filter(x => x.id !== c.id))} aria-label={`Retirer ${machineLabel(c)}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground active:text-destructive"><Trash2 size={18} /></button>
            </div>
          );
        })}
        <div className="mt-1 grid grid-cols-2 gap-2">
          <button onClick={() => setNaming('new')} className={`btn-secondary-outline ${addButton}`}>
            <Plus size={16} className="shrink-0" aria-hidden /> Ajouter un exercice
          </button>
          <button onClick={() => setCardioSheet('new')} className={`btn-secondary-outline ${addButton}`} aria-label={editCardio.length ? 'Ajouter un autre cardio' : undefined}>
            <Activity size={16} className="shrink-0" aria-hidden /> {editCardio.length ? 'Autre cardio' : 'Finir par du cardio'}
          </button>
        </div>

        <div className="pj-sec">Pour finir</div>
        <div className="pj-info" style={{ display: 'block' }}>
          <FeelingPicker value={editMood} onChange={setEditMood} />
          {!simple && <LegacyDifficulty value={editDifficulty} onChange={setEditDifficulty} />}
        </div>
        {sharing ? (
          <div className="mt-3">
            <SessionNotes idPrefix="edit" caption={editCaption} onCaptionChange={setEditCaption} notes={editNotes} onNotesChange={setEditNotes} />
          </div>
        ) : (
          <textarea
            aria-label="Notes"
            value={editNotes}
            onChange={e => setEditNotes(e.target.value)}
            placeholder="Comment s'est passée la séance ?"
            className="pj-ta"
          />
        )}
        <div className="pj-dock-in">
          <button onClick={saveEdit} className="btn-neon">Enregistrer</button>
        </div>
        {/* La place de la barre d'onglets : sans elle, « Enregistrer » reste posé sur la note. */}
        <div aria-hidden="true" data-testid="edit-bottom-space" className="h-[calc(4rem+env(safe-area-inset-bottom,0px))]" />
      </SwipeBackScreen>
      {cardioSheet && (
        <SessionCardioSheet
          initial={cardioSheet === 'new' ? undefined : cardioSheet}
          earlier={earlierSessions}
          submitLabel={cardioSheet === 'new' ? 'Ajouter à la séance' : 'Valider'}
          onSubmit={c => {
            setEditCardio(prev => (prev.some(x => x.id === c.id) ? prev.map(x => (x.id === c.id ? c : x)) : [...prev, c]));
            setCardioSheet(null);
          }}
          onClose={() => setCardioSheet(null)}
        />
      )}
      {methodDlg && (
        <MethodDialog
          open
          exercise={{ id: methodDlg.exerciseId, name: methodDlg.name, sets: methodDlg.sets, reps: methodDlg.reps, method: methodDlg.method }}
          filledInitially={methodDlg.filled}
          onChange={next => setMethodDlg(d => d && { ...d, method: next })}
          onWeekCycle={(week, cycle) => setMethodDlg(d => d && d.method.type === '531' ? { ...d, method: { ...d.method, currentWeek: week, currentCycle: cycle } } : d)}
          onValidate={() => {
            setEditMethods(prev => ({ ...prev, [methodDlg.exerciseId]: methodDlg.method.type }));
            setEditMethodSettings(prev => ({ ...prev, [methodDlg.exerciseId]: methodDlg.method }));
            setMethodDlg(null);
          }}
          onDismiss={() => setMethodDlg(null)}
        />
      )}
      {confirmLeaveEdit && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={() => setConfirmLeaveEdit(false)}>
          <div role="dialog" aria-modal="true" aria-label="Quitter sans enregistrer ?" className="popup-card" onClick={e => e.stopPropagation()}>
            <h3 className="popup-title">Quitter sans enregistrer ?</h3>
            <p className="popup-text">Tes changements sur cette séance seront perdus.</p>
            <div className="popup-actions">
              <button onClick={() => setConfirmLeaveEdit(false)} className="popup-main btn-neon">Continuer à modifier</button>
              <button onClick={() => { setConfirmLeaveEdit(false); cancelEdit(); }} className="popup-quiet danger">Quitter sans enregistrer</button>
            </div>
          </div>
        </div>
      )}
      </>
    );
  })() : null;

  // =========== READ-ONLY MODE ===========
  const feelingText = describeFeeling(sessionFeeling);
  const programName = (data.programs?.length ?? 0) > 1 ? resolveProgramName(session, data) : undefined;
  return (
    <>
    <SwipeBackScreen className="px-4 pt-screen pb-44 animate-page-in motion-reduce:animate-none" under={under} onClose={onClose}>
      {showConfirm && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-6 animate-fade-in" onClick={() => setShowConfirm(false)}>
          <div role="dialog" aria-modal="true" aria-label="Supprimer la séance ?" className="popup-card" onClick={e => e.stopPropagation()}>
            <h3 className="popup-title">Supprimer la séance ?</h3>
            <p className="popup-text">Supprimer cette séance ? Cette action est irréversible.</p>
            <div className="popup-actions">
              <button onClick={() => setShowConfirm(false)} className="popup-main btn-neon">Annuler</button>
              <button onClick={() => { onDelete?.(session.id); onClose(); }} className="popup-quiet danger">Supprimer</button>
            </div>
          </div>
        </div>
      )}

      <div className="pj-top">
      <div className="pj-nav">
        <button onClick={onClose} className="pj-back" aria-label={`Retour, ${backLabel}`}>
          <ChevronLeft size={22} strokeWidth={2.6} />{backLabel}
        </button>
        <div className="flex items-center">
          <button onClick={() => setSharingImage(true)} className="pj-share" aria-label="Partager le récap"><Share2 size={18} aria-hidden="true" />Partager en story</button>
        </div>
      </div>

      <h1 className="pj-big">{session.workoutTypeName}{session.isDeload && !simple && <DeloadBadge className="ml-2" />}</h1>
      <p className="pj-sub">{sessionDate}{programName ? ` · ${programName}` : ''}</p>
      </div>

      <div className="pj-hero">
        <div className="pj-hero-g">
          <div><small>Tonnage</small><strong>{formatLoad(totalVolume)} kg</strong></div>
          <div><small>Séries</small><strong>{countSeries(session.sets, sessionMethodOf(data.workoutTypes, session.methodSettings))}</strong></div>
          <div><small>Durée</small><strong>{formatSessionDuration(session.duration)}</strong></div>
        </div>
        {session.cardio && <p className="mt-2 text-sm font-semibold text-accent-blue">{includedCardio(session.cardio, session.duration)}</p>}
        {overallComparison && (() => {
          const tone = (n: number) => n > 0 ? 'hsl(var(--success))' : n < 0 ? 'hsl(var(--destructive))' : 'hsl(var(--muted-foreground))';
          const sign = (n: number) => `${n > 0 ? '+' : ''}${n} %`;
          return (
            <div className="pj-cmp">
              <div style={{ color: overallComparison.verdict === 'better' ? 'hsl(var(--success))' : overallComparison.verdict === 'below' ? 'hsl(var(--destructive))' : 'hsl(var(--muted-foreground))' }}>
                {overallComparison.verdict === 'better' ? '↗ Meilleure que la précédente' : overallComparison.verdict === 'below' ? '↘ En dessous de la précédente' : '= Similaire à la précédente'}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4">
                <span style={{ color: tone(overallComparison.volDiff) }}>Volume {sign(overallComparison.volDiff)}</span>
                <span style={{ color: tone(overallComparison.avg1RMDiff) }}>1RM moy. {sign(overallComparison.avg1RMDiff)}</span>
              </div>
            </div>
          );
        })()}
      </div>
      <SessionBody muscles={sessionMuscles(session, data)} female={data.gender === 'F'} />

      <div className="pj-sec">Exercices</div>
      {(() => {
        const renderExerciseCard = ([name, sets]: [string, SetLog[]]) => {
          const best = bestSuccessfulSet(sets, s => effectiveE1RM(s, sessionBodyWeight));
          const e1rm = best ? effectiveE1RM(best, sessionBodyWeight) : 0;
          const prog = progressions[name];
          const lastPerf = getLastPerformance(name, comparisonKey(sets.find(x => !x.isWarmup) ?? sets[0]), sets.find(x => !x.isWarmup) ?? sets[0]);
          const rpe = simple ? undefined : session.exerciseDifficulty?.[sets[0].exerciseId];
          return (
            <div key={name}>
              <div className="flex items-baseline justify-between gap-2">
                <h4>{name}{sets[0].otherMachine && <span className="ml-2 text-[11px] font-medium text-accent-blue">{otherMachineLabel(sets[0])}</span>}</h4>
                <div className="flex items-center gap-2 shrink-0">
                  {rpe !== undefined && <span className="text-[11px] text-accent-blue font-medium">RPE {formatRpe(rpe)}/10</span>}
                  {e1rm > 0 && <span className="text-xs text-muted-foreground">1RM: {e1rm} kg</span>}
                </div>
              </div>
              {lastPerf && (
                <p className="text-xs text-muted-foreground mt-0.5 mb-2">
                  Dernière fois : {lastPerf.reps}<span className="ml-0.5">{repsUnit(lastPerf)}</span> × {formatWeightDisplay(lastPerf.weight, name)} — {new Date(lastPerf.date + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' })}
                </p>
              )}
              {sets.map((s, i) => (
                <div key={i} className="pj-set">
                  <span className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">Série {i + 1}</span>
                    {s.failed && <span className="text-[10px] font-bold text-destructive bg-destructive/15 px-1.5 py-0.5 rounded-full">Raté</span>}
                  </span>
                  <b className={s.failed ? 'text-muted-foreground' : 'text-foreground'} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {s.reps}<span className="text-[10px] text-muted-foreground ml-0.5 font-normal">{repsUnit(s)}</span> × {formatWeightDisplay(s.weight, name)}
                  </b>
                </div>
              ))}
              {prog && (
                <div className="flex items-center gap-1.5 mt-2.5">
                  {prog.e1rmDiff > 0 ? <TrendingUp size={13} className="text-success" /> : prog.e1rmDiff < 0 ? <TrendingDown size={13} className={down} /> : <Minus size={13} className="text-muted-foreground" />}
                  <span className={`text-xs font-semibold ${prog.e1rmPct > 0 ? 'text-success' : prog.e1rmPct < 0 ? down : 'text-muted-foreground'}`}>
                    {prog.e1rmPct !== 0 ? `${prog.e1rmPct > 0 ? '+' : ''}${prog.e1rmPct}% vs ${prog.ref ?? 'séance précédente'}` : prog.ref ? `Comme le ${prog.ref}` : 'Identique à la séance précédente'}
                  </span>
                </div>
              )}
            </div>
          );
        };

        /** Superset : une carte comme les autres, une ligne par tour. Chaque exercice garde son 1RM et sa progression. */
        const renderSuperset = (a: [string, SetLog[]], b: [string, SetLog[]]) => {
          const sides = [a, b].map(([name, sets]) => {
            const best = bestSuccessfulSet(sets, s => effectiveE1RM(s, sessionBodyWeight));
            const work = sets.find(x => !x.isWarmup) ?? sets[0];
            return {
              name,
              e1rm: best ? effectiveE1RM(best, sessionBodyWeight) : 0,
              rpe: simple ? undefined : session.exerciseDifficulty?.[sets[0].exerciseId],
              last: getLastPerformance(name, comparisonKey(work), work),
              prog: progressions[name],
            };
          });
          const pair = (values: (string | undefined)[]) => values.map(v => v ?? '–').join(' + ');
          const day = (date: string) => new Date(date + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' });
          const sameDay = new Set(sides.flatMap(x => (x.last ? [x.last.date] : []))).size === 1;
          const refs = new Set(sides.flatMap(x => (x.prog ? [x.prog.ref ?? 'séance précédente'] : [])));
          return (
            <>
              <h4><SupersetTitle names={[a[0], b[0]]} /></h4>
              <FitLine className="mt-0.5 text-xs text-muted-foreground">
                Superset
                {sides.some(x => x.e1rm > 0) && ` · 1RM ${pair(sides.map(x => (x.e1rm > 0 ? `${x.e1rm} kg` : undefined)))}`}
                {sides.some(x => x.rpe !== undefined) && <span className="font-medium text-accent-blue"> · RPE {pair(sides.map(x => (x.rpe !== undefined ? formatRpe(x.rpe) : undefined)))}</span>}
              </FitLine>
              {sides.some(x => x.last) && (
                <FitLine className="mt-0.5 mb-2 text-xs text-muted-foreground">
                  Dernière fois : {pair(sides.map(x => x.last && `${formatRepsOrTime(x.last)} × ${formatWeightDisplay(x.last.weight, x.name)}${sameDay ? '' : ` (${day(x.last.date)})`}`))}
                  {sameDay && ` — ${day(sides.find(x => x.last)!.last!.date)}`}
                </FitLine>
              )}
              <SupersetSeries a={a} b={b} rowClass="pj-set" valueClass="font-bold" />
              {refs.size > 0 && (
                <FitLine className="mt-2.5 text-xs font-semibold text-muted-foreground">
                  {sides.map(({ name, prog }, i) => {
                    const pct = prog?.e1rmPct ?? 0;
                    return (
                      <span key={name}>
                        {i > 0 && ' · '}
                        <span className={pct > 0 ? 'text-success' : pct < 0 ? down : undefined}>
                          {!prog ? '–' : pct === 0 ? '= Identique' : `${pct > 0 ? '↗ +' : '↘ '}${pct}%`}
                          {prog && refs.size > 1 && ` vs ${prog.ref}`}
                        </span>
                      </span>
                    );
                  })}
                  {refs.size === 1 && ` vs ${[...refs][0]}`}
                </FitLine>
              )}
            </>
          );
        };

        return renderBlocks.map(([a, b]) => (
          <div key={b ? `${a[0]}+${b[0]}` : a[0]} className="pj-exo">{b ? renderSuperset(a, b) : renderExerciseCard(a)}</div>
        ));
      })()}

      {session.cardio && (
        <>
          <div className="pj-sec">Cardio</div>
          <div className="pj-exo"><SessionCardioLines list={session.cardio} earlier={earlierSessions} /></div>
        </>
      )}

      <SkippedWork session={session} />

      {(feelingText || session.notes || (sharing && session.friendCaption)) && <div className="pj-sec">Pour finir</div>}
      {feelingText && (
        <div className="pj-info">
          <span className="text-muted-foreground">Forme</span>
          <div className="text-right">
            <b className={isWeakSession(session) ? 'text-warning' : 'text-foreground'}>{feelingText.split(' · ')[0]}</b>
            {feelingText.includes(' · ') && <div className="text-xs text-muted-foreground mt-0.5">{feelingText.split(' · ').slice(1).join(' · ')}</div>}
          </div>
        </div>
      )}
      <SavedNotes caption={sharing ? session.friendCaption : undefined} notes={session.notes} />
      {social}

      <button onClick={enterEditMode} className="pj-btn pj-blue" aria-label="Modifier la séance"><Pencil size={18} /> Modifier</button>
      {onAddAnother && (
        <button onClick={onAddAnother} className="pj-btn btn-neon">Ajouter une autre séance ce jour</button>
      )}
      {onDelete && (
        <button onClick={() => setShowConfirm(true)} className="pj-danger" title="Supprimer la séance">Supprimer la séance</button>
      )}
    </SwipeBackScreen>
    {editLayer}
    {sharingImage && (
      <ShareScreen session={session} sessions={data.sessions} workoutTypes={data.workoutTypes} bodyWeightLogs={data.bodyWeightLogs}
        cardioSessions={data.cardioSessions} muscleChoices={data.muscleChoices}
        simple={simple} female={data.gender === 'F'} onClose={() => setSharingImage(false)} />
    )}
    </>
  );
};

export default SessionDetailView;
