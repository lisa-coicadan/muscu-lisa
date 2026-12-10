import { formatRepsOrTime, repsUnit } from '@/lib/timedExercise';
import { useState, useMemo, useCallback, useRef, useEffect, useLayoutEffect } from 'react';
import { SessionLog, SetLog, AppData, ExerciseMethod, resolveProgramName } from '@/lib/types';
import { RPE_TONE_COLOR, rpeTone } from '@/lib/exerciseProgress';
import EditExerciseMenu from './EditExerciseMenu';
import MethodDialog from './MethodDialog';
import type { MethodKind } from './ExerciseCard';
import { buildSetMethodResolver } from '@/lib/setMethod';
import SwipeBackScreen from './SwipeBackScreen';
import { isBodyweightOptionalExercise, formatWeightDisplay } from '@/lib/exerciseNormalize';
import { computeSessionTonnage, resolveBodyWeightAtDate, computeBodyweightAdjustedE1RM, bestSuccessfulSet } from '@/lib/tonnage';
import { comparisonKey } from '@/lib/statsPage';
import { isForceFocusExercise, ratesEachSet } from '@/lib/strengthStandards';
import { Trash2, Share2, Plus, TrendingUp, TrendingDown, Minus, ChevronLeft, Pencil } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatLoad } from '@/lib/formatLoad';
import { brandMarkSvg } from '@/lib/brandMark';
import { sessionsBefore } from '@/lib/sessionOrder';
import { getPlannedReps, isAllowedReps } from '@/lib/missedReps';
import RpeSlider from './RpeSlider';
import { isSimpleMode } from '@/lib/experienceMode';
import { formatRpe } from '@/lib/effort';
import FeelingPicker from './FeelingPicker';
import LegacyDifficulty from './LegacyDifficulty';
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
}

// Logo dessiné sur l'image partagée : même source que l'écran d'accueil (brandMark.ts).
const BRAND_MARK_SVG = brandMarkSvg();

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

// Turns a data: URL (from canvas.toDataURL, itself synchronous) into a Blob without any
// async step — see the `logoImgRef` comment in the component for why this matters.
function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

// The "1RM" shown per exercise (recap card + shared PNG) needs the bodyweight-adjusted
// formula for tractions/dips lestés — plain calculate1RM(weight, reps) guards weight<=0
// to 0, which is right for a barbell lift (0kg = "not filled in") but wrong here: 0kg is a
// real bodyweight-only rep and a negative weight is a real assisted rep, both of which
// have a genuine (if small) 1RM once bodyweight is factored in. Using calculate1RM
// directly on the raw delta silently showed "1RM: 0 kg" (or hid the line entirely) for
// most of her actual dips/tractions sets.
function effectiveE1RM(set: Pick<SetLog, 'weight' | 'reps' | 'exerciseName' | 'timed'>, bodyWeightKg: number | undefined): number {
  return computeBodyweightAdjustedE1RM(set, bodyWeightKg); // 0 pour une série au temps
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const SessionDetailView = ({ session, data, onClose, onUpdate, onDelete, onEditingChange, backLabel = 'Retour', onAddAnother }: SessionDetailViewProps) => {
  const simple = isSimpleMode(data);
  // Mode Simple : la note « Difficulté x/10 » d'avant le ressenti reste masquée aussi en relecture.
  const sessionFeeling = simple ? { ...session, difficulty: undefined } : session;
  const [showConfirm, setShowConfirm] = useState(false);
  const resolveMethod = useMemo(() => buildSetMethodResolver(data.workoutTypes), [data.workoutTypes]);
  const [editing, setEditing] = useState(false);
  useEffect(() => { onEditingChange?.(editing); }, [editing, onEditingChange]);
  // La séance, puis sa modification, s'ouvrent chacune en haut.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [editing, session.id]);
  const recapRef = useRef<HTMLDivElement>(null);
  // Pre-loaded ahead of the share click (see the effect below) so handleShare has zero
  // `await` before it can call navigator.share — iOS Safari only allows the Web Share API
  // within the synchronous tail of a user gesture; any real async wait first (an image
  // load, canvas.toBlob's callback) silently expires that window, and the code's own
  // catch-all then reads the resulting rejection as "she cancelled the share sheet" even
  // though she never saw a share sheet at all. This was the actual bug behind "ça ne
  // marche pas" — no error ever surfaced because the failure looked identical to a cancel.
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    loadImage(`data:image/svg+xml;base64,${btoa(BRAND_MARK_SVG)}`)
      .then(img => { logoImgRef.current = img; })
      .catch(() => { /* share falls back to loading it inline if this never resolved */ });
  }, []);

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
  const [editMood, setEditMood] = useState<FeelingRecord>({});
  const [editDifficulty, setEditDifficulty] = useState<number | undefined>(undefined);
  const [editNotes, setEditNotes] = useState('');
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

  const getLastPerformance = useCallback((exerciseName: string, key: string) => {
    for (const s of earlierSessions) {
      const matchingSets = s.sets.filter(set => comparisonKey(set) === key && set.completed && !set.failed && !set.isWarmup && (set.weight > 0 || isBodyweightOptionalExercise(exerciseName)));
      if (matchingSets.length > 0) {
        const best = matchingSets.reduce((b, set) => set.weight > b.weight ? set : b, matchingSets[0]);
        return { weight: best.weight, reps: best.reps, date: s.date };
      }
    }
    return null;
  }, [earlierSessions]);

  const groupSets = (sets: SetLog[]) => {
    const map: Record<string, SetLog[]> = {};
    sets.forEach(s => {
      if (!map[s.exerciseName]) map[s.exerciseName] = [];
      map[s.exerciseName].push(s);
    });
    return Object.entries(map);
  };

  const groupedExercises = useMemo(() => groupSets(completedSets), [completedSets]);

  // Pairs up two consecutive groupedExercises entries that share a supersetGroupId — the
  // shared PNG was rendering superset partners as two unrelated solo panels, with no sign
  // they were done together. WorkoutTab always logs a superset's sets interleaved (A1, B1,
  // A2, B2, ...), so groupSets (which buckets in first-seen order) naturally produces the
  // two partner names as adjacent entries here.
  type RenderBlock = { kind: 'solo'; entry: [string, SetLog[]] } | { kind: 'superset'; a: [string, SetLog[]]; b: [string, SetLog[]] };
  const renderBlocks = useMemo<RenderBlock[]>(() => {
    const blocks: RenderBlock[] = [];
    let i = 0;
    while (i < groupedExercises.length) {
      const entry = groupedExercises[i];
      const next = groupedExercises[i + 1];
      const groupId = entry[1][0]?.supersetGroupId;
      if (groupId && next && next[1][0]?.supersetGroupId === groupId) {
        blocks.push({ kind: 'superset', a: entry, b: next });
        i += 2;
      } else {
        blocks.push({ kind: 'solo', entry });
        i += 1;
      }
    }
    return blocks;
  }, [groupedExercises]);

  // Progression vs last session of same type
  const progressions = useMemo(() => {
    const lastSession = earlierSessions.find(s => s.workoutTypeId === session.workoutTypeId);
    if (!lastSession) return {};

    const lastSessionBodyWeight = resolveBodyWeightAtDate(data.bodyWeightLogs, lastSession.date);
    const result: Record<string, { weightDiff: number; repDiff: number; e1rmDiff: number; e1rmPct: number }> = {};
    groupedExercises.forEach(([name, sets]) => {
      const bestSet = bestSuccessfulSet(sets, s => effectiveE1RM(s, sessionBodyWeight));
      const lastSets = lastSession.sets.filter(s => !!bestSet && comparisonKey(s) === comparisonKey(bestSet) && s.completed && (s.weight > 0 || isBodyweightOptionalExercise(name)));
      const lastBest = bestSuccessfulSet(lastSets, s => effectiveE1RM(s, lastSessionBodyWeight));
      if (!bestSet || !lastBest) return;
      const current1RM = effectiveE1RM(bestSet, sessionBodyWeight);
      const last1RM = effectiveE1RM(lastBest, lastSessionBodyWeight);
      result[name] = {
        weightDiff: Math.round((bestSet.weight - lastBest.weight) * 10) / 10,
        repDiff: bestSet.reps - lastBest.reps,
        e1rmDiff: Math.round((current1RM - last1RM) * 10) / 10,
        e1rmPct: last1RM > 0 ? Math.round(((current1RM - last1RM) / last1RM) * 1000) / 10 : 0,
      };
    });
    return result;
  }, [earlierSessions, data.bodyWeightLogs, session, groupedExercises, sessionBodyWeight]);

  // Overall session comparison
  const overallComparison = useMemo(() => {
    const lastSession = earlierSessions.find(s => s.workoutTypeId === session.workoutTypeId);
    if (!lastSession) return null;

    const lastSessionBodyWeight = resolveBodyWeightAtDate(data.bodyWeightLogs, lastSession.date);
    const lastVolume = computeSessionTonnage(lastSession.sets, lastSessionBodyWeight);
    const volDiff = lastVolume > 0 ? ((totalVolume - lastVolume) / lastVolume) * 100 : 0;

    const progValues = Object.values(progressions);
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
  }, [earlierSessions, data.bodyWeightLogs, session, totalVolume, progressions]);

  const sessionDate = new Date(session.date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });

  const getColorForType = () => {
    const wt = data.workoutTypes.find(w => w.id === session.workoutTypeId);
    return wt?.color || '189 94% 55%';
  };

  // --- Edit mode helpers ---
  const enterEditMode = () => {
    // Per-object clone, not just a new array — updateEditSet/etc. below mutate a SetLog
    // in place (`updated[index][field] = value`); without this, that mutation would land
    // directly on the same objects referenced by session.sets/AppData, so typing a value
    // and then hitting "Annuler" would leave the change applied anyway.
    setEditSets(completedSets.map(s => ({ ...s })));
    setEditDuration(session.duration || 0);
    setEditMood({ feeling: session.feeling, feelingReasons: session.feelingReasons });
    setEditDifficulty(session.difficulty);
    setEditNotes(session.notes || '');
    setEditDate(session.date);
    setEditExerciseDifficulty(session.exerciseDifficulty || {});
    setEditMethods({});
    setEditMethodSettings({});
    setMethodDlg(null);
    setLeavingSets([]);
    setConfirmLeaveEdit(false);
    editInitial.current = JSON.stringify({
      editSets: completedSets.map(s => ({ ...s })), editDuration: session.duration || 0,
      editMood: { feeling: session.feeling, feelingReasons: session.feelingReasons },
      editDifficulty: session.difficulty, editNotes: session.notes || '', editDate: session.date,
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
      ...editMood,
      difficulty: editDifficulty,
      exerciseDifficulty: mergedExerciseDifficulty,
      notes: editNotes,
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

  const removeEditSet = (index: number) => setEditSets(prev => prev.filter((_, i) => i !== index));

  const addEditSet = (exerciseId: string, exerciseName: string) => {
    const existing = editSets.filter(s => s.exerciseId === exerciseId);
    const lastSet = existing[existing.length - 1];
    let insertIndex = editSets.length;
    for (let i = editSets.length - 1; i >= 0; i--) {
      if (editSets[i].exerciseId === exerciseId) { insertIndex = i + 1; break; }
    }
    const newSet: SetLog = {
      exerciseId, exerciseName, setNumber: existing.length + 1,
      reps: lastSet?.reps || 10, weight: lastSet?.weight || 0, completed: true,
    };
    const updated = [...editSets];
    updated.splice(insertIndex, 0, newSet);
    setEditSets(updated);
  };

  const addNewExercise = () => {
    const newId = `edit-${Date.now()}`;
    setEditSets(prev => [...prev, {
      exerciseId: newId, exerciseName: 'Nouvel exercice', setNumber: 1,
      reps: 10, weight: 0, completed: true,
    }]);
  };

  const updateEditExerciseName = (exerciseId: string, name: string) => {
    setEditSets(prev => prev.map(s => s.exerciseId === exerciseId ? { ...s, exerciseName: name } : s));
  };

  const removeExercise = (exerciseId: string) => {
    setEditSets(prev => prev.filter(s => s.exerciseId !== exerciseId));
  };

  // --- Share as image via canvas ---
  const handleShare = async () => {
    // Read the live theme tokens instead of hardcoding a parallel palette, so the one
    // artifact that leaves the app (a shared PNG) never drifts from the in-app neon
    // identity the way the old Apple-system-gray version had. Raw triples (not wrapped in
    // hsl(...)) so card panels below can compose their own alpha, matching how .glass-card
    // itself is a translucent tint over the background rather than a flat opaque fill.
    const raw = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const rawBg = raw('--background');
    const rawCard = raw('--card');
    const rawFg = raw('--foreground');
    const rawMuted = raw('--muted-foreground');
    const rawBorder = raw('--border');
    const rawSuccess = raw('--success');
    const rawDestructive = raw('--destructive');
    const hsl = (t: string, a = 1) => (a === 1 ? `hsl(${t})` : `hsl(${t} / ${a})`);
    const bgColor = hsl(rawBg);
    const fgColor = hsl(rawFg);
    const mutedColor = hsl(rawMuted);
    const borderColor = hsl(rawBorder);
    const successColor = hsl(rawSuccess);
    const destructiveColor = hsl(rawDestructive);

    // Prefer the pre-loaded logo (see the mount effect above) so there is no `await` at
    // all before the canvas is built — only fall back to loading it here (a real async
    // wait) on the rare chance the mount effect hasn't resolved yet.
    const logoImg = logoImgRef.current ?? await loadImage(`data:image/svg+xml;base64,${btoa(BRAND_MARK_SVG)}`);
    // Same reasoning — skip the await entirely when fonts are already loaded (the common
    // case, since the app has been rendering text in them since first paint).
    if (document.fonts.status !== 'loaded') await document.fonts.ready;

    const canvas = document.createElement('canvas');
    const w = 1080;
    const padding = 56;
    const cardGap = 20;
    const cardPad = 32;
    const cardRadius = 24;
    const color = getColorForType();
    const left = padding;
    const right = w - padding;

    const accentBarGradient = (ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number) => {
      const grad = ctx.createLinearGradient(x0, y, x1, y);
      grad.addColorStop(0, 'hsl(189 94% 55%)');
      grad.addColorStop(0.5, 'hsl(262 83% 66%)');
      grad.addColorStop(1, 'hsl(322 100% 60%)');
      return grad;
    };
    // Manual arc-based rounded rect (not ctx.roundRect) for compatibility with older
    // in-app WebViews the PWA may run under.
    const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + width, y, x + width, y + height, r);
      ctx.arcTo(x + width, y + height, x, y + height, r);
      ctx.arcTo(x, y + height, x, y, r);
      ctx.arcTo(x, y, x + width, y, r);
      ctx.closePath();
    };
    const wrapText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number) => {
      const words = text.split(' ');
      const lines: string[] = [];
      let line = '';
      for (const word of words) {
        const test = line + word + ' ';
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line.trim());
          line = word + ' ';
        } else {
          line = test;
        }
      }
      if (line) lines.push(line.trim());
      return lines;
    };

    // Two-pass layout: `draw=false` against a throwaway context measures the exact height
    // every section needs (word-wrapped notes included) so nothing is ever clipped by a
    // fixed line-count guess; `draw=true` replays the identical sequence for real once the
    // canvas is sized to that exact height. Panel backgrounds are drawn from `panelHeights`
    // (filled during the measure pass) before their content each time, since a card's own
    // height — number of sets, presence of a progression pill — is only known after laying
    // out what goes inside it.
    const panelHeights: number[] = [];
    let finalHeight = 0;

    const runLayout = (ctx: CanvasRenderingContext2D, draw: boolean): number => {
      let y = padding;
      let panelIdx = 0;

      if (draw) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, w, finalHeight);
        const wash = ctx.createLinearGradient(0, 0, 0, 320);
        wash.addColorStop(0, hsl(color, 0.12));
        wash.addColorStop(1, 'transparent');
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, w, 320);
        ctx.fillStyle = accentBarGradient(ctx, 0, w, 0);
        ctx.fillRect(0, 0, w, 6);
      }
      y += 6;

      // Header: logo + wordmark
      y += 30;
      const logoSize = 44;
      if (draw) {
        ctx.save();
        ctx.shadowColor = hsl(color);
        ctx.shadowBlur = 16;
        ctx.drawImage(logoImg, left, y - logoSize + 8, logoSize, logoSize);
        ctx.restore();
        ctx.font = "600 28px 'Space Grotesk', -apple-system, sans-serif";
        ctx.fillStyle = hsl(color);
        ctx.fillText('MUSCU LISA', left + logoSize + 18, y);
      }
      y += 58;

      // Session title: workout-type color dot + name, same pairing used everywhere in-app
      ctx.font = "700 50px 'Space Grotesk', -apple-system, sans-serif";
      if (draw) {
        ctx.fillStyle = hsl(color);
        ctx.beginPath();
        ctx.arc(left + 12, y - 16, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fgColor;
        ctx.fillText(session.workoutTypeName, left + 40, y);
      }
      y += 52;

      ctx.font = "400 28px 'Space Grotesk', -apple-system, sans-serif";
      if (draw) {
        ctx.fillStyle = mutedColor;
        ctx.fillText(sessionDate, left, y);
      }
      // Programme badge — shown on screen whenever more than one exists, absent from the
      // PNG until now.
      const programName = (data.programs?.length ?? 0) > 1 ? resolveProgramName(session, data) : undefined;
      if (programName) {
        ctx.font = "600 22px 'Space Grotesk', -apple-system, sans-serif";
        const badgeText = programName;
        const badgeW = ctx.measureText(badgeText).width + 28;
        const badgeH = 36;
        const badgeX = right - badgeW;
        const badgeY = y - 26;
        if (draw) {
          ctx.fillStyle = hsl(rawMuted, 0.15);
          roundRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
          ctx.fill();
          ctx.fillStyle = mutedColor;
          ctx.fillText(badgeText, badgeX + 14, y);
        }
      }
      y += 52;

      // Draws one exercise's name/1RM/RPE/sets/progression-pill starting at cyStart,
      // returning the cy just past it — shared by a solo panel and by each half (A/B) of a
      // superset panel below, so the two layouts never drift apart.
      const drawExerciseBody = (entry: [string, SetLog[]], cyStart: number, innerLeft: number, innerRight: number, prefix?: string): number => {
        const [name, sets] = entry;
        let cy = cyStart;
        const bestSet = bestSuccessfulSet(sets, s => effectiveE1RM(s, sessionBodyWeight));
        const e1rm = bestSet ? effectiveE1RM(bestSet, sessionBodyWeight) : 0;
        const prog = progressions[name];
        const exerciseId = sets[0]?.exerciseId;
        const rpe = exerciseId && !simple ? session.exerciseDifficulty?.[exerciseId] : undefined;

        ctx.font = "600 34px 'Space Grotesk', -apple-system, sans-serif";
        if (draw) {
          ctx.fillStyle = fgColor;
          ctx.fillText(prefix ? `${prefix} ${name}` : name, innerLeft, cy);
          if (e1rm > 0) {
            ctx.font = "600 26px 'Space Grotesk', -apple-system, sans-serif";
            ctx.fillStyle = hsl(color);
            const rmText = `1RM ${e1rm} kg`;
            ctx.fillText(rmText, innerRight - ctx.measureText(rmText).width, cy);
          }
        }
        cy += 46;

        if (rpe !== undefined) {
          ctx.font = "500 24px 'Space Grotesk', -apple-system, sans-serif";
          if (draw) {
            ctx.fillStyle = mutedColor;
            ctx.fillText(`RPE ${formatRpe(rpe)}/10`, innerLeft, cy);
          }
          cy += 34;
        }

        // "Dernière fois" is shown on screen (getLastPerformance) but used to silently
        // disappear from the shared PNG — same info, drawn here too.
        const lastPerf = getLastPerformance(name, comparisonKey(sets.find(x => !x.isWarmup) ?? sets[0]));
        if (lastPerf) {
          ctx.font = "400 22px 'Space Grotesk', -apple-system, sans-serif";
          if (draw) {
            ctx.fillStyle = mutedColor;
            const lastText = `Dernière fois : ${formatWeightDisplay(lastPerf.weight, name)} × ${formatRepsOrTime(lastPerf)}`;
            ctx.fillText(lastText, innerLeft, cy);
          }
          cy += 32;
        }

        sets.forEach((s, i) => {
          ctx.font = "400 26px 'Space Grotesk', -apple-system, sans-serif";
          if (draw) {
            ctx.fillStyle = mutedColor;
            ctx.fillText(`Série ${i + 1}`, innerLeft, cy);
            ctx.font = "500 26px 'JetBrains Mono', monospace";
            ctx.fillStyle = fgColor;
            const setText = `${formatWeightDisplay(s.weight, name)} × ${formatRepsOrTime(s)}`;
            ctx.fillText(setText, innerRight - ctx.measureText(setText).width, cy);
          }
          cy += 38;
        });

        if (prog) {
          cy += 10;
          const pillText = prog.e1rmPct > 0 ? `↑ +${prog.e1rmPct}%` : prog.e1rmPct < 0 ? `↓ ${prog.e1rmPct}%` : '= Stable';
          const pillRaw = prog.e1rmPct > 0 ? rawSuccess : prog.e1rmPct < 0 ? rawDestructive : rawMuted;
          ctx.font = "600 24px 'Space Grotesk', -apple-system, sans-serif";
          const pillH = 44;
          if (draw) {
            const pillW = ctx.measureText(pillText).width + 32;
            ctx.fillStyle = hsl(pillRaw, 0.15);
            roundRect(ctx, innerLeft, cy, pillW, pillH, pillH / 2);
            ctx.fill();
            ctx.fillStyle = hsl(pillRaw);
            ctx.fillText(pillText, innerLeft + 16, cy + 29);
          }
          cy += pillH;
        }

        return cy;
      };

      // One panel per exercise, or one shared panel per superset pair (A+B together,
      // visually distinguished by the accent-tinted border) — see renderBlocks above.
      renderBlocks.forEach(block => {
        const isSuperset = block.kind === 'superset';
        const panelTop = y;
        const panelH = panelHeights[panelIdx] ?? 0;
        if (draw) {
          ctx.fillStyle = isSuperset ? hsl(color, 0.08) : hsl(rawCard, 0.65);
          ctx.strokeStyle = isSuperset ? hsl(color, 0.5) : hsl(rawBorder, 0.8);
          ctx.lineWidth = isSuperset ? 2 : 1.5;
          roundRect(ctx, left, panelTop, right - left, panelH, cardRadius);
          ctx.fill();
          ctx.stroke();
        }

        let cy = panelTop + cardPad + 4;
        const innerLeft = left + cardPad;
        const innerRight = right - cardPad;

        if (block.kind === 'superset') {
          ctx.font = "700 20px 'Space Grotesk', -apple-system, sans-serif";
          if (draw) {
            ctx.fillStyle = hsl(color);
            ctx.fillText('SUPERSET', innerLeft, cy);
          }
          cy += 32;
          // Real supersetRole, not array position — a mislabeled/reordered pair used to
          // always print "A"/"B" regardless of which side actually logged as A or B.
          const aRole = block.a[1][0]?.supersetRole ?? 'A';
          const bRole = block.b[1][0]?.supersetRole ?? 'B';
          cy = drawExerciseBody(block.a, cy, innerLeft, innerRight, `${aRole} ·`);
          cy += 24;
          cy = drawExerciseBody(block.b, cy, innerLeft, innerRight, `${bRole} ·`);
        } else {
          cy = drawExerciseBody(block.entry, cy, innerLeft, innerRight);
        }

        cy += cardPad;
        if (!draw) panelHeights.push(cy - panelTop);
        panelIdx++;
        y = cy + cardGap;
      });

      // Stats panel: tonnage as the hero figure, duration/RPE as secondary stats beside it
      const statsPanelTop = y;
      const statsPanelH = panelHeights[panelIdx] ?? 0;
      if (draw) {
        ctx.fillStyle = hsl(rawCard, 0.65);
        ctx.strokeStyle = hsl(rawBorder, 0.8);
        ctx.lineWidth = 1.5;
        roundRect(ctx, left, statsPanelTop, right - left, statsPanelH, cardRadius);
        ctx.fill();
        ctx.stroke();
      }
      {
        let cy = statsPanelTop + cardPad + 4;
        const innerLeft = left + cardPad;
        ctx.font = "600 22px 'Space Grotesk', -apple-system, sans-serif";
        if (draw) {
          ctx.fillStyle = mutedColor;
          ctx.fillText('TONNAGE TOTAL', innerLeft, cy);
        }
        cy += 52;
        ctx.font = "700 58px 'JetBrains Mono', monospace";
        if (draw) {
          ctx.fillStyle = hsl(color);
          ctx.fillText(`${formatLoad(totalVolume)} kg`, innerLeft, cy);
        }
        cy += 52;

        const secondary: string[] = [`Séries ${completedSets.length}`];
        if (session.duration) secondary.push(`Durée ${session.duration} min`);
        // L'image partagée donne la forme, jamais ses raisons (sommeil, douleur…).
        const form = describeFeeling({ feeling: session.feeling, difficulty: simple ? undefined : session.difficulty });
        if (form) secondary.push(session.feeling ? `Forme : ${form}` : form);
        if (secondary.length > 0) {
          ctx.font = "500 26px 'Space Grotesk', -apple-system, sans-serif";
          if (draw) {
            ctx.fillStyle = mutedColor;
            ctx.fillText(secondary.join('   •   '), innerLeft, cy);
          }
          cy += 42;
        }
        cy += cardPad - 10;
        if (!draw) panelHeights.push(cy - statsPanelTop);
      }
      panelIdx++;
      y = statsPanelTop + (panelHeights[panelIdx - 1] ?? 0) + cardGap;

      // Notes
      let notesLines: string[] = [];
      if (session.notes) {
        ctx.font = "italic 26px 'Space Grotesk', -apple-system, sans-serif";
        notesLines = wrapText(ctx, `"${session.notes}"`, right - left - cardPad * 2);
        const notesPanelTop = y;
        const notesPanelH = cardPad * 2 + notesLines.length * 36;
        if (draw) {
          ctx.fillStyle = hsl(rawCard, 0.4);
          ctx.strokeStyle = hsl(rawBorder, 0.6);
          ctx.lineWidth = 1.5;
          roundRect(ctx, left, notesPanelTop, right - left, notesPanelH, cardRadius);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = mutedColor;
          let cy = notesPanelTop + cardPad + 4;
          notesLines.forEach(line => {
            ctx.fillText(line, left + cardPad, cy);
            cy += 36;
          });
        }
        y = notesPanelTop + notesPanelH + cardGap;
      }

      // Overall comparison — a verdict pill plus the two deltas that back it up
      if (overallComparison) {
        const verdictLabel = overallComparison.verdict === 'better' ? '📈 Meilleure que la précédente'
          : overallComparison.verdict === 'below' ? '📉 En dessous de la précédente'
          : '📊 Similaire à la précédente';
        const verdictRaw = overallComparison.verdict === 'better' ? rawSuccess
          : overallComparison.verdict === 'below' ? rawDestructive : rawMuted;

        const compPanelTop = y;
        const compPanelH = panelHeights[panelIdx] ?? 0;
        if (draw) {
          ctx.fillStyle = hsl(verdictRaw, 0.1);
          ctx.strokeStyle = hsl(verdictRaw, 0.4);
          ctx.lineWidth = 1.5;
          roundRect(ctx, left, compPanelTop, right - left, compPanelH, cardRadius);
          ctx.fill();
          ctx.stroke();
        }
        let cy = compPanelTop + cardPad + 4;
        const innerLeft = left + cardPad;
        ctx.font = "600 30px 'Space Grotesk', -apple-system, sans-serif";
        if (draw) {
          ctx.fillStyle = hsl(verdictRaw);
          ctx.fillText(verdictLabel, innerLeft, cy);
        }
        cy += 40;
        ctx.font = "400 24px 'Space Grotesk', -apple-system, sans-serif";
        if (draw) {
          ctx.fillStyle = mutedColor;
          ctx.fillText(
            `Volume : ${overallComparison.volDiff > 0 ? '+' : ''}${overallComparison.volDiff}%   •   1RM moy. : ${overallComparison.avg1RMDiff > 0 ? '+' : ''}${overallComparison.avg1RMDiff}%`,
            innerLeft, cy
          );
        }
        cy += cardPad - 6;
        if (!draw) panelHeights.push(cy - compPanelTop);
        panelIdx++;
        y = compPanelTop + (panelHeights[panelIdx - 1] ?? 0) + cardGap;
      }

      y += padding - cardGap;
      return y;
    };

    // Measure pass
    const measureCtx = document.createElement('canvas').getContext('2d')!;
    finalHeight = runLayout(measureCtx, false);

    // Draw pass, at the exact height just measured — floored to a 9:16 story format
    // (1080x1920) rather than an arbitrarily short/tall image; a session with enough
    // content to need more still gets it; one that doesn't just fills 9:16 cleanly.
    canvas.width = w;
    canvas.height = Math.max(Math.round(w * 16 / 9), finalHeight);
    const ctx = canvas.getContext('2d')!;
    runLayout(ctx, true);

    // Bottom accent strip, mirroring the top one
    ctx.fillStyle = accentBarGradient(ctx, 0, w, canvas.height - 6);
    ctx.fillRect(0, canvas.height - 6, w, 6);

    // toDataURL is SYNCHRONOUS (unlike canvas.toBlob's callback) — combined with the
    // pre-loaded logo and skipped font wait above, navigator.share below now runs with
    // zero real async gap since the click, which is what iOS Safari requires to honor it
    // as still within the user gesture.
    const blob = dataUrlToBlob(canvas.toDataURL('image/png'));
    const file = new File([blob], `${session.workoutTypeName}-${session.date}.png`, { type: 'image/png' });

    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (err) {
        // AbortError = she dismissed the share sheet herself, nothing to do. Anything
        // else (e.g. iOS refusing because the gesture window had already lapsed) falls
        // back to a direct download instead of silently doing nothing — see the
        // logoImgRef comment above for the bug this used to cause.
        if (err instanceof Error && err.name !== 'AbortError') {
          downloadBlob(blob, file.name);
        }
      }
    } else {
      downloadBlob(blob, file.name);
    }
  };

  // =========== EDIT LAYER (page qui arrive par-dessus le récap) ===========
  const editLayer = editing ? (() => {
    const editGrouped = groupSets(editSets);
    const currentSnapshot = JSON.stringify({ editSets, editDuration, editMood, editDifficulty, editNotes, editDate, editExerciseDifficulty, editMethods, editMethodSettings });
    const dirty = currentSnapshot !== editInitial.current;
    const requestCancel = () => { if (dirty) setConfirmLeaveEdit(true); else cancelEdit(); };
    const patchExercise = (exerciseId: string, patch: Partial<SetLog>, onlyWorking = false) =>
      setEditSets(prev => prev.map(st => st.exerciseId === exerciseId && !(onlyWorking && st.isWarmup) ? { ...st, ...patch } : st));
    const pairExercises = (a: string, b: string) => {
      const gid = `ss-${Date.now()}`;
      setEditSets(prev => prev.map(st => st.exerciseId === a ? { ...st, supersetGroupId: gid, supersetRole: 'A' as const } : st.exerciseId === b ? { ...st, supersetGroupId: gid, supersetRole: 'B' as const } : st));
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
    return (
      <>
      <SwipeBackScreen
        fixed
        className="fixed inset-0 z-40 bg-background overflow-y-auto px-4 pt-screen pb-0 animate-page-in motion-reduce:animate-none"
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
            max={new Date().toISOString().split('T')[0]}
            onChange={e => e.target.value && setEditDate(e.target.value)}
            className="pj-datein"
          />
        </label>
        <div className="pj-field">
          <span>Durée</span>
          <div className="pj-stepper">
            <button onClick={() => setEditDuration(Math.max(5, (editDuration || 60) - 5))} aria-label="Moins 5 minutes">−</button>
            <b aria-live="polite">{editDuration || 60} min</b>
            <button onClick={() => setEditDuration((editDuration || 60) + 5)} aria-label="Plus 5 minutes">+</button>
          </div>
        </div>

        <div className="pj-sec">Exercices</div>
        {editGrouped.map(([name, sets]) => {
          const exerciseId = sets[0].exerciseId;
          const isTemp = exerciseId.startsWith('edit-');
          const globalIndices = sets.map(s => editSets.indexOf(s));
          const working = sets.filter(s => !s.isWarmup);
          const methodNow = editMethods[exerciseId] ?? (resolveMethod(sets[0])?.type ?? 'none');
          const hasMethod = methodNow !== 'none';
          const methodLabel = methodNow === '531' ? '5/3/1' : methodNow === 'cluster' ? 'Cluster' : methodNow === 'emom' ? 'EMOM' : '';
          const groupId = sets[0].supersetGroupId;
          const partners = editGrouped
            .filter(([n, ss]) => ss[0].exerciseId !== exerciseId && !ss[0].supersetGroupId && (editMethods[ss[0].exerciseId] ?? resolveMethod(ss[0])?.type ?? 'none') === 'none')
            .map(([n, ss]) => ({ id: ss[0].exerciseId, name: n }));
          const perSetRpe = !simple && ratesEachSet(name, data.forceExercises);
          return (
            <div key={exerciseId} className="pj-exo">
              <div className="flex items-center gap-1">
                {isTemp ? (
                  <input
                    value={name}
                    onChange={e => updateEditExerciseName(exerciseId, e.target.value)}
                    className="bg-transparent text-foreground font-bold outline-none flex-1 text-base min-h-[44px] min-w-0"
                    placeholder="Nom de l'exercice"
                  />
                ) : (
                  <h4 className="flex-1 min-w-0">{name}</h4>
                )}
                {hasMethod && <span className="text-sm font-semibold text-[#ff1fa9]">{methodLabel}</span>}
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
                  showMethods={!simple && !isTemp}
                  onEquipment={v => patchExercise(exerciseId, { equipment: v })}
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
              </div>
              {simple || perSetRpe ? null : (
                <RpeSlider
                  value={editExerciseDifficulty[exerciseId]}
                  onChange={rpe => setEditExerciseDifficulty(prev => ({ ...prev, [exerciseId]: rpe }))}
                  label={`RPE, ${name}`}
                  className="mt-1 py-1"
                />
              )}
              {sets.map((s, localIdx) => {
                const gi = globalIndices[localIdx];
                const tone = s.rpe !== undefined ? RPE_TONE_COLOR[rpeTone(s.rpe)] : undefined;
                return (
                  <div key={gi} className={leavingSets.includes(s) ? 'row-leaving' : ''}>
                    <div className="pj-eset">
                      <span className="s">{s.isWarmup ? 'É' : `S${localIdx + 1}`}</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editWeightDraft[gi] ?? s.weight}
                        aria-label={`Poids série ${localIdx + 1}, ${name}`}
                        onChange={e => updateEditSet(gi, 'weight', e.target.value)}
                        onFocus={e => e.target.select()}
                        onBlur={e => finalizeEditWeightOnBlur(gi, e.target.value)}
                        placeholder="kg"
                      />
                      <small>kg ×</small>
                      <input
                        type="number"
                        style={{ width: 52 }}
                        value={editRepsDraft[gi] ?? (s.failed ? s.reps : (s.reps || ''))}
                        aria-label={`${s.timed ? 'Secondes' : 'Répétitions'} série ${localIdx + 1}, ${name}`}
                        onChange={e => updateEditSet(gi, 'reps', e.target.value)}
                        onFocus={e => e.target.select()}
                        onBlur={e => finalizeEditRepsOnBlur(gi, e.target.value)}
                        placeholder={s.timed ? 'sec' : 'reps'}
                      />
                      <small>{repsUnit(s)}</small>
                      <span className="ml-auto" />
                      {perSetRpe && !s.isWarmup && (
                        <Popover>
                          <PopoverTrigger
                            className="min-h-11 min-w-11 rounded-lg px-2 text-xs font-semibold active:scale-95"
                            style={{ color: tone ?? 'hsl(var(--muted-foreground))' }}
                            aria-label={`RPE série ${localIdx + 1}, ${name}`}
                          >
                            RPE {s.rpe !== undefined ? formatRpe(s.rpe) : '—'}
                          </PopoverTrigger>
                          <PopoverContent align="end" className="w-64 p-3" onOpenAutoFocus={ev => ev.preventDefault()}>
                            <RpeSlider value={s.rpe} onChange={rpe => updateEditSetTags(gi, { rpe })} label={`Curseur RPE série ${localIdx + 1}, ${name}`} />
                          </PopoverContent>
                        </Popover>
                      )}
                      <button onClick={() => leaveSet(s)} className="x" style={{ color: 'hsl(var(--destructive))' }} aria-label={`Supprimer la série ${localIdx + 1}, ${name}`}>
                        <Trash2 size={18} />
                      </button>
                    </div>
                    {s.failed && (
                      <p className="text-[11px] text-destructive mt-1 pl-10">
                        Échec{getPlannedReps(s) !== undefined ? ` · moins de ${getPlannedReps(s)} rep${getPlannedReps(s)! > 1 ? 's' : ''}` : ''}
                      </p>
                    )}
                  </div>
                );
              })}
              <button onClick={() => addEditSet(exerciseId, name)} className="pj-more">
                <Plus size={14} /> Ajouter une série
              </button>
            </div>
          );
        })}
        <button onClick={addNewExercise} className="pj-add"><Plus size={16} /> Ajouter un exercice</button>

        <div className="pj-sec">Pour finir</div>
        <div className="pj-info" style={{ display: 'block' }}>
          <FeelingPicker value={editMood} onChange={setEditMood} />
          {!simple && <LegacyDifficulty value={editDifficulty} onChange={setEditDifficulty} />}
        </div>
        <textarea
          aria-label="Notes"
          value={editNotes}
          onChange={e => setEditNotes(e.target.value)}
          placeholder="Comment s'est passée la séance ?"
          className="pj-ta"
        />
        <div className="pj-dock-in">
          <button onClick={saveEdit} className="btn-neon">Enregistrer</button>
        </div>
      </SwipeBackScreen>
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
    <SwipeBackScreen className="px-4 pt-screen pb-44 animate-page-in motion-reduce:animate-none" under="calendar:month" onClose={onClose}>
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

      <div className="pj-nav">
        <button onClick={onClose} className="pj-back" aria-label={`Retour, ${backLabel}`}>
          <ChevronLeft size={22} strokeWidth={2.6} />{backLabel}
        </button>
        <div className="flex items-center">
          <button onClick={handleShare} className="pj-ico" title="Partager le récap" aria-label="Partager le récap"><Share2 size={20} /></button>
        </div>
      </div>

      <h1 className="pj-big">{session.workoutTypeName}</h1>
      <p className="pj-sub">{sessionDate}{programName ? ` · ${programName}` : ''}</p>

      <div className="pj-hero">
        <div className="pj-hero-g">
          <div><small>Tonnage</small><strong>{formatLoad(totalVolume)} kg</strong></div>
          <div><small>Séries</small><strong>{completedSets.length}</strong></div>
          <div><small>Durée</small><strong>{session.duration ? `${session.duration} min` : '—'}</strong></div>
        </div>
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

      <div className="pj-sec">Exercices</div>
      {(() => {
        const renderExerciseCard = ([name, sets]: [string, SetLog[]]) => {
          const best = bestSuccessfulSet(sets, s => effectiveE1RM(s, sessionBodyWeight));
          const e1rm = best ? effectiveE1RM(best, sessionBodyWeight) : 0;
          const prog = progressions[name];
          const lastPerf = getLastPerformance(name, comparisonKey(sets.find(x => !x.isWarmup) ?? sets[0]));
          const rpe = simple ? undefined : session.exerciseDifficulty?.[sets[0].exerciseId];
          return (
            <div key={name}>
              <div className="flex items-baseline justify-between gap-2">
                <h4>{name}</h4>
                <div className="flex items-center gap-2 shrink-0">
                  {rpe !== undefined && <span className="text-[11px] text-accent-blue font-medium">RPE {formatRpe(rpe)}/10</span>}
                  {e1rm > 0 && <span className="text-xs text-muted-foreground">1RM: {e1rm} kg</span>}
                </div>
              </div>
              {lastPerf && (
                <p className="text-xs text-muted-foreground mt-0.5 mb-2">
                  Dernière fois : {formatWeightDisplay(lastPerf.weight, name)} × {lastPerf.reps}<span className="ml-0.5">{repsUnit(lastPerf)}</span> — {new Date(lastPerf.date + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' })}
                </p>
              )}
              {sets.map((s, i) => (
                <div key={i} className="pj-set">
                  <span className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">Série {i + 1}</span>
                    {s.failed && <span className="text-[10px] font-bold text-destructive bg-destructive/15 px-1.5 py-0.5 rounded-full">Raté</span>}
                  </span>
                  <b className={s.failed ? 'text-muted-foreground' : 'text-foreground'} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatWeightDisplay(s.weight, name)} × {s.reps}<span className="text-[10px] text-muted-foreground ml-0.5 font-normal">{repsUnit(s)}</span>
                  </b>
                </div>
              ))}
              {prog && (
                <div className="flex items-center gap-1.5 mt-2.5">
                  {prog.e1rmDiff > 0 ? <TrendingUp size={13} className="text-success" /> : prog.e1rmDiff < 0 ? <TrendingDown size={13} className="text-destructive" /> : <Minus size={13} className="text-muted-foreground" />}
                  <span className={`text-xs font-semibold ${prog.e1rmPct > 0 ? 'text-success' : prog.e1rmPct < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                    {prog.e1rmPct !== 0 ? `${prog.e1rmPct > 0 ? '+' : ''}${prog.e1rmPct}% vs séance précédente` : 'Identique à la séance précédente'}
                  </span>
                </div>
              )}
            </div>
          );
        };

        return renderBlocks.map(block => {
          if (block.kind === 'solo') {
            return <div key={block.entry[0]} className="pj-exo">{renderExerciseCard(block.entry)}</div>;
          }
          return (
            <div key={`${block.a[0]}+${block.b[0]}`} className="pj-exo space-y-3" style={{ border: '1px solid hsl(var(--primary) / 0.4)' }}>
              <span className="text-[10px] font-bold text-primary tracking-wider">SUPERSET</span>
              {renderExerciseCard(block.a)}
              <div className="h-px bg-primary/20" />
              {renderExerciseCard(block.b)}
            </div>
          );
        });
      })()}

      {(feelingText || session.notes) && <div className="pj-sec">Pour finir</div>}
      {feelingText && (
        <div className="pj-info">
          <span className="text-muted-foreground">Forme</span>
          <div className="text-right">
            <b className={isWeakSession(session) ? 'text-warning' : 'text-foreground'}>{feelingText.split(' · ')[0]}</b>
            {feelingText.includes(' · ') && <div className="text-xs text-muted-foreground mt-0.5">{feelingText.split(' · ').slice(1).join(' · ')}</div>}
          </div>
        </div>
      )}
      {session.notes && <div className="pj-note"><p className="text-xs text-muted-foreground mb-1">Notes</p>{session.notes}</div>}

      <button onClick={enterEditMode} className="pj-btn pj-blue" aria-label="Modifier la séance"><Pencil size={18} /> Modifier</button>
      {onAddAnother && (
        <button onClick={onAddAnother} className="pj-btn btn-neon">Ajouter une autre séance ce jour</button>
      )}
      {onDelete && (
        <button onClick={() => setShowConfirm(true)} className="pj-danger" title="Supprimer la séance">Supprimer la séance</button>
      )}
    </SwipeBackScreen>
    {editLayer}
    </>
  );
};

export default SessionDetailView;
