import { useEffect, useMemo, useState } from 'react';
import { AppData, ExerciseEquipment, EQUIPMENT_LABELS, SetLog, SessionLog } from '@/lib/types';
import { splitEquipmentVariant, isBodyweightOptionalExercise, resolveSetVariant, formatWeightDisplay, formatWeightDisplayFor } from '@/lib/exerciseNormalize';
import { STANDARD_MOVEMENTS, StandardMovement, FORCE_ELIGIBLE_MOVEMENTS, ForceEligibleMovement, getFranceRecord, getRecordMessage, getLevel, getLevelMessage, isForceFocusExercise, LEVEL_LABELS } from '@/lib/strengthStandards';
import { computeBodyweightAdjustedE1RM, computeEffectiveLoadAtOneRep, resolveBodyWeightAtDate, trueOneRepMaxDisplayWeight } from '@/lib/tonnage';
import { ArrowLeft, Trophy, Dumbbell, Plus, Repeat } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import RangeButtons, { RangeFilter, rangeCutoffDate } from './RangeButtons';
import { parseDecimalInput } from '@/lib/decimalInput';
import { buildSetMethodResolver } from '@/lib/setMethod';
import SignedWeightInput from './SignedWeightInput';
import SwipeBackScreen from './SwipeBackScreen';
import ProgramCard from './ProgramCard';
import FeelingLine from './FeelingLine';
import { isWeakSession } from '@/lib/feeling';
import { clampRpe, formatRpe, RPE_FLOOR } from '@/lib/effort';
import { summarizePrograms } from '@/lib/programSummary';
import { getActiveDeload } from '@/lib/deload';
import { isSimpleMode } from '@/lib/experienceMode';
import { ScreenId } from '@/lib/screenMemory';

// Fait ressortir en vert (le progrès) le niveau atteint ; le record de France lui-même
// reste en blanc, et ce qu'il reste à soulever n'est pas souligné.
const HIGHLIGHTS = new RegExp(`(top [\\d-]+%|\\d+(?:\\.\\d+)? kg|dépassé le record de France|${Object.values(LEVEL_LABELS).map(l => l.name).join('|')})`);
const highlight = (text: string) => {
  const gapFirst = text.startsWith('Plus que');
  return text.split(HIGHLIGHTS).map((part, i) => {
    if (i % 2 === 0) return part;
    // La première charge d'un « Plus que … » est l'écart : laissée telle quelle.
    if (gapFirst && i === 1) return part;
    const green = !part.endsWith(' kg');
    return <strong key={i} className={`font-semibold ${green ? 'text-success' : 'text-foreground'}`}>{part}</strong>;
  });
};

interface ExerciseHistoryProps {
  exerciseName: string;
  data: AppData;
  onUpdateData: (partial: Partial<AppData>) => void;
  onClose: () => void;
  /** Page sur laquelle on revient, montrée dessous quand on glisse pour fermer. */
  under?: ScreenId;
  // The session currently being logged in WorkoutTab hasn't been saved into data.sessions
  // yet (only happens at end-of-session), so without this, opening a "Historique" mid-
  // session from a live exercise silently hid every set validated earlier in that very
  // session. Passed only when opened from an active session; a set logged here can't be
  // retroactively edited via the date-list's unilatéral/équipement editor (nothing in
  // data.sessions to patch yet) — see LIVE_SESSION_ID below.
  liveSession?: { date: string; sets: SetLog[]; exerciseDifficulty?: Record<string, number> };
  /** Semaines 5/3/1 choisies dans la séance en cours, pour situer le programme. */
  sessionWeeks?: Record<string, number>;
}

// Marks history entries that come from the in-progress session (liveSession) rather than
// a saved one, so the date-list knows not to offer the retroactive equipment/unilatéral
// editor for them (there's no session in data.sessions yet to patch).
const LIVE_SESSION_ID = '__live__';

interface HistoryEntry {
  date: string;
  weight: number;
  reps: number;
  // Estimated 1RM via computeBodyweightAdjustedE1RM — for bodyweight-driven exercises
  // (tractions/dips/muscle-up/pompes) this is Epley applied to the TRUE total load
  // (bodyweight*fraction + weight) with the bodyweight contribution subtracted back out,
  // expressed as a delta from bodyweight (0 = a strict bodyweight rep, negative =
  // net-assisted) — the same "kg ajoutés" axis as the France-record/niveau thresholds
  // (src/lib/strengthStandards.ts), just computed correctly instead of running Epley
  // directly on the raw delta. Identical to plain calculate1RM for every other exercise.
  e1rm: number;
  exerciseId: string;
  // Per-exercise RPE logged live during that session (WorkoutTab), not the session-wide
  // `difficulty` — absent when she didn't rate this exercise that day.
  difficulty?: number;
  // Identifies the exact SetLog this entry came from, so the retroactive
  // unilatéral/équipement editor below can patch precisely that set (and only it) without
  // touching any other session. setIndex is this set's position in session.sets.
  sessionId: string;
  setIndex: number;
  equipment?: ExerciseEquipment;
  unilateral?: boolean;
  // Badges so a warm-up rep, a drop-set stage, a method-driven set or a superset partner
  // don't read as an indistinguishable "normal" working set in this list. Warm-up sets
  // are still shown here (badged) but excluded from the Record/graph/PR computations
  // below — see the `.filter(h => !h.isWarmup)` call sites.
  isWarmup?: boolean;
  // Tentative ratée : visible dans la liste (badge « Raté »), jamais un record ni un point
  // de courbe — même règle que StatsTab.
  failed?: boolean;
  dropSetStage?: number;
  methodType?: '531' | 'cluster' | 'emom';
  supersetGroupId?: string;
}

interface VariantGroup {
  label: string | null; // null = no equipment specified ("Sans précision")
  history: HistoryEntry[];
}

type DotProps = { cx: number; cy: number; index: number; payload: {
  date: number; value: number | null; weight: number; reps: number;
} };

const chartStyle = { fontSize: 10, fill: 'hsl(240 12% 72%)' };
const tooltipStyle = {
  background: 'hsl(240 16% 12%)',
  border: '1px solid hsl(189 94% 55% / 0.35)',
  borderRadius: 10,
  fontSize: 12,
  boxShadow: '0 0 24px -8px hsl(189 94% 55% / 0.35)',
};

// Colors for CombinedVariantChart's overlaid lines — index 0 (magenta) is reserved for
// the default/barbell variant, matching the single-variant chart's existing line color
// (below) so the most common case stays visually consistent. The rest cycle if there are
// ever more than 5 variants for one movement (rare in practice).
const VARIANT_PALETTE = [
  'hsl(322 100% 60%)', // --primary
  'hsl(189 94% 55%)',  // --accent-blue
  'hsl(262 83% 66%)',  // --accent-purple
  'hsl(145 85% 50%)',  // --success
  'hsl(38 92% 52%)',   // --warning
];

// Deterministic label -> color: the default/barbell variant always gets the reserved
// magenta, everything else is sorted alphabetically (not by array/insertion order, which
// could vary run to run) so a given variant's color stays stable across renders.
function assignVariantColors(labels: (string | null)[]): Map<string, string> {
  const keyOf = (l: string | null) => l ?? 'Sans précision';
  const isDefault = (l: string | null) => l === null || l === EQUIPMENT_LABELS.barre;
  const map = new Map<string, string>();
  const defaultLabel = labels.find(isDefault);
  if (defaultLabel !== undefined) map.set(keyOf(defaultLabel), VARIANT_PALETTE[0]);
  const others = [...new Set(labels.filter(l => !isDefault(l)).map(keyOf))].sort((a, b) => a.localeCompare(b, 'fr'));
  others.forEach((key, i) => map.set(key, VARIANT_PALETTE[(i + 1) % VARIANT_PALETTE.length]));
  return map;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Multi-series tooltip for CombinedVariantChart. Each <Line> below has its OWN sparse
// `data` array on a shared numeric x-axis, so recharts finds the nearest point on EACH
// line to the cursor independently — even if that point is actually months away (e.g.
// barbell logged since January, haltères only since July: hovering near a June barbell
// point would still surface some July haltères point, falsely implying both were logged
// around the same date). Filter to only the entries actually close in time to what's
// under the cursor.
const CombinedTooltip = (bodyweightOptional: boolean) => ({ active, payload }: {
  active?: boolean;
  payload?: { payload: DotProps['payload'] | { date: number; difficulty?: number }; name?: string; color?: string }[];
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const anchor = payload[0].payload.date;
  const visible = payload.filter(p => Math.abs(p.payload.date - anchor) < DAY_MS);
  return (
    <div style={{ ...tooltipStyle, padding: '8px 10px' }}>
      <div style={{ color: 'hsl(0 0% 95%)', marginBottom: 2 }}>
        {new Date(anchor).toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' })}
      </div>
      {visible.map((p, i) => {
        // The RPE line's own sparse series only ever carries `difficulty` (no
        // weight/reps/value) — rendered as its own line instead of forcing it through the
        // weight×reps format the equipment-variant series use.
        if (p.name === 'RPE') {
          const difficulty = (p.payload as { difficulty?: number }).difficulty;
          return difficulty === undefined ? null : (
            <div key="rpe" style={{ color: p.color }}>
              <span style={{ fontWeight: 600 }}>RPE</span> — {formatRpe(difficulty)}/10
            </div>
          );
        }
        const dp = p.payload as DotProps['payload'];
        return (
          <div key={`${p.name}-${i}`} style={{ color: p.color }}>
            <span style={{ fontWeight: 600 }}>{p.name}</span> — {formatWeightDisplayFor(dp.weight, bodyweightOptional)} × {dp.reps} (1RM {dp.value} kg)
          </div>
        );
      })}
    </div>
  );
};

const ExerciseHistory = ({ exerciseName, data, onUpdateData, onClose, liveSession, sessionWeeks, under }: ExerciseHistoryProps) => {
  const simple = isSimpleMode(data);
  // Group by base exercise (equipment-agnostic) so e.g. "Développé couché", "Développé
  // couché haltères" and "Développé couché machine" all show up under one screen — but
  // each equipment variant keeps its own PR/history, since their loads aren't comparable.
  const base = useMemo(() => splitEquipmentVariant(exerciseName).base, [exerciseName]);
  // Tractions/dips are meaningfully loggable at 0kg (bodyweight) or negative (assisted) —
  // everywhere else, weight <= 0 just means "not filled in", so it stays excluded.
  const bodyweightOptional = useMemo(() => isBodyweightOptionalExercise(exerciseName), [exerciseName]);
  // Étiquette de méthode de chaque série (voir setMethod.ts) — les methodOverrides de
  // WorkoutTab n'y apparaissent pas, seulement la méthode configurée sur le modèle.
  const methodOfSet = useMemo(() => buildSetMethodResolver(data.workoutTypes), [data.workoutTypes]);

  const programs = summarizePrograms(data.workoutTypes, base, {
    weekByExerciseId: sessionWeeks,
    deloadTypeIds: getActiveDeload(data)?.pendingWorkoutTypeIds,
  });

  const variantGroups = useMemo(() => {
    const groups = new Map<string, VariantGroup>();
    const pushFromSession = (session: { id: string; date: string; exerciseDifficulty?: Record<string, number> }, sourceSets: SetLog[], sessionBodyWeight: number | null) => {
      sourceSets.forEach((s, setIndex) => {
        if (!(s.completed && (s.weight > 0 || bodyweightOptional))) return;
        if (splitEquipmentVariant(s.exerciseName).base !== base) return;
        // Structured fields (equipment/unilateral) drive grouping when present, falling
        // back to parsing the name's text for sets logged before those fields existed —
        // see resolveSetVariant. Unilatéral is now its own axis, composed with equipment
        // into one label (e.g. "aux haltères · unilatéral").
        const variant = resolveSetVariant(s);
        const labelParts = [variant.equipmentLabel, variant.unilateral ? 'unilatéral' : null].filter((p): p is string => !!p);
        const label = labelParts.length > 0 ? labelParts.join(' · ') : null;
        const key = label ?? '__default__';
        if (!groups.has(key)) groups.set(key, { label, history: [] });
        groups.get(key)!.history.push({
          date: session.date,
          weight: s.weight,
          reps: s.reps,
          e1rm: computeBodyweightAdjustedE1RM(s, sessionBodyWeight),
          exerciseId: s.exerciseId,
          difficulty: session.exerciseDifficulty?.[s.exerciseId],
          sessionId: session.id,
          setIndex,
          isWarmup: s.isWarmup,
          failed: s.failed,
          dropSetStage: s.dropSetStage,
          methodType: methodOfSet(s)?.type,
          supersetGroupId: s.supersetGroupId,
          equipment: s.equipment,
          unilateral: s.unilateral,
        });
      });
    };
    data.sessions
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach(session => {
        pushFromSession(session, session.sets, resolveBodyWeightAtDate(data.bodyWeightLogs, session.date));
      });
    // The in-progress session isn't in data.sessions yet — folded in last so it lands at
    // (or near) the end of each variant's chronological history, same as a just-saved one.
    if (liveSession) {
      pushFromSession(
        { id: LIVE_SESSION_ID, date: liveSession.date, exerciseDifficulty: liveSession.exerciseDifficulty },
        liveSession.sets,
        resolveBodyWeightAtDate(data.bodyWeightLogs, liveSession.date)
      );
    }
    return [...groups.values()];
  }, [data.sessions, data.bodyWeightLogs, base, bodyweightOptional, methodOfSet, liveSession]);

  // The headline "Record" number alone doesn't say what weight×reps produced it — she has
  // to go dig through the list below to find it. Keep the actual best set alongside it.
  // Warm-up sets are excluded from the record itself (a ramp-up rep shouldn't out-PR a
  // genuine top set) even though they still show up, badged, in the raw list below.
  const overallPRSet = useMemo(() => {
    const all = variantGroups.flatMap(g => g.history).filter(h => !h.isWarmup && !h.failed);
    return all.length > 0 ? all.reduce((best, h) => (h.e1rm > best.e1rm ? h : best), all[0]) : null;
  }, [variantGroups]);
  const overallPR = overallPRSet?.e1rm ?? 0;

  const showSubGroups = variantGroups.length > 1;

  // Record de France / niveau-percentile only make sense for the barbell variant
  // (machine/poulie/haltères/élastique loads aren't comparable to the standards, which
  // assume free weights or a weighted belt) — pool BOTH a set with no equipment tag at
  // all (defaults to barbell) AND one explicitly tagged "Barre", so tagging a set barre
  // after the fact doesn't silently drop it out of the comparison. Excludes "unilatéral"
  // (bilateral is what the standards are calibrated against) even when untagged/barbell.
  const isStandardMovement = STANDARD_MOVEMENTS.includes(base as StandardMovement);
  // Vrai 1RM tracking is offered more broadly (see FORCE_ELIGIBLE_MOVEMENTS) — Muscle up
  // gets the same testing/PR feature set as the 5 record-tracked lifts, just without the
  // France-record/niveau panel above (isStandardMovement stays strict for that).
  // Also requires the "force" training focus (or a method) on at least one matching
  // exercise, same gate as the in-session "Tester un 1RM" ramp — previously this only
  // checked the name, so manual entry was offered even when the ramp button wasn't,
  // which read as inconsistent (why can I log a 1RM by hand but not test one?).
  const isForceFocusForBase = useMemo(
    () => data.workoutTypes.some(t => t.exercises.some(e => splitEquipmentVariant(e.name).base === base && isForceFocusExercise(e))),
    [data.workoutTypes, base]
  );
  const isForceEligible = FORCE_ELIGIBLE_MOVEMENTS.includes(base as ForceEligibleMovement) && isForceFocusForBase;
  const defaultVariantGroups = useMemo(
    () => variantGroups.filter(g => g.label === null || g.label === EQUIPMENT_LABELS.barre),
    [variantGroups]
  );
  const defaultVariantPR = useMemo(() => {
    const history = defaultVariantGroups.flatMap(g => g.history).filter(h => !h.isWarmup && !h.failed);
    if (history.length === 0) return 0;
    return Math.max(...history.map(h => h.e1rm));
  }, [defaultVariantGroups]);
  const latestBodyweight = useMemo(() => {
    const logs = data.bodyWeightLogs || [];
    if (logs.length === 0) return null;
    return logs.slice().sort((a, b) => b.date.localeCompare(a.date))[0].weight;
  }, [data.bodyWeightLogs]);

  // Tested (not estimated) 1RM history for this movement — see TrueOneRepMax in types.ts.
  // Independent of the Force/Hypertrophie toggle (that only gates the live-session "1RM ?"
  // shortcut) — manually logging a real test is always available for these 5 lifts.
  const trueOneRepMaxHistory = useMemo(() => {
    return (data.trueOneRepMaxes || [])
      .filter(t => t.exerciseName === base)
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.trueOneRepMaxes, base]);
  const latestTrueOneRM = trueOneRepMaxHistory[0];
  // TrueOneRepMax.weight is always stored as an absolute total load (bodyweight-adjusted
  // at entry time via computeEffectiveLoadAtOneRep, see types.ts) — never a delta, unlike
  // every OTHER weight in the app for these exercises. Converting it back to a delta here
  // (subtracting the bodyweight contribution AT THAT TEST'S OWN DATE) keeps the headline
  // and the "écart vs 1RM estimé" on the same "pdc ±X kg" axis as defaultVariantPR and
  // everywhere else — comparing the raw absolute value against a delta was the bug.
  const latestTrueOneRMDisplayWeight = latestTrueOneRM
    ? trueOneRepMaxDisplayWeight(latestTrueOneRM, data.bodyWeightLogs)
    : 0;

  const [showAddTrueOneRM, setShowAddTrueOneRM] = useState(false);
  const [addTrueOneRMDraft, setAddTrueOneRMDraft] = useState({ date: new Date().toISOString().split('T')[0], weight: '' });

  // Retroactive unilatéral/équipement edit for a specific PAST set — patches only that one
  // SetLog (identified by sessionId + its position in session.sets), never the exercise
  // template or any other session.
  const updateSetVariant = (sessionId: string, setIndexes: number[], patch: { equipment?: ExerciseEquipment; unilateral?: boolean }) => {
    const sessions = data.sessions.map(s => {
      if (s.id !== sessionId) return s;
      return { ...s, sets: s.sets.map((set, i) => setIndexes.includes(i) ? { ...set, ...patch } : set) };
    });
    onUpdateData({ sessions });
  };

  return (
    <>
    <SwipeBackScreen className="px-4 pt-screen pb-24 animate-tab-fade" onClose={onClose} under={under}>
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onClose} className="text-muted-foreground touch-target p-1">
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-xl font-bold text-foreground">{base}</h1>
          {overallPR > 0 && overallPRSet && (
            <p className="text-xs text-success font-medium">
              Record : {overallPR} kg (1RM est.) — {formatWeightDisplay(overallPRSet.weight, base)} × {overallPRSet.reps}
            </p>
          )}
        </div>
      </div>

      {!simple && programs.map(program => <ProgramCard key={program.key} program={program} base={base} />)}

      {!simple && isStandardMovement && defaultVariantPR > 0 && (
        <div className="glass-card p-4 mb-4">
          <div className="flex items-center gap-1.5 mb-2">
            <Trophy size={14} className="text-success" />
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Niveau & record de France</h3>
          </div>
          {!data.gender || !latestBodyweight ? (
            <p className="text-xs text-muted-foreground">
              Renseigne ton sexe et ton poids dans Réglages pour voir ton niveau et ta comparaison au record de France.
            </p>
          ) : (() => {
            const movement = base as StandardMovement;
            const ratio = defaultVariantPR / latestBodyweight;
            const level = getLevel(data.gender, movement, ratio);
            const record = getFranceRecord(data.gender, latestBodyweight, movement);
            return (
              <div className="space-y-1.5">
                {level && (
                  <p className="text-sm text-foreground font-semibold">{highlight(getLevelMessage(level))}</p>
                )}
                {record && (
                  <p className="text-[10px] text-muted-foreground">
                    Catégorie de poids : <span className="text-foreground/80 font-medium">{record.categoryLabel}</span>
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {record ? highlight(getRecordMessage(record, defaultVariantPR)) : 'Pas de record de France référencé pour ta catégorie de poids sur cet exercice.'}
                </p>
                <p className="text-[10px] text-muted-foreground/70">
                  Basé sur ton 1RM estimé (<strong className="text-xs font-semibold text-success">{defaultVariantPR} kg</strong>) et ton dernier poids enregistré ({latestBodyweight} kg).
                </p>
              </div>
            );
          })()}
        </div>
      )}

      {!simple && isForceEligible && (
        <div className="glass-card p-4 mb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <Dumbbell size={14} className="text-warning" />
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Vrai 1RM (testé)</h3>
            </div>
            <button
              onClick={() => { setAddTrueOneRMDraft({ date: new Date().toISOString().split('T')[0], weight: '' }); setShowAddTrueOneRM(true); }}
              className="touch-target p-1 text-warning"
              aria-label="Ajouter un vrai 1RM"
            >
              <Plus size={16} />
            </button>
          </div>
          {latestTrueOneRM ? (
            <div className="space-y-1">
              <p className="text-sm text-foreground font-semibold">
                {formatWeightDisplayFor(latestTrueOneRMDisplayWeight, bodyweightOptional)}{' '}
                <span className="text-xs text-muted-foreground font-normal">
                  — {new Date(latestTrueOneRM.date + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                </span>
              </p>
              {defaultVariantPR > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  1RM estimé : {defaultVariantPR} kg ({latestTrueOneRMDisplayWeight >= defaultVariantPR ? '+' : ''}
                  {Math.round((latestTrueOneRMDisplayWeight - defaultVariantPR) * 10) / 10} kg d'écart)
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Aucun vrai 1RM enregistré — valide une série à 1 rep en séance (mode Force dans Réglages) ou ajoute-le ici.
            </p>
          )}
        </div>
      )}

      {variantGroups.length > 0 && (
        <CombinedVariantChart groups={variantGroups} bodyweightOptional={bodyweightOptional} hideRpe={simple} />
      )}

      {variantGroups.length === 0 ? (
        <div className="glass-card p-8 text-center">
          <p className="text-muted-foreground">Pas encore d'historique pour cet exercice.</p>
        </div>
      ) : (
        <>
          {variantGroups.map(group => (
            <VariantSection key={group.label ?? '__default__'} group={group} showHeader={showSubGroups} bodyweightOptional={bodyweightOptional} />
          ))}
          <HistoryList
            entries={variantGroups.flatMap(g => g.history)}
            sessions={data.sessions}
            bodyweightOptional={bodyweightOptional}
            onUpdateSetVariant={updateSetVariant}
          />
        </>
      )}
    </SwipeBackScreen>

    {showAddTrueOneRM && (
      <div
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6 animate-fade-in"
        onClick={() => setShowAddTrueOneRM(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-true-1rm-title"
          className="glass-card p-6 max-w-sm w-full"
          onClick={e => e.stopPropagation()}
        >
          <h3 id="add-true-1rm-title" className="text-sm font-bold text-foreground mb-1">Ajouter un vrai 1RM — {base}</h3>
          <p className="text-[11px] text-muted-foreground mb-4">
            {bodyweightOptional
              ? 'Poids ajouté (0 = poids de corps, négatif = assisté), comme en séance — pas le total.'
              : 'Charge totale soulevée pour cette unique répétition.'}
          </p>
          <div className="space-y-3 mb-4">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Date</label>
              <input
                type="date"
                value={addTrueOneRMDraft.date}
                onChange={e => setAddTrueOneRMDraft({ ...addTrueOneRMDraft, date: e.target.value })}
                className="w-full bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Poids (kg)</label>
              <SignedWeightInput
                value={addTrueOneRMDraft.weight}
                onChange={weight => setAddTrueOneRMDraft({ ...addTrueOneRMDraft, weight })}
                signed={isBodyweightOptionalExercise(base)}
              />
            </div>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowAddTrueOneRM(false)}
              className="flex-1 bg-secondary text-secondary-foreground font-medium py-2.5 rounded-xl text-sm touch-target"
            >
              Annuler
            </button>
            <button
              disabled={parseDecimalInput(addTrueOneRMDraft.weight, { allowNegative: true }) === null}
              onClick={() => {
                const enteredWeight = parseDecimalInput(addTrueOneRMDraft.weight, { allowNegative: true });
                if (enteredWeight === null) return;
                const bodyWeight = resolveBodyWeightAtDate(data.bodyWeightLogs, addTrueOneRMDraft.date);
                const effectiveLoad = computeEffectiveLoadAtOneRep({ weight: enteredWeight, exerciseName: base }, bodyWeight);
                const entry = { id: `true1rm-${Date.now()}`, date: addTrueOneRMDraft.date, exerciseName: base, weight: effectiveLoad };
                onUpdateData({ trueOneRepMaxes: [...(data.trueOneRepMaxes || []), entry] });
                setShowAddTrueOneRM(false);
              }}
              className="flex-1 btn-neon font-medium py-2.5 rounded-xl text-sm touch-target disabled:opacity-40"
            >
              Enregistrer
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};

interface CombinedVariantChartProps {
  groups: VariantGroup[];
  bodyweightOptional: boolean;
  // Mode Simple : pas de courbe ni d'axe RPE.
  hideRpe?: boolean;
}

// The ONE chart for this exercise: every equipment variant's e1RM progression overlaid
// (one line per variant, so it's possible to see at a glance whether e.g. barbell and
// dumbbell strength move together) plus RPE on its own secondary scale — RPE is a single
// session-wide value, not equipment-specific, so it's one line regardless of how many
// variants are shown. Never renormalizes/converts kg between variants — raw values on a
// shared axis, even if that makes a lighter variant look visually "flat" near the bottom;
// that's expected, not a bug (see CLAUDE.md: equipment loads are never comparable).
const CombinedVariantChart = ({ groups, bodyweightOptional, hideRpe = false }: CombinedVariantChartProps) => {
  const [range, setRange] = useState<RangeFilter>('3m');
  const colorMap = useMemo(() => assignVariantColors(groups.map(g => g.label)), [groups]);

  // Each <Line> below gets its own `data` array (recharts supports per-Line data,
  // overriding the parent <LineChart>'s) rather than merging every variant's dates onto
  // one shared array — avoids interpolating/guessing values for dates a given variant
  // was never actually logged on.
  const series = useMemo(() => {
    const cutoff = rangeCutoffDate(range);
    return groups
      .map(g => {
        const key = g.label ?? 'Sans précision';
        const byDate: Record<string, HistoryEntry> = {};
        g.history.forEach(h => {
          if (cutoff && new Date(h.date + 'T00:00:00') < cutoff) return;
          if (h.failed) return;
          if (!byDate[h.date] || h.e1rm > byDate[h.date].e1rm) byDate[h.date] = h;
        });
        const data = Object.values(byDate)
          .map(h => ({
            date: new Date(h.date + 'T00:00:00').getTime(), value: h.e1rm, weight: h.weight, reps: h.reps,
          }))
          .sort((a, b) => a.date - b.date);
        return { key, data, color: colorMap.get(key) ?? VARIANT_PALETTE[0] };
      })
      .filter(s => s.data.length > 0); // drop variants the range filter emptied out, from both chart and legend
  }, [groups, range, colorMap]);

  // RPE is logged once per session for this exercise (WorkoutTab's per-exercise rating),
  // the same regardless of which equipment variant was used that day — a single line
  // pooling every variant's history, unlike the per-variant e1RM lines above.
  const rpeSeries = useMemo(() => {
    const cutoff = rangeCutoffDate(range);
    const byDate: Record<string, number> = {};
    groups.forEach(g => g.history.forEach(h => {
      if (h.difficulty === undefined) return;
      if (cutoff && new Date(h.date + 'T00:00:00') < cutoff) return;
      byDate[h.date] = h.difficulty;
    }));
    return Object.entries(byDate)
      .map(([date, difficulty]) => ({ date: new Date(date + 'T00:00:00').getTime(), difficulty: clampRpe(difficulty) }))
      .sort((a, b) => a.date - b.date);
  }, [groups, range]);

  const hasData = series.length > 0 || rpeSeries.length > 1;

  return (
    <div className="glass-card p-4 mb-4">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-semibold text-muted-foreground">
          {hideRpe ? '1RM estimé' : '1RM estimé & RPE'}{bodyweightOptional ? ' (1RM relatif au poids de corps)' : ''}
        </h4>
        <RangeButtons value={range} onChange={setRange} />
      </div>

      {hasData && (
        <div className="flex items-center gap-3 flex-wrap mb-3">
          {series.map(s => (
            <div key={s.key} className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: s.color, boxShadow: `0 0 6px ${s.color}` }} />
              <span className="text-[10px] text-muted-foreground">{s.key}</span>
            </div>
          ))}
          {!hideRpe && (
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'hsl(262 83% 66%)', boxShadow: '0 0 6px hsl(262 83% 66%)' }} />
              <span className="text-[10px] text-muted-foreground">RPE (/10)</span>
            </div>
          )}
        </div>
      )}

      {hasData ? (
        <ResponsiveContainer width="100%" height={160}>
          <LineChart>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 12% 20%)" />
            <XAxis
              dataKey="date"
              type="number"
              domain={['dataMin', 'dataMax']}
              scale="time"
              tickFormatter={(ts: number) => new Date(ts).toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' })}
              tick={chartStyle} axisLine={false} tickLine={false}
            />
            <YAxis
              yAxisId="e1rm"
              domain={bodyweightOptional ? [(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)] : undefined}
              tick={chartStyle} axisLine={false} tickLine={false} width={40}
            />
            {!hideRpe && <YAxis
              yAxisId="rpe"
              orientation="right"
              domain={[RPE_FLOOR, 10]}
              ticks={[6, 7, 8, 9, 10]}
              tickFormatter={formatRpe}
              tick={{ ...chartStyle, fill: 'hsl(262 83% 76%)' }} axisLine={false} tickLine={false} width={22}
            />}
            <Tooltip content={CombinedTooltip(bodyweightOptional)} />
            {bodyweightOptional && (
              <ReferenceLine yAxisId="e1rm" y={0} stroke="hsl(240 12% 45%)" strokeDasharray="4 4" strokeWidth={1}
                label={{ value: 'Poids de corps', position: 'insideBottomLeft', fill: 'hsl(240 12% 60%)', fontSize: 9 }} />
            )}
            {series.map(s => (
              <Line isAnimationActive={false}
                yAxisId="e1rm"
                key={s.key}
                type="monotone"
                data={s.data}
                dataKey="value"
                name={s.key}
                stroke={s.color}
                strokeWidth={2}
                dot={{ r: 2.5, fill: s.color, strokeWidth: 0 }}
              />
            ))}
            {!hideRpe && <Line isAnimationActive={false}
              yAxisId="rpe"
              type="monotone"
              data={rpeSeries}
              dataKey="difficulty"
              name="RPE"
              stroke="hsl(262 83% 66%)"
              strokeWidth={2}
              strokeDasharray="4 3"
              connectNulls
              dot={{ r: 2.5, fill: 'hsl(262 83% 66%)', strokeWidth: 0 }}
              legendType="none"
            />}
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="text-xs text-muted-foreground text-center py-6">Pas assez de données sur cette période</p>
      )}
    </div>
  );
};

interface VariantSectionProps {
  group: VariantGroup;
  showHeader: boolean;
  bodyweightOptional: boolean;
}

// Header-only now (record badge per equipment variant) — the chart used to live here too,
// duplicating CombinedVariantChart above (once per variant, on top of the one overview
// chart) with its own separate "1RM & RPE" combo chart. Consolidated into a single chart
// per her explicit request: the equipment-variant overview above is now the only graph.
const VariantSection = ({ group, showHeader, bodyweightOptional }: VariantSectionProps) => {
  const nonWarmupHistory = useMemo(() => group.history.filter(h => !h.isWarmup && !h.failed), [group.history]);
  const prSet = nonWarmupHistory.length > 0
    ? nonWarmupHistory.reduce((best, h) => (h.e1rm > best.e1rm ? h : best), nonWarmupHistory[0])
    : null;
  const pr = prSet?.e1rm ?? 0;

  if (!showHeader) return null;

  return (
    <div className="flex items-center justify-between mb-2 px-1">
      <h3 className="text-sm font-semibold text-foreground">{group.label ?? 'Sans précision'}</h3>
      {pr > 0 && prSet && (
        <span className="text-xs text-success font-medium">Record : {pr} kg — {formatWeightDisplayFor(prSet.weight, bodyweightOptional)} × {prSet.reps}</span>
      )}
    </div>
  );
};

interface HistoryListProps {
  entries: HistoryEntry[];
  /** Pour rappeler la forme du jour à côté de la date. */
  sessions: SessionLog[];
  bodyweightOptional: boolean;
  onUpdateSetVariant: (sessionId: string, setIndexes: number[], patch: { equipment?: ExerciseEquipment; unilateral?: boolean }) => void;
}

// One unified, most-recent-first list across every equipment variant of this movement —
// used to be split into a separate block per variant (barre, then haltères, then...),
// which read as "sorted by equipment" even though within each block it was already
// date-sorted. Équipement/unilatéral now shows as a badge per date instead, so the list
// itself stays purely chronological. The charts above stay split by variant on purpose
// (e1RM isn't comparable across equipment — see exerciseNormalize.ts), only this raw log
// is merged.
const HistoryList = ({ entries, sessions, bodyweightOptional, onUpdateSetVariant }: HistoryListProps) => {
  const [editingDate, setEditingDate] = useState<string | null>(null);

  const groupedByDate = useMemo(() => {
    const map: Record<string, HistoryEntry[]> = {};
    entries.forEach(h => {
      if (!map[h.date]) map[h.date] = [];
      map[h.date].push(h);
    });
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
  }, [entries]);

  return (
    <div className="space-y-3">
      {groupedByDate.map(([date, sets]) => {
        const isEditing = editingDate === date;
        const representative = sets[0];
        // A live (in-progress, unsaved) session has nothing in data.sessions yet to patch —
        // she can still fix équipement/unilatéral live in WorkoutTab itself while it's open.
        const isLive = sets.every(s => s.sessionId === LIVE_SESSION_ID);
        // A date normally maps to one session for this exercise — grouped defensively by
        // sessionId anyway (rare same-day double session) so the patch never touches sets
        // it wasn't shown for.
        const patchAllSets = (patch: { equipment?: ExerciseEquipment; unilateral?: boolean }) => {
          const bySession = new Map<string, number[]>();
          sets.forEach(s => {
            if (s.sessionId === LIVE_SESSION_ID) return;
            if (!bySession.has(s.sessionId)) bySession.set(s.sessionId, []);
            bySession.get(s.sessionId)!.push(s.setIndex);
          });
          bySession.forEach((setIndexes, sessionId) => onUpdateSetVariant(sessionId, setIndexes, patch));
        };
        // La forme n'est rappelée que si elle éclaire la perf : séance faible ou raison notée.
        const marked = sessions.filter(s => sets.some(set => set.sessionId === s.id) && (isWeakSession(s) || s.feelingReasons?.length));
        return (
          <div key={date} className="glass-card p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                {isLive
                  ? "Aujourd'hui (séance en cours)"
                  : new Date(date + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'short', month: 'long', day: 'numeric' })}
              </p>
              {!isLive && (
                <button
                  type="button"
                  onClick={() => setEditingDate(isEditing ? null : date)}
                  className="touch-target p-1 text-muted-foreground active:text-accent-blue"
                  aria-label="Modifier unilatéral / équipement pour cette séance"
                  aria-pressed={isEditing}
                  title="Unilatéral / équipement"
                >
                  <Repeat size={14} />
                </button>
              )}
            </div>
            {marked.map(s => <FeelingLine key={s.id} record={s} className="mb-2" />)}
            {isEditing ? (
              <div className="flex items-center gap-3 flex-wrap mb-2 bg-secondary/40 rounded-lg px-2.5 py-2">
                <label className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={!!representative.unilateral}
                    onChange={e => patchAllSets({ unilateral: e.target.checked ? true : undefined })}
                    className="w-3.5 h-3.5 accent-accent-blue"
                  />
                  <Repeat size={10} className="text-accent-blue" /> Unilatéral
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground">Équipement</span>
                  <select
                    value={representative.equipment ?? ''}
                    onChange={e => patchAllSets({ equipment: e.target.value === '' ? undefined : e.target.value as ExerciseEquipment })}
                    className="bg-secondary text-foreground text-[10px] rounded-md px-1.5 py-1 outline-none"
                    aria-label="Équipement utilisé ce jour-là"
                  >
                    <option value="">—</option>
                    {(Object.keys(EQUIPMENT_LABELS) as ExerciseEquipment[]).map(eq => (
                      <option key={eq} value={eq}>{EQUIPMENT_LABELS[eq]}</option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (representative.equipment || representative.unilateral) ? (
              <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                {representative.unilateral && (
                  <span className="text-[10px] text-accent-blue bg-accent-blue/10 px-2 py-0.5 rounded-full">Unilatéral</span>
                )}
                {representative.equipment && (
                  <span className="text-[10px] text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">{EQUIPMENT_LABELS[representative.equipment]}</span>
                )}
              </div>
            ) : null}
            <div className="space-y-1">
              {sets.map((s, i) => (
                <div key={i} className="bg-secondary rounded-lg px-3 py-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-foreground font-mono">{formatWeightDisplayFor(s.weight, bodyweightOptional)} × {s.reps}</span>
                    <span className="text-xs text-muted-foreground">1RM: {s.e1rm} kg</span>
                  </div>
                  {(s.isWarmup || s.failed || s.dropSetStage || s.methodType || s.supersetGroupId) && (
                    <div className="flex items-center gap-1 mt-1 flex-wrap">
                      {s.isWarmup && (
                        <span className="text-[9px] text-muted-foreground bg-background/60 px-1.5 py-0.5 rounded-full">Échauffement</span>
                      )}
                      {s.failed && (
                        <span className="text-[9px] text-destructive bg-destructive/10 px-1.5 py-0.5 rounded-full">Raté</span>
                      )}
                      {s.dropSetStage && (
                        <span className="text-[9px] text-accent-blue bg-accent-blue/10 px-1.5 py-0.5 rounded-full">Drop {s.dropSetStage}</span>
                      )}
                      {s.methodType && (
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${
                          // Lightened hsl, not the raw --accent-purple token: on this same
                          // 10%-tint background the raw color fails AA (4.49:1) — same fix
                          // as SetupWizard.tsx/WorkoutTab.tsx/SettingsPanel.tsx.
                          s.methodType === 'cluster' ? 'text-[hsl(262_83%_72%)] bg-accent-purple/10'
                          : s.methodType === 'emom' ? 'text-accent-blue bg-accent-blue/10'
                          : 'text-primary bg-primary/10'
                        }`}>
                          {s.methodType === 'cluster' ? 'Cluster' : s.methodType === 'emom' ? 'EMOM' : '5/3/1'}
                        </span>
                      )}
                      {s.supersetGroupId && (
                        <span className="text-[9px] text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">Superset</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ExerciseHistory;
