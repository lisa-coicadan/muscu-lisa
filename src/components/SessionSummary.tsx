import SessionBody from '@/components/SessionBody';
import { isFreeSession } from '@/lib/freeSession';
import { lastTimeFor, sameExercise, sessionRef } from '@/lib/freeHistory';
import { friendsEnabled } from '@/lib/friendsLaunch';
import SkippedWork from './SkippedWork';
import SessionCardioLines from './SessionCardioLines';
import { includedCardio } from '@/lib/sessionCardio';
import { formatSessionDuration } from '@/lib/cardio';
import { useState, useMemo } from 'react';
import { formatRepsOrTime, repsUnit } from '@/lib/timedExercise';
import { pairSupersets, supersetRows } from '@/lib/superset';
import { SupersetSeries, SupersetTitle, type NamedSets } from './SupersetRecap';
import { SessionLog, SetLog, WorkoutType, Gender, BodyWeightLog, EQUIPMENT_LABELS, ExerciseMethod } from '@/lib/types';
import { isBodyweightOptionalExercise, otherMachineLabel, splitEquipmentVariant, resolveSetVariant, formatWeightDisplay } from '@/lib/exerciseNormalize';
import { computeSessionTonnage, latestBodyWeightLog, resolveBodyWeightAtDate, computeBodyweightAdjustedE1RM, bestSuccessfulSet } from '@/lib/tonnage';
import { fairPair } from '@/lib/otherMachine';
import { comparisonKey } from '@/lib/statsPage';
import { buildSetMethodResolver } from '@/lib/setMethod';
import { sessionsBefore } from '@/lib/sessionOrder';
import { STANDARD_MOVEMENTS, LEVEL_ORDER, LevelKey, getLevel, LEVEL_LABELS } from '@/lib/strengthStandards';
import { getClusterConfig } from '@/lib/cluster';
import { countSeries, sessionMethodOf } from '@/lib/seriesCount';
import { getEmomConfig } from '@/lib/emom';
import { ArrowLeft, ChevronRight, Share2, TrendingUp, TrendingDown, Minus, Trophy, Plus } from 'lucide-react';
import { formatLoad } from '@/lib/formatLoad';
import { useSessionShare } from '@/hooks/useSessionShare';
import LevelUpSparks from './LevelUpSparks';
import EffortPicker from './EffortPicker';
import { topSet } from '@/lib/effort';
import SwipeBackScreen from './SwipeBackScreen';
import FeelingPicker from './FeelingPicker';
import { describeFeeling, FeelingRecord } from '@/lib/feeling';
import LeaveConfirmDialog from './LeaveConfirmDialog';

// One-line summary of what a method's config actually means for this session — 531's
// week/cycle (the one piece of state that actually advances between sessions), Cluster's
// round×mini-series shape, EMOM's duration/pace — so the recap says more than just "1RM".
function methodDetailLabel(method: ExerciseMethod): string {
  if (method.type === '531') return `5/3/1 — semaine ${method.currentWeek}/4, cycle ${method.currentCycle}`;
  if (method.type === 'cluster') {
    const { numSeries, miniSeries } = getClusterConfig(method);
    return `Cluster — ${numSeries} séries de ${miniSeries.length} mini-séries`;
  }
  const { durationMinutes, repsPerMinute, percentage } = getEmomConfig(method);
  return `EMOM — ${durationMinutes} min, ${repsPerMinute} reps/min @ ${Math.round(percentage * 100)}% TM`;
}

interface SessionSummaryProps {
  session: SessionLog;
  previousSessions?: SessionLog[];
  workoutTypes?: WorkoutType[];
  gender?: Gender;
  bodyWeightLogs?: BodyWeightLog[];
  onSave: (session: SessionLog) => void;
  onBack: () => void;
  readOnly?: boolean;
  // Mode Simple : pas de note d'effort par exercice ; le ressenti reste (voir src/lib/experienceMode.ts).
  simple?: boolean;
  /** Séries par muscle de cette séance, pour le petit corps. */
  muscles?: Partial<Record<string, number>>;
}

const ComparisonPill = ({ pct, label, detail }: { pct: number; label: string; detail: string }) => (
  <div className={`min-w-0 flex-1 rounded-full border px-2 py-2 ${
    pct > 0 ? 'border-success/35 bg-success/10' : pct < 0 ? 'border-destructive/35 bg-destructive/10' : 'border-border bg-secondary'
  }`}>
    <p className={`text-xl font-bold leading-tight ${pct > 0 ? 'text-success' : pct < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
      {pct > 0 ? '+' : ''}{pct}%
    </p>
    <p className="text-[11px] text-foreground">{label}</p>
    <p className="truncate text-[10px] text-muted-foreground">{detail}</p>
  </div>
);

// Séance libre : l'exercice face à sa dernière fois, dans n'importe quelle séance.
const FreeComparison = ({ sets, progress, earlier, workoutTypes }: {
  sets: SetLog[]; progress?: { weightDiff: number; repDiff: number; e1rmDiff: number }; earlier: SessionLog[]; workoutTypes: WorkoutType[];
}) => {
  if (sets.some(s => s.otherMachine)) return null;
  const last = lastTimeFor(earlier, sets.find(s => !s.isWarmup) ?? sets[0], workoutTypes);
  if (!last) return <span className="block text-xs font-medium text-accent-blue">Première fois</span>;
  const signed = (n: number, unit: string) => (n ? `${n > 0 ? '+' : '−'}${String(Math.abs(n)).replace('.', ',')} ${unit}` : '');
  const change = progress && [signed(progress.weightDiff, 'kg'), signed(progress.repDiff, Math.abs(progress.repDiff) > 1 ? 'reps' : 'rep')].filter(Boolean).join(' ');
  const tone = !progress || !progress.e1rmDiff ? 'text-muted-foreground' : progress.e1rmDiff > 0 ? 'text-success' : 'text-destructive';
  // Au temps ou sans charge : rien à calculer, on rappelle seulement quand c'était.
  const text = change ? `${change} vs ${sessionRef(last)}` : progress ? `Comme le ${sessionRef(last)}` : `Dernière fois : ${sessionRef(last)}`;
  return <span className={`block text-xs font-medium ${tone}`}>{text}</span>;
};

const SessionSummary = ({ session, previousSessions = [], workoutTypes = [], gender, bodyWeightLogs = [], onSave, onBack, readOnly = false, simple = false, muscles }: SessionSummaryProps) => {
  const shareSession = useSessionShare();
  const [duration, setDuration] = useState(session.duration || 0);
  const [mood, setMood] = useState<FeelingRecord>({ feeling: session.feeling, feelingReasons: session.feelingReasons });
  const [notes, setNotes] = useState(session.notes || '');
  // Partage entre amis : essayé sur la version « Muscu DEV » seulement.
  const sharing = friendsEnabled();
  const [caption, setCaption] = useState(session.friendCaption || '');
  // Rattrapage : les exercices faits mais restés sans note pendant la séance.
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const unrated = useMemo(() => [...new Set(session.sets.map(s => s.exerciseId))].flatMap(id => {
    if (session.exerciseDifficulty?.[id] !== undefined) return [];
    const top = topSet(session.sets.filter(s => s.exerciseId === id));
    return top ? [{ id, top }] : [];
  }), [session.sets, session.exerciseDifficulty]);
  // Revenir en arrière oublie ce qui a été modifié ici : on demande d'abord.
  const isDirty = !readOnly && (
    duration !== (session.duration || 0) || notes !== (session.notes || '')
    || caption !== (session.friendCaption || '')
    || mood.feeling !== session.feeling || String(mood.feelingReasons) !== String(session.feelingReasons)
    || Object.keys(ratings).length > 0
  );
  const [confirmLeave, setConfirmLeave] = useState(false);
  const requestBack = () => { if (isDirty) setConfirmLeave(true); else onBack(); };

  const completedSets = session.sets.filter(s => s.completed);
  const sessionBodyWeight = useMemo(
    () => resolveBodyWeightAtDate(bodyWeightLogs, session.date),
    [bodyWeightLogs, session.date]
  );
  // Warm-up sets stay in completedSets (grouped/displayed like any other) but don't
  // count toward tonnage — a warm-up ramp isn't real training volume.
  const totalVolume = computeSessionTonnage(session.sets, sessionBodyWeight);

  // 1RM is only a meaningful headline number for exercises actively following a
  // structured method (5/3/1, Cluster, EMOM) — for everything else, volume (already
  // compared above vs last session / vs average) is the metric that matters. The method
  // follows the exercise that was done, not its name (see setMethod.ts); the whole method
  // is returned so its week/cycle/config can be shown too.
  const methodOfSet = useMemo(() => buildSetMethodResolver(workoutTypes), [workoutTypes]);

  // Group completed sets by exercise
  const groupedExercises = useMemo(() => {
    const map: Record<string, typeof completedSets> = {};
    completedSets.forEach(s => {
      if (!map[s.exerciseName]) map[s.exerciseName] = [];
      map[s.exerciseName].push(s);
    });
    return Object.entries(map);
  }, [completedSets]);

  // Même règle que partout ailleurs (seriesCount.ts) : un EMOM compte pour 1 série, un Cluster
  // compte ses séries et non ses mini-séries.
  const countOf = sessionMethodOf(workoutTypes, session.methodSettings);
  const logicalSetsCount = countSeries(session.sets, countOf);

  // A deload or PR-test session's tonnage isn't comparable to a normal session (deload
  // deliberately cuts load/volume, a PR test swaps working sets for a handful of near-max
  // singles) — excluded from the reference pool so a normal session is never silently
  // compared against one, and skipped as the "current" session's own comparison below.
  const free = isFreeSession(session);
  const isSpecialSession = !!session.isDeload || session.sets.some(s => s.isTestMax);
  const comparableSessions = useMemo(
    () => previousSessions.filter(s => !s.isDeload && !s.sets.some(x => x.isTestMax)),
    [previousSessions]
  );

  // Celles du même type qui précèdent la séance, la plus récente d'abord — une séance saisie
  // après coup ne se compare pas à une plus récente.
  const pastSameType = useMemo(
    // Une séance libre ne se compare pas à une autre : seulement exercice par exercice, plus bas.
    () => free ? [] : sessionsBefore(comparableSessions.filter(s => s.workoutTypeId === session.workoutTypeId), session),
    [comparableSessions, session, free]
  );

  // Last session of same type (for volume comparison and per-exercise progression)
  const lastSameTypeSession = pastSameType[0] as SessionLog | undefined;

  // Un exercice fait sur une autre machine que d'habitude ne fausse pas l'écart de tonnage.
  const fairVolumePct = (last: SessionLog): number | null => {
    const [now, then] = fairPair(session.sets, last.sets);
    const before = computeSessionTonnage(then, resolveBodyWeightAtDate(bodyWeightLogs, last.date));
    return before > 0 ? Math.round(((computeSessionTonnage(now, sessionBodyWeight) - before) / before) * 100) : null;
  };

  const lastTotalVolume = useMemo(() => {
    if (!lastSameTypeSession) return 0;
    const bw = resolveBodyWeightAtDate(bodyWeightLogs, lastSameTypeSession.date);
    return computeSessionTonnage(lastSameTypeSession.sets, bw);
  }, [lastSameTypeSession, bodyWeightLogs]);

  const volumePct = lastTotalVolume > 0
    ? fairVolumePct(lastSameTypeSession!)
    : null;

  // Historical average tonnage across ALL past sessions of the same type (excluding this one),
  // so a big session that beats one bad previous session doesn't feel like a real breakthrough
  // if it's still below her long-term average.
  const { avgTonnage, avgSampleSize, avgPct } = useMemo(() => {
    const past = pastSameType;
    if (past.length === 0) return { avgTonnage: 0, avgSampleSize: 0, avgPct: null as number | null };
    const total = past.reduce((acc, s) => {
      const bw = resolveBodyWeightAtDate(bodyWeightLogs, s.date);
      return acc + computeSessionTonnage(s.sets, bw);
    }, 0);
    const avg = total / past.length;
    // Chaque séance passée comparée à celle-ci sans les exercices mis à part dans l'une des deux.
    const fair = past.map(s => {
      const [now, then] = fairPair(session.sets, s.sets);
      return { now: computeSessionTonnage(now, sessionBodyWeight), then: computeSessionTonnage(then, resolveBodyWeightAtDate(bodyWeightLogs, s.date)) };
    });
    const fairNow = fair.reduce((acc, f) => acc + f.now, 0);
    const fairPast = fair.reduce((acc, f) => acc + f.then, 0);
    return {
      avgTonnage: Math.round(avg),
      avgSampleSize: past.length,
      avgPct: fairPast > 0 ? Math.round(((fairNow - fairPast) / fairPast) * 100) : null,
    };
  }, [pastSameType, session.sets, sessionBodyWeight, bodyWeightLogs]);

  // Progression vs last session of same type
  const progressions = useMemo(() => {
    if (!lastSameTypeSession && !free) return {};
    const earlier = free ? sessionsBefore(previousSessions, session) : [];

    const result: Record<string, { weightDiff: number; repDiff: number; e1rmDiff: number }> = {};

    groupedExercises.forEach(([name, sets]) => {
      const bestSet = bestSuccessfulSet(sets, s => computeBodyweightAdjustedE1RM(s, sessionBodyWeight));
      const reference = free ? bestSet && lastTimeFor(earlier, bestSet, workoutTypes) : lastSameTypeSession;
      if (!reference || bestSet?.otherMachine) return;
      const lastBodyWeight = resolveBodyWeightAtDate(bodyWeightLogs, reference.date);
      const lastSets = reference.sets.filter(s => !!bestSet && (free ? sameExercise(s, bestSet) : comparisonKey(s) === comparisonKey(bestSet)) && s.completed && (s.weight > 0 || isBodyweightOptionalExercise(name)));
      const lastBest = bestSuccessfulSet(lastSets, s => computeBodyweightAdjustedE1RM(s, lastBodyWeight));
      if (!bestSet || !lastBest) return;

      result[name] = {
        weightDiff: Math.round((bestSet.weight - lastBest.weight) * 10) / 10,
        repDiff: bestSet.reps - lastBest.reps,
        e1rmDiff: Math.round((computeBodyweightAdjustedE1RM(bestSet, sessionBodyWeight) - computeBodyweightAdjustedE1RM(lastBest, lastBodyWeight)) * 10) / 10,
      };
    });
    return result;
  }, [free, previousSessions, workoutTypes, session, lastSameTypeSession, groupedExercises, sessionBodyWeight, bodyWeightLogs]);

  // Level-up detection (amélioration uniquement) — for each of the 5 movements the
  // Record de France / niveau feature recognizes (src/lib/strengthStandards.ts), compare
  // the tier reached BEFORE this session (best e1RM across previousSessions) vs AFTER
  // (best e1RM including this session's new sets). Only the barbell/no-equipment variant
  // counts, same rule as the ExerciseHistory panel. Silently produces nothing if she
  // hasn't set her gender/bodyweight in Réglages yet.
  const latestBodyweight = useMemo(() => {
    if (bodyWeightLogs.length === 0) return null;
    return latestBodyWeightLog(bodyWeightLogs)!.weight;
  }, [bodyWeightLogs]);

  const levelUps = useMemo(() => {
    if (!gender || !latestBodyweight) return [];
    const results: { movement: string; level: LevelKey }[] = [];
    STANDARD_MOVEMENTS.forEach(movement => {
      // Barbell (or untagged, which defaults to barbell) only, same rule as the
      // ExerciseHistory panel — reads the structured equipment/unilateral tag
      // (resolveSetVariant), not just whether the exercise NAME happens to contain an
      // equipment word, so a set tagged "Haltères" via the in-session chips doesn't get
      // miscounted as a barbell PR just because its name is still "Développé couché".
      const qualifies = (s: SetLog) => {
        // Une tentative ratée reste « completed » mais n'est jamais une performance.
        if (!s.completed || s.failed || s.isWarmup || s.timed || splitEquipmentVariant(s.exerciseName).base !== movement) return false;
        const variant = resolveSetVariant(s);
        if (variant.unilateral) return false;
        if (variant.equipmentLabel !== null && variant.equipmentLabel !== EQUIPMENT_LABELS.barre) return false;
        return s.weight > 0 || isBodyweightOptionalExercise(s.exerciseName);
      };

      const newSets = session.sets.filter(qualifies);
      if (newSets.length === 0) return;
      const newPR = Math.max(...newSets.map(s => computeBodyweightAdjustedE1RM(s, sessionBodyWeight)));

      // Each past set needs the bodyweight AT ITS OWN session date, not a single shared
      // value — computeBodyweightAdjustedE1RM is a no-op for non-bodyweight-optional
      // movements, so this stays correct for Squat/DC/SDT too.
      const prevSets = previousSessions.flatMap(s => {
        const bw = resolveBodyWeightAtDate(bodyWeightLogs, s.date);
        return s.sets.filter(qualifies).map(set => computeBodyweightAdjustedE1RM(set, bw));
      });
      const previousPR = prevSets.length > 0 ? Math.max(...prevSets) : -Infinity;
      if (newPR <= previousPR) return;

      const levelBefore = prevSets.length > 0 ? getLevel(gender, movement, previousPR / latestBodyweight) : null;
      const levelAfter = getLevel(gender, movement, newPR / latestBodyweight);
      if (!levelAfter) return;
      const beforeIdx = levelBefore ? LEVEL_ORDER.indexOf(levelBefore) : -1;
      if (LEVEL_ORDER.indexOf(levelAfter) <= beforeIdx) return;

      results.push({ movement, level: levelAfter });
    });
    return results;
  }, [gender, latestBodyweight, session.sets, previousSessions, sessionBodyWeight, bodyWeightLogs]);

  const freeEarlier = useMemo(() => (free ? sessionsBefore(previousSessions, session) : []), [free, previousSessions, session]);

  const [openExercises, setOpenExercises] = useState<string[]>([]);

  const handleSave = () => {
    const rated = unrated.filter(u => ratings[u.id] !== undefined);
    onSave({
      ...session, ...mood, duration: duration || 60, notes,
      ...(sharing && { friendCaption: caption.trim() || undefined }),
      ...(rated.length > 0 && {
        exerciseDifficulty: { ...session.exerciseDifficulty, ...ratings },
        sets: session.sets.map(s => {
          const match = rated.find(u => u.top === s);
          return match ? { ...s, rpe: ratings[match.id] } : s;
        }),
      }),
    });
  };

  // Même image que depuis une séance enregistrée. Ni la forme, ni les notes n'y figurent.
  const handleShare = () => shareSession({
    session: { ...session, duration: duration || 60 },
    sessions: previousSessions, workoutTypes, bodyWeightLogs, simple,
  });

  const sessionDate = new Date(session.date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });

  const progressBadge = (prog?: (typeof progressions)[string]) => prog && (
    <span className="flex shrink-0 items-center gap-1">
      {prog.e1rmDiff > 0 ? (
        <TrendingUp size={12} className="text-success" />
      ) : prog.e1rmDiff < 0 ? (
        <TrendingDown size={12} className="text-destructive" />
      ) : (
        <Minus size={12} className="text-muted-foreground" />
      )}
      <span className={`text-xs font-medium ${
        prog.e1rmDiff > 0 ? 'text-success' : prog.e1rmDiff < 0 ? 'text-destructive' : 'text-muted-foreground'
      }`}>
        {prog.weightDiff !== 0 && `${prog.weightDiff > 0 ? '+' : ''}${prog.weightDiff}kg`}
        {prog.repDiff !== 0 && ` ${prog.repDiff > 0 ? '+' : ''}${prog.repDiff} rep${Math.abs(prog.repDiff) > 1 ? 's' : ''}`}
        {prog.weightDiff === 0 && prog.repDiff === 0 && 'Identique'}
      </span>
    </span>
  );

  /** Superset : une seule ligne de la liste, avec la meilleure série de chaque exercice et une ligne par tour une fois ouverte. */
  const renderSuperset = (a: NamedSets, b: NamedSets) => {
    const key = `${a[0]}+${b[0]}`;
    const open = openExercises.includes(key);
    const rounds = supersetRows(a[1], b[1]).filter(row => row.label.startsWith('Série')).length;
    return (
      <div key={key}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpenExercises(prev => open ? prev.filter(n => n !== key) : [...prev, key])}
          className="flex min-h-[60px] w-full items-center gap-2 px-4 py-2.5 text-left active:bg-secondary/60"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground"><SupersetTitle names={[a[0], b[0]]} /></span>
            <span className="block text-xs text-muted-foreground">Superset · {rounds} série{rounds > 1 ? 's' : ''}</span>
            {[a, b].map(([name, sets]) => {
              const best = bestSuccessfulSet(sets, s => computeBodyweightAdjustedE1RM(s, sessionBodyWeight));
              return (
                <span key={name} className="mt-0.5 block">
                  <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    {best ? `${formatRepsOrTime(best)} × ${formatWeightDisplay(best.weight, name)}` : '–'}{sets[0].otherMachine && ` · ${otherMachineLabel(sets[0])}`}
                    {!free && progressBadge(progressions[name])}
                  </span>
                  {free && <FreeComparison sets={sets} progress={progressions[name]} earlier={freeEarlier} workoutTypes={workoutTypes} />}
                </span>
              );
            })}
          </span>
          <ChevronRight size={16} className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
        <div className={`space-y-1.5 px-4 pb-3 ${open ? '' : 'hidden'}`}>
          <SupersetSeries a={a} b={b} rowClass="flex items-center justify-between bg-secondary rounded-lg px-3 py-2" valueClass="text-sm font-mono" />
        </div>
      </div>
    );
  };

  return (
    <>
    <SwipeBackScreen
      className="px-4 pt-screen pb-44 animate-tab-fade"
      under="seance:recap"
      onClose={onBack}
      canClose={() => !isDirty}
      onBlocked={() => setConfirmLeave(true)}
    >
      <div className="flex items-center justify-between mb-2">
        <button onClick={requestBack} className="touch-target flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground" aria-label="Retour à la séance">
          <ArrowLeft size={20} />
        </button>
        <button onClick={handleShare} className="touch-target flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary" aria-label="Partager">
          <Share2 size={18} />
        </button>
      </div>

      <header className="mb-4 text-center">
        <h1 className="text-[28px] font-bold leading-tight text-foreground">
          {readOnly ? session.workoutTypeName : 'Bravo, c’est fait 🎉'}
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">{readOnly ? sessionDate : `${session.workoutTypeName} · ${sessionDate}`}</p>
        <p className="mt-5 text-[64px] font-bold leading-none tracking-tight text-foreground">{formatLoad(totalVolume)}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          kg soulevés · {logicalSetsCount} série{logicalSetsCount > 1 ? 's' : ''} · <span className="whitespace-nowrap">{formatSessionDuration(readOnly ? session.duration : duration)}</span>
        </p>
        {session.cardio && <p className="mt-1 text-sm text-accent-blue">{includedCardio(session.cardio, readOnly ? session.duration : duration)}</p>}

        {/* Deload/PR-test sessions skip the tonnage comparisons entirely — the number means
            something different by design, comparing it would just be misleading. */}
        {isSpecialSession ? (
          <p className="mt-4 text-xs text-muted-foreground">
            {session.isDeload ? 'Séance deload' : 'Séance avec test de PR'} : le volume n'est pas comparable à une séance normale.
          </p>
        ) : (volumePct !== null || avgPct !== null) && (
          <div className="mt-4 flex justify-center gap-2.5">
            {volumePct !== null && (
              <ComparisonPill pct={volumePct} label="vs dernière" detail={`${formatLoad(lastTotalVolume)} kg`} />
            )}
            {avgPct !== null && avgSampleSize > 0 && (
              <ComparisonPill pct={avgPct} label="vs moyenne" detail={`${formatLoad(avgTonnage)} kg · ${avgSampleSize} séance${avgSampleSize > 1 ? 's' : ''}`} />
            )}
          </div>
        )}
        <SessionBody muscles={muscles} female={gender === 'F'} />
      </header>

      {!readOnly && !simple && levelUps.length > 0 && (
        <LevelUpSparks>
        <div className="glass-card record-card p-4 mb-6">
          <div className="flex items-center gap-1.5 mb-2">
            <Trophy size={16} className="text-primary" />
            <h3 className="text-sm font-bold text-success">Nouveau niveau !</h3>
          </div>
          <div className="space-y-3">
            {levelUps.map(({ movement, level }) => (
              <div key={movement}>
                <p className="text-sm text-foreground">{movement}</p>
                <p className="text-2xl font-bold leading-tight text-foreground">Niveau {LEVEL_LABELS[level].name.toLowerCase()}</p>
              </div>
            ))}
          </div>
        </div>
        </LevelUpSparks>
      )}

      {/* Exercises with 1RM and progression */}
      {groupedExercises.length > 0 && (
        <>
        <h2 className="mb-2 px-1 text-base font-bold text-foreground">Exercices</h2>
        <div className="glass-card mb-6 divide-y divide-border/70">
          {pairSupersets(groupedExercises).map(block => {
            if (block.length === 2) return renderSuperset(block[0], block[1]);
            const [name, sets] = block[0];
            const best = bestSuccessfulSet(sets, s => computeBodyweightAdjustedE1RM(s, sessionBodyWeight));
            const e1rm = best ? computeBodyweightAdjustedE1RM(best, sessionBodyWeight) : 0;
            const prog = progressions[name];
            const method = methodOfSet(sets[0]);
            const hasMethod = !!method;
            const methodColorClass = 'text-primary';

            const open = openExercises.includes(name);
            const seriesCount = countSeries(session.sets, countOf, s => s.completed && s.exerciseName === name);

            return (
              <div key={name}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenExercises(prev => open ? prev.filter(n => n !== name) : [...prev, name])}
                  className="flex min-h-[60px] w-full items-center gap-2 px-4 py-2.5 text-left active:bg-secondary/60"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">{name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {best ? `${best.reps} × ${formatWeightDisplay(best.weight, name)} · ` : ''}{seriesCount} série{seriesCount > 1 ? 's' : ''}
                      {sets[0].otherMachine && ` · ${otherMachineLabel(sets[0])}`}
                    </span>
                    {free && <FreeComparison sets={sets} progress={prog} earlier={freeEarlier} workoutTypes={workoutTypes} />}
                    {method && (
                      <span className={`block text-[11px] font-medium ${methodColorClass}`}>
                        {methodDetailLabel(method)}{hasMethod && e1rm > 0 ? ` · 1RM: ${e1rm} kg` : ''}
                      </span>
                    )}
                  </span>
                {!free && progressBadge(prog)}
                  <ChevronRight size={16} className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`} />
                </button>
                <div className={`px-4 pb-1 ${open ? '' : 'hidden'}`}>
                <div className="space-y-1.5 mb-2">
                  {sets.map((s, i) => (
                    <div key={i} className="flex items-center justify-between bg-secondary rounded-lg px-3 py-2">
                      <span className="flex items-center gap-1.5">
                        <span className="text-xs text-muted-foreground">Série {i + 1}</span>
                        {s.failed && <span className="text-[9px] text-destructive bg-destructive/10 px-1.5 py-0.5 rounded-full">Raté</span>}
                      </span>
                      <span className={`text-sm font-mono ${s.failed ? 'text-muted-foreground' : 'text-foreground'}`}>{s.reps}<span className="text-[10px] text-muted-foreground ml-0.5">{repsUnit(s)}</span> × {formatWeightDisplay(s.weight, name)}</span>
                    </div>
                  ))}
                </div>
                </div>
              </div>
            );
          })}
        </div>
        </>
      )}

      {session.cardio && (
        <>
          <h2 className="mb-2 px-1 text-base font-bold text-foreground">Cardio</h2>
          <div className="glass-card mb-6 p-4"><SessionCardioLines list={session.cardio} earlier={sessionsBefore(previousSessions, session)} /></div>
        </>
      )}

      <SkippedWork session={session} />

      {!readOnly && (
        <>
          {sharing && (
            <>
              <div className="mb-3 rounded-[22px] border border-accent-blue/30 bg-accent-blue/5 p-4">
                <label htmlFor="summary-caption" className="mb-2 block text-lg font-semibold text-foreground">Légende pour les amis</label>
                <textarea id="summary-caption" value={caption} rows={3} maxLength={300} onChange={e => setCaption(e.target.value)}
                  placeholder="Raconte ta séance à tes potes" className="w-full resize-none rounded-[14px] bg-secondary px-3.5 py-3 text-base text-foreground outline-none" />
              </div>
              <div className="mb-4 rounded-[22px] border border-border p-4">
                <label htmlFor="summary-notes" className="mb-2 block text-[13px] font-semibold text-muted-foreground">Ma note · pour moi seulement</label>
                <textarea id="summary-notes" value={notes} rows={1} onChange={e => setNotes(e.target.value)}
                  className="min-h-[48px] w-full resize-none rounded-[14px] bg-secondary px-3.5 py-3 text-base text-muted-foreground outline-none" />
              </div>
            </>
          )}
          <h2 className="mb-2 px-1 text-base font-bold text-foreground">Pour finir</h2>
          <div className="glass-card divide-y divide-border/70">
            <div className="p-4">
              <FeelingPicker value={mood} onChange={setMood} />
            </div>

            {!simple && unrated.length > 0 && (
              <div className="p-4">
                <p className="text-xs text-muted-foreground">
                  {unrated.length} exercice{unrated.length > 1 ? 's' : ''} sans note (facultatif)
                </p>
                {unrated.map(u => (
                  <EffortPicker
                    key={u.id}
                    showName
                    exerciseName={u.top.exerciseName}
                    top={u.top}
                    value={ratings[u.id]}
                    onPick={value => setRatings(prev => ({ ...prev, [u.id]: value }))}
                  />
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 p-4">
              <label htmlFor="summary-duration" className="text-sm text-foreground">Durée (minutes)</label>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Une minute de moins" onClick={() => setDuration(d => Math.max(1, (d || 0) - 1))} className="touch-target flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95">
                  <Minus size={18} />
                </button>
                <input
                  id="summary-duration"
                  type="number"
                  inputMode="numeric"
                  value={duration || ''}
                  onChange={e => setDuration(e.target.value === '' ? 0 : parseInt(e.target.value))}
                  className="h-11 w-16 rounded-xl bg-secondary text-center font-mono text-lg text-foreground outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button type="button" aria-label="Une minute de plus" onClick={() => setDuration(d => (d || 0) + 1)} className="touch-target flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95">
                  <Plus size={18} />
                </button>
              </div>
            </div>

            {/* Notes */}
            {!sharing && (
              <div className="p-4">
                <label htmlFor="summary-notes" className="mb-1.5 block text-xs text-muted-foreground">Notes</label>
                <textarea
                  id="summary-notes"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Comment s'est passée la séance ?"
                  className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none resize-none min-h-[80px]"
                />
              </div>
            )}
          </div>
        </>
      )}

      {readOnly && describeFeeling(simple ? { ...session, difficulty: undefined } : session) && (
        <div className="glass-card p-4 mb-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">Forme</span>
            <span className="text-right text-sm font-bold text-foreground">{describeFeeling(simple ? { ...session, difficulty: undefined } : session)}</span>
          </div>
        </div>
      )}

      {readOnly && session.notes && (
        <div className="glass-card p-4 mb-4">
          <p className="text-xs text-muted-foreground mb-1">Notes</p>
          <p className="text-sm text-foreground">{session.notes}</p>
        </div>
      )}
    </SwipeBackScreen>
    {/* Toujours sous le pouce, juste au-dessus de la barre d'onglets. */}
    {!readOnly && (
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-40 bg-gradient-to-t from-background from-60% to-transparent px-4 pb-3 pt-6">
        <button
          onClick={handleSave}
          className="mx-auto flex w-full max-w-lg items-center justify-center gap-2 btn-neon font-semibold py-4 rounded-full touch-target text-lg transition-transform active:scale-95"
        >
          Enregistrer la séance <ChevronRight size={20} />
        </button>
      </div>
    )}
    {confirmLeave && (
      <LeaveConfirmDialog
        description="La durée, la forme et les notes modifiées ici seront perdus. Tes séries restent dans la séance."
        onLeave={() => { setConfirmLeave(false); onBack(); }}
        onCancel={() => setConfirmLeave(false)}
      />
    )}
    </>
  );
};

export default SessionSummary;
