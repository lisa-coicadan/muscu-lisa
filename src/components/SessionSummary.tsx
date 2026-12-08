import { useState, useMemo } from 'react';
import { repsUnit } from '@/lib/timedExercise';
import { SessionLog, SetLog, WorkoutType, Gender, BodyWeightLog, EQUIPMENT_LABELS, ExerciseMethod } from '@/lib/types';
import { isBodyweightOptionalExercise, splitEquipmentVariant, resolveSetVariant, formatWeightDisplay } from '@/lib/exerciseNormalize';
import { computeSessionTonnage, resolveBodyWeightAtDate, computeBodyweightAdjustedE1RM, bestSuccessfulSet } from '@/lib/tonnage';
import { comparisonKey } from '@/lib/statsPage';
import { buildSetMethodResolver } from '@/lib/setMethod';
import { sessionsBefore } from '@/lib/sessionOrder';
import { STANDARD_MOVEMENTS, LEVEL_ORDER, LevelKey, getFranceRecord, getRecordMessage, getLevel, getLevelMessage } from '@/lib/strengthStandards';
import { getClusterConfig } from '@/lib/cluster';
import { getEmomConfig } from '@/lib/emom';
import { ArrowLeft, ChevronRight, Share2, TrendingUp, TrendingDown, Minus, Trophy } from 'lucide-react';
import { formatLoad } from '@/lib/formatLoad';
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
}

const SessionSummary = ({ session, previousSessions = [], workoutTypes = [], gender, bodyWeightLogs = [], onSave, onBack, readOnly = false, simple = false }: SessionSummaryProps) => {
  const [duration, setDuration] = useState(session.duration || 0);
  const [mood, setMood] = useState<FeelingRecord>({ feeling: session.feeling, feelingReasons: session.feelingReasons });
  const [notes, setNotes] = useState(session.notes || '');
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

  // "Séries faites" counts logical rounds, not raw SetLog rows — an EMOM's whole per-
  // minute block is ONE round (its mini-reps aren't independent sets), and a Cluster
  // round is its configured mini-series bundled together, not each mini-series counted
  // on its own. Counting every EMOM minute / cluster mini-series as its own "série" wildly
  // overstated the total for these two methods. Tonnage is unaffected (already a sum).
  const logicalSetsCount = useMemo(() => {
    let count = 0;
    groupedExercises.forEach(([, exSets]) => {
      const method = methodOfSet(exSets[0]);
      if (method?.type === 'emom') {
        if (exSets.length > 0) count += 1;
        return;
      }
      if (method?.type === 'cluster') {
        const miniLen = getClusterConfig(method).miniSeries.length || 1;
        count += new Set(exSets.map(s => Math.floor((s.setNumber - 1) / miniLen))).size;
        return;
      }
      count += exSets.length;
    });
    return count;
  }, [groupedExercises, methodOfSet]);

  // A deload or PR-test session's tonnage isn't comparable to a normal session (deload
  // deliberately cuts load/volume, a PR test swaps working sets for a handful of near-max
  // singles) — excluded from the reference pool so a normal session is never silently
  // compared against one, and skipped as the "current" session's own comparison below.
  const isSpecialSession = !!session.isDeload || session.sets.some(s => s.isTestMax);
  const comparableSessions = useMemo(
    () => previousSessions.filter(s => !s.isDeload && !s.sets.some(x => x.isTestMax)),
    [previousSessions]
  );

  // Celles du même type qui précèdent la séance, la plus récente d'abord — une séance saisie
  // après coup ne se compare pas à une plus récente.
  const pastSameType = useMemo(
    () => sessionsBefore(comparableSessions.filter(s => s.workoutTypeId === session.workoutTypeId), session),
    [comparableSessions, session]
  );

  // Last session of same type (for volume comparison and per-exercise progression)
  const lastSameTypeSession = pastSameType[0] as SessionLog | undefined;

  const lastTotalVolume = useMemo(() => {
    if (!lastSameTypeSession) return 0;
    const bw = resolveBodyWeightAtDate(bodyWeightLogs, lastSameTypeSession.date);
    return computeSessionTonnage(lastSameTypeSession.sets, bw);
  }, [lastSameTypeSession, bodyWeightLogs]);

  const volumePct = lastTotalVolume > 0
    ? Math.round(((totalVolume - lastTotalVolume) / lastTotalVolume) * 100)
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
    return {
      avgTonnage: Math.round(avg),
      avgSampleSize: past.length,
      avgPct: avg > 0 ? Math.round(((totalVolume - avg) / avg) * 100) : null,
    };
  }, [pastSameType, totalVolume, bodyWeightLogs]);

  // Progression vs last session of same type
  const progressions = useMemo(() => {
    if (!lastSameTypeSession) return {};

    const result: Record<string, { weightDiff: number; repDiff: number; e1rmDiff: number }> = {};
    const lastBodyWeight = resolveBodyWeightAtDate(bodyWeightLogs, lastSameTypeSession.date);

    groupedExercises.forEach(([name, sets]) => {
      const bestSet = bestSuccessfulSet(sets, s => computeBodyweightAdjustedE1RM(s, sessionBodyWeight));
      const lastSets = lastSameTypeSession.sets.filter(s => !!bestSet && comparisonKey(s) === comparisonKey(bestSet) && s.completed && (s.weight > 0 || isBodyweightOptionalExercise(name)));
      const lastBest = bestSuccessfulSet(lastSets, s => computeBodyweightAdjustedE1RM(s, lastBodyWeight));
      if (!bestSet || !lastBest) return;

      result[name] = {
        weightDiff: Math.round((bestSet.weight - lastBest.weight) * 10) / 10,
        repDiff: bestSet.reps - lastBest.reps,
        e1rmDiff: Math.round((computeBodyweightAdjustedE1RM(bestSet, sessionBodyWeight) - computeBodyweightAdjustedE1RM(lastBest, lastBodyWeight)) * 10) / 10,
      };
    });
    return result;
  }, [lastSameTypeSession, groupedExercises, sessionBodyWeight, bodyWeightLogs]);

  // Level-up detection (amélioration uniquement) — for each of the 5 movements the
  // Record de France / niveau feature recognizes (src/lib/strengthStandards.ts), compare
  // the tier reached BEFORE this session (best e1RM across previousSessions) vs AFTER
  // (best e1RM including this session's new sets). Only the barbell/no-equipment variant
  // counts, same rule as the ExerciseHistory panel. Silently produces nothing if she
  // hasn't set her gender/bodyweight in Réglages yet.
  const latestBodyweight = useMemo(() => {
    if (bodyWeightLogs.length === 0) return null;
    return bodyWeightLogs.slice().sort((a, b) => b.date.localeCompare(a.date))[0].weight;
  }, [bodyWeightLogs]);

  const levelUps = useMemo(() => {
    if (!gender || !latestBodyweight) return [];
    const results: { movement: string; level: LevelKey; record: ReturnType<typeof getFranceRecord>; newPR: number }[] = [];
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

      results.push({ movement, level: levelAfter, record: getFranceRecord(gender, latestBodyweight, movement), newPR });
    });
    return results;
  }, [gender, latestBodyweight, session.sets, previousSessions, sessionBodyWeight, bodyWeightLogs]);

  const handleSave = () => {
    const rated = unrated.filter(u => ratings[u.id] !== undefined);
    onSave({
      ...session, ...mood, duration: duration || 60, notes,
      ...(rated.length > 0 && {
        exerciseDifficulty: { ...session.exerciseDifficulty, ...ratings },
        sets: session.sets.map(s => {
          const match = rated.find(u => u.top === s);
          return match ? { ...s, rpe: ratings[match.id] } : s;
        }),
      }),
    });
  };

  const handleShare = async () => {
    // Le partage donne la forme, jamais ses raisons (sommeil, douleur… restent privées).
    const form = describeFeeling({ feeling: mood.feeling, difficulty: simple ? undefined : session.difficulty });
    const text = `${session.workoutTypeName} — ${new Date(session.date + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'long', day: 'numeric', year: 'numeric' })}\n\n` +
      groupedExercises.map(([name, sets]) => {
        const best = bestSuccessfulSet(sets, s => computeBodyweightAdjustedE1RM(s, sessionBodyWeight));
        if (!best) return `${name}: ${sets.every(s => s.isWarmup) ? 'échauffement' : 'raté'}`;
        return `${name}: ${formatWeightDisplay(best.weight, name)} × ${best.reps} (1RM: ${computeBodyweightAdjustedE1RM(best, sessionBodyWeight)}kg)`;
      }).join('\n') +
      `\n\nDurée : ${duration || session.duration || 60} min` +
      (form ? ` | ${mood.feeling ? `Forme : ${form}` : form}` : '') +
      (notes ? `\n${notes}` : '');

    if (navigator.share) {
      try { await navigator.share({ text }); } catch { /* user cancelled the share sheet */ }
    } else {
      try { await navigator.clipboard.writeText(text); } catch { /* clipboard permission denied */ }
    }
  };

  const sessionDate = new Date(session.date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });

  return (
    <>
    <SwipeBackScreen
      className="px-4 pt-screen pb-24 animate-tab-fade"
      under="seance:recap"
      onClose={onBack}
      canClose={() => !isDirty}
      onBlocked={() => setConfirmLeave(true)}
    >
      <div className="flex items-center gap-3 mb-6">
        <button onClick={requestBack} className="text-muted-foreground touch-target p-1" aria-label="Retour à la séance">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <h1 className="text-xl font-bold text-foreground">
            {readOnly ? session.workoutTypeName : 'Séance terminée ! 🎉'}
          </h1>
          <p className="text-xs text-muted-foreground">{sessionDate}</p>
        </div>
        <button onClick={handleShare} className="touch-target p-2 text-primary">
          <Share2 size={18} />
        </button>
      </div>

      {!readOnly && !simple && levelUps.length > 0 && (
        <LevelUpSparks>
        <div className="glass-card record-card p-4 mb-6">
          <div className="flex items-center gap-1.5 mb-2">
            <Trophy size={16} className="text-primary" />
            <h3 className="text-sm font-bold text-success">Nouveau niveau !</h3>
          </div>
          <div className="space-y-2.5">
            {levelUps.map(({ movement, level, record, newPR }) => (
              <div key={movement}>
                <p className="text-sm text-foreground font-semibold">
                  {movement} — {getLevelMessage(level)}
                </p>
                {record && (
                  <p className="text-xs text-muted-foreground">
                    Catégorie {record.categoryLabel} : {getRecordMessage(record, newPR)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
        </LevelUpSparks>
      )}

      {/* Stats summary */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="glass-card p-3 text-center">
          <p className="text-2xl font-bold text-primary">{logicalSetsCount}</p>
          <p className="text-[10px] text-muted-foreground">Séries faites</p>
        </div>
        <div className="glass-card p-3 text-center">
          <p className="text-2xl font-bold text-foreground">{formatLoad(totalVolume)}</p>
          <p className="text-[10px] text-muted-foreground">Total kg</p>
        </div>
        <div className="glass-card p-3 text-center">
          <p className="text-2xl font-bold text-foreground">{readOnly ? (session.duration || '—') : duration}</p>
          <p className="text-[10px] text-muted-foreground">Minutes</p>
        </div>
      </div>

      {/* Deload/PR-test sessions skip the tonnage comparisons below entirely — the number
          means something different by design, comparing it would just be misleading. */}
      {isSpecialSession && (
        <div className="glass-card p-4 mb-6 flex items-center gap-3">
          <span className="text-xl shrink-0">{session.isDeload ? '↘' : '🎯'}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-muted-foreground">
              {session.isDeload ? 'Séance deload' : 'Séance avec test de PR'}
            </p>
            <p className="text-[10px] text-muted-foreground">Le volume n'est pas comparable à une séance normale.</p>
          </div>
        </div>
      )}

      {/* Total tonnage vs last session of same type */}
      {!isSpecialSession && volumePct !== null && (
        <div className="glass-card p-4 mb-6 flex items-center gap-3">
          {volumePct > 0 ? (
            <TrendingUp size={20} className="text-success shrink-0" />
          ) : volumePct < 0 ? (
            <TrendingDown size={20} className="text-destructive shrink-0" />
          ) : (
            <Minus size={20} className="text-muted-foreground shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-bold ${volumePct > 0 ? 'text-success' : volumePct < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
              {volumePct > 0 ? '+' : ''}{volumePct}% de volume
            </p>
            <p className="text-[10px] text-muted-foreground">
              vs dernière séance {session.workoutTypeName} ({formatLoad(lastTotalVolume)} kg)
            </p>
          </div>
        </div>
      )}

      {/* Total tonnage vs historical average of same type */}
      {!isSpecialSession && avgPct !== null && avgSampleSize > 0 && (
        <div className="glass-card p-4 mb-6 flex items-center gap-3">
          {avgPct > 0 ? (
            <TrendingUp size={20} className="text-success shrink-0" />
          ) : avgPct < 0 ? (
            <TrendingDown size={20} className="text-destructive shrink-0" />
          ) : (
            <Minus size={20} className="text-muted-foreground shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-bold ${avgPct > 0 ? 'text-success' : avgPct < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
              {avgPct > 0 ? '+' : ''}{avgPct}% vs moyenne
            </p>
            <p className="text-[10px] text-muted-foreground">
              Moyenne {session.workoutTypeName} : {formatLoad(avgTonnage)} kg sur {avgSampleSize} séance{avgSampleSize > 1 ? 's' : ''}
            </p>
          </div>
        </div>
      )}

      {/* Exercises with 1RM and progression */}
      {groupedExercises.length > 0 && (
        <div className="space-y-3 mb-6">
          {groupedExercises.map(([name, sets]) => {
            const best = bestSuccessfulSet(sets, s => computeBodyweightAdjustedE1RM(s, sessionBodyWeight));
            const e1rm = best ? computeBodyweightAdjustedE1RM(best, sessionBodyWeight) : 0;
            const prog = progressions[name];
            const method = methodOfSet(sets[0]);
            const hasMethod = !!method;
            const methodColorClass = method?.type === 'cluster' ? 'text-accent-purple' : method?.type === 'emom' ? 'text-accent-blue' : 'text-primary';

            return (
              <div key={name} className="glass-card p-4">
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-sm font-semibold text-foreground">{name}</h3>
                  {hasMethod && e1rm > 0 && (
                    <span className="text-xs text-foreground font-medium">1RM: {e1rm} kg</span>
                  )}
                </div>
                {method && (
                  <p className={`text-[10px] font-medium mb-1.5 ${methodColorClass}`}>{methodDetailLabel(method)}</p>
                )}
                <div className="space-y-1.5 mb-2">
                  {sets.map((s, i) => (
                    <div key={i} className="flex items-center justify-between bg-secondary rounded-lg px-3 py-2">
                      <span className="flex items-center gap-1.5">
                        <span className="text-xs text-muted-foreground">Série {i + 1}</span>
                        {s.failed && <span className="text-[9px] text-destructive bg-destructive/10 px-1.5 py-0.5 rounded-full">Raté</span>}
                      </span>
                      <span className={`text-sm font-mono ${s.failed ? 'text-muted-foreground' : 'text-foreground'}`}>{formatWeightDisplay(s.weight, name)} × {s.reps}<span className="text-[10px] text-muted-foreground ml-0.5">{repsUnit(s)}</span></span>
                    </div>
                  ))}
                </div>
                {prog && (
                  <div className="flex items-center gap-2 mt-2">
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
                      {prog.weightDiff === 0 && prog.repDiff === 0 && 'Identique à la dernière fois'}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!readOnly && (
        <>
          {/* Duration */}
          <div className="glass-card p-4 mb-4">
            <label className="text-xs text-muted-foreground mb-1.5 block">Durée (minutes)</label>
            <input
              type="number"
              value={duration || ''}
              onChange={e => setDuration(e.target.value === '' ? 0 : parseInt(e.target.value))}
              className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none font-mono text-center text-lg"
            />
          </div>

          {!simple && unrated.length > 0 && (
            <div className="glass-card p-4 mb-4">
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

          <div className="glass-card p-4 mb-4">
            <FeelingPicker value={mood} onChange={setMood} />
          </div>

          {/* Notes */}
          <div className="glass-card p-4 mb-6">
            <label className="text-xs text-muted-foreground mb-1.5 block">Notes</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Comment s'est passée la séance ?"
              className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none resize-none min-h-[80px]"
            />
          </div>

          <button
            onClick={handleSave}
            className="w-full btn-neon font-semibold py-4 rounded-2xl touch-target text-lg flex items-center justify-center gap-2 transition-transform active:scale-95"
          >
            Enregistrer la séance <ChevronRight size={20} />
          </button>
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
