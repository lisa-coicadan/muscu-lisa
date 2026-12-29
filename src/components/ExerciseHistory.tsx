import { todayIso as localToday } from '@/lib/today';
import { useMemo, useState } from 'react';
import { AppData, ExerciseEquipment, EQUIPMENT_LABELS, SessionLog, SetLog } from '@/lib/types';
import { machineCanDiffer, numberMachines } from '@/lib/otherMachine';
import { otherMachineLabel, splitEquipmentVariant, isBodyweightOptionalExercise, resolveSetVariant, formatWeightDisplayFor } from '@/lib/exerciseNormalize';
import { STANDARD_MOVEMENTS, StandardMovement, FORCE_ELIGIBLE_MOVEMENTS, ForceEligibleMovement, getFranceRecord, getLevelTargets, getLevelMessage, exerciseLevels, EXERCISE_SHARES, LevelEquipment, isForceFocusExercise, ratesEachSet, LEVEL_LABELS } from '@/lib/strengthStandards';
import { computeBodyweightAdjustedE1RM, computeSetTonnage, computeEffectiveLoadAtOneRep, latestBodyWeightLog, resolveBodyWeightAtDate, trueOneRepMaxDisplayWeight } from '@/lib/tonnage';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { ArrowLeft, ChevronDown, Info } from 'lucide-react';
import { RangeFilter } from './RangeButtons';
import { parseDecimalInput } from '@/lib/decimalInput';
import { buildSetMethodResolver } from '@/lib/setMethod';
import { seriesBlocks, sessionMethodOf } from '@/lib/seriesCount';
import SignedWeightInput from './SignedWeightInput';
import SwipeBackScreen from './SwipeBackScreen';
import ProgramCard from './ProgramCard';
import { isSimpleMode } from '@/lib/experienceMode';
import ExerciseProgressChart from './exercise/ExerciseProgressChart';
import ExerciseSessionList from './exercise/ExerciseSessionList';
import { HistoryEntry, LIVE_SESSION_ID, VariantGroup } from './exercise/types';
import { summarizePrograms } from '@/lib/programSummary';
import { getActiveDeload } from '@/lib/deload';
import { ScreenId } from '@/lib/screenMemory';
import { agoLabel, formatKgNumber, formatTonnage, latestRecord, recordDelta, tonnageTrend } from '@/lib/exerciseProgress';

const LIFT_OF = { 'Squat': 'du squat', 'Développé couché': 'du développé couché', 'Soulevé de terre': 'du soulevé de terre' } as const;

interface ExerciseHistoryProps {
  exerciseName: string;
  data: AppData;
  onUpdateData: (partial: Partial<AppData>) => void;
  onClose: () => void;
  /** Page sur laquelle on revient, montrée dessous quand on glisse pour fermer. */
  under?: ScreenId;
  /** Ouvre directement l'onglet Historique en mettant la carte Niveau en avant. */
  focusLevel?: boolean;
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

// Plusieurs autres machines : chacune sa courbe (« Autre machine 1 », « Autre machine 2 »).
const splitOtherMachines = (group: VariantGroup): VariantGroup[] => {
  if (!group.history[0].otherMachine) return [group];
  const days = [...new Set(group.history.map(h => h.sessionId))].map(id => {
    const own = group.history.filter(h => h.sessionId === id);
    const ordinary = own.filter(h => h.ordinary);
    const top = (ordinary.length ? ordinary : own).reduce((best, h) => (h.weight > best.weight || (h.weight === best.weight && h.reps > best.reps) ? h : best));
    return { id, weight: top.weight, reps: top.reps, group: top.otherMachineGroup, vague: !ordinary.length };
  });
  const numbers = numberMachines(days);
  const count = Math.max(...numbers);
  if (count === 1) return [group];
  const machineOf = new Map(days.map((d, i) => [d.id, numbers[i]]));
  return Array.from({ length: count }, (_, i) => ({
    key: i ? `${group.label} ${i + 1}` : group.label!,
    label: group.label!.replace(/^Autre \S+/, name => `${name} ${i + 1}`),
    history: group.history.filter(h => machineOf.get(h.sessionId) === i + 1).map(h => ({ ...h, machineNumber: i + 1 })),
  }));
};

const ExerciseHistory = ({ exerciseName, data, onUpdateData, onClose, liveSession, sessionWeeks, under, focusLevel }: ExerciseHistoryProps) => {
  // Group by base exercise (equipment-agnostic) so e.g. "Développé couché", "Développé
  // couché haltères" and "Développé couché machine" all show up under one screen — but
  // each equipment variant keeps its own PR/history, since their loads aren't comparable.
  const simple = isSimpleMode(data);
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
    const pushFromSession = (session: { id: string; date: string; exerciseDifficulty?: Record<string, number>; methodSettings?: SessionLog['methodSettings']; isDeload?: boolean }, sourceSets: SetLog[], sessionBodyWeight: number | null) => {
      const blocks = seriesBlocks(sourceSets, sessionMethodOf(data.workoutTypes, session.methodSettings));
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
          tonnage: computeSetTonnage(s, sessionBodyWeight),
          exerciseId: s.exerciseId,
          // Mode Simple : ni RPE ni étiquette de méthode dans la fiche (valeurs conservées, juste masquées).
          difficulty: simple ? undefined : session.exerciseDifficulty?.[s.exerciseId],
          sessionId: session.id,
          setIndex,
          block: blocks[setIndex] && `${session.id}/${blocks[setIndex]}`,
          isWarmup: s.isWarmup,
          failed: s.failed,
          dropSetStage: s.dropSetStage,
          methodType: simple ? undefined : methodOfSet(s)?.type,
          in531: methodOfSet(s)?.type === '531',
          supersetGroupId: s.supersetGroupId,
          ordinary: !session.isDeload && !methodOfSet(s) && !s.isWarmup && !s.dropSetStage && !s.failed && !s.isTestMax,
          equipment: s.equipment,
          unilateral: s.unilateral,
          otherMachine: s.otherMachine,
          otherMachineGroup: s.otherMachineGroup,
          machineLabel: s.otherMachine || machineCanDiffer(s) ? otherMachineLabel(s) : undefined,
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
    return [...groups.values()].flatMap(splitOtherMachines);
  }, [data.sessions, data.workoutTypes, data.bodyWeightLogs, base, bodyweightOptional, methodOfSet, liveSession, simple]);

  // The headline "Record" number alone doesn't say what weight×reps produced it — she has
  // to go dig through the list below to find it. Keep the actual best set alongside it.
  // Warm-up sets are excluded from the record itself (a ramp-up rep shouldn't out-PR a
  // genuine top set) even though they still show up, badged, in the raw list below.
  const overallBest = useMemo(() => {
    const all = variantGroups.flatMap(g => g.history).filter(h => !h.isWarmup && !h.failed && !h.otherMachine);
    return all.length > 0 ? all.reduce((best, h) => (h.e1rm > best.e1rm ? h : best), all[0]) : null;
  }, [variantGroups]);
  const overallPR = overallBest?.e1rm ?? 0;
  // Record égalé depuis, avec le même matériel (« Barre » et sans précision : le même) : on montre la dernière fois.
  const record = useMemo(() => {
    if (!overallBest) return null;
    const own = variantGroups.find(g => g.history.includes(overallBest))!;
    const barbell = (g: VariantGroup) => g.label === null || g.label === EQUIPMENT_LABELS.barre;
    const same = variantGroups.filter(g => g === own || (barbell(g) && barbell(own))).flatMap(g => g.history);
    return latestRecord(same.filter(h => !h.isWarmup && !h.failed && !h.otherMachine), h => h.e1rm);
  }, [variantGroups, overallBest]);
  const overallPRSet = record?.latest ?? null;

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
  const isForceEligible = FORCE_ELIGIBLE_MOVEMENTS.includes(base as ForceEligibleMovement) && isForceFocusForBase && ratesEachSet(base, data.forceExercises);
  const defaultVariantPR = useMemo(() => {
    const history = variantGroups.filter(g => g.label === null || g.label === EQUIPMENT_LABELS.barre)
      .flatMap(g => g.history).filter(h => !h.isWarmup && !h.failed);
    return Math.max(0, ...history.map(h => h.e1rm));
  }, [variantGroups]);
  const latestBodyweight = latestBodyWeightLog(data.bodyWeightLogs)?.weight ?? null;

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
  const [addTrueOneRMDraft, setAddTrueOneRMDraft] = useState({ date: localToday(), weight: '' });

  // Retroactive unilatéral/équipement edit for a specific PAST set — patches only that one
  // SetLog (identified by sessionId + its position in session.sets), never the exercise
  // template or any other session.
  const updateSetVariant = (targets: Map<string, number[]>, patch: { equipment?: ExerciseEquipment; unilateral?: boolean; otherMachine?: boolean }) => {
    const sessions = data.sessions.map(s => {
      const setIndexes = targets.get(s.id);
      if (!setIndexes) return s;
      return { ...s, sets: s.sets.map((set, i) => setIndexes.includes(i) ? { ...set, ...patch } : set) };
    });
    onUpdateData({ sessions });
  };

  // --- Fiche : haut de page, deux onglets, variante affichée, période du graphique ---
  const [tab, setTab] = useState<'progress' | 'history'>(focusLevel ? 'history' : 'progress');
  const [levelsOpen, setLevelsOpen] = useState<LevelEquipment | null>(null);
  const [range, setRange] = useState<RangeFilter>('3m');
  const [variantKey, setVariantKey] = useState<string | null>(null);
  const [focusDate, setFocusDate] = useState<string | null>(null);

  const keyOf = (g: VariantGroup) => g.key ?? g.label ?? '__default__';
  // La variante la plus loggée d'abord ; une seule à la fois, jamais de conversion entre équipements.
  const sortedGroups = useMemo(() => [...variantGroups].sort((a, b) => Number(!!a.history[0].otherMachine) - Number(!!b.history[0].otherMachine) || b.history.length - a.history.length), [variantGroups]);
  const shownGroup = sortedGroups.find(g => keyOf(g) === variantKey) ?? sortedGroups[0];
  const groupRecord = (g: VariantGroup) => Math.max(0, ...g.history.filter(h => !h.isWarmup && !h.failed).map(h => h.e1rm));

  const today = useMemo(() => new Date(), []);
  // La progression du record se lit sur le matériel de ce record : jamais des haltères comparés à une machine.
  const recordPoints = useMemo(
    () => (variantGroups.find(g => overallBest && g.history.includes(overallBest))?.history ?? []).filter(h => !h.isWarmup && !h.failed).map(h => ({ date: h.date, e1rm: h.e1rm })),
    [variantGroups, overallBest]
  );
  const trend = useMemo(() => recordDelta(recordPoints, today), [recordPoints, today]);

  // Le tonnage n'a de sens que si le volume n'est pas imposé par un programme qui le fait varier
  // exprès (5/3/1 : semaine lourde, deload...) : les séries en 5/3/1 n'y comptent pas, les autres oui.
  const volumeTrend = useMemo(
    () => tonnageTrend(variantGroups.flatMap(g => g.history).filter(h => !h.isWarmup && !h.failed && !h.otherMachine && !h.in531).map(h => ({ date: h.date, tonnage: h.tonnage })), today),
    [variantGroups, today]
  );

  const openSession = (isoDate: string) => { setFocusDate(isoDate); setTab('history'); };

  // Un niveau par matériel : mesuré à la barre, estimé ailleurs. La séance en cours compte aussi.
  const levels = useMemo(
    () => exerciseLevels(data, liveSession ? [...data.sessions, liveSession] : data.sessions, base),
    [data, liveSession, base]
  );
  const openLevels = levels.find(l => l.equipment === levelsOpen);
  const franceRecord = isStandardMovement && data.gender && latestBodyweight
    ? getFranceRecord(data.gender, latestBodyweight, base as StandardMovement)
    : null;

  const rowClass = 'flex min-h-12 items-center justify-between gap-3 border-t border-border/50 py-1.5';

  return (
    <>
    <SwipeBackScreen className="px-4 pt-screen pb-24 animate-tab-fade" onClose={onClose} under={under}>
      <div className="flex items-center gap-3 mb-4">
        <button onClick={onClose} className="text-muted-foreground touch-target p-1" aria-label="Retour">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-xl font-bold text-foreground">{base}</h1>
      </div>

      {variantGroups.length === 0 ? (
        <div className="glass-card p-8 text-center">
          <p className="text-foreground font-medium">Pas encore d'historique</p>
          <p className="mt-1 text-xs text-muted-foreground">Cet exercice apparaîtra ici après ta première séance.</p>
          {!simple && !!data.forceExercises?.includes(base) && (
            <>
              {latestTrueOneRM && <p className="mt-3 text-sm text-foreground">Vrai 1RM <strong className="font-semibold text-success">{formatWeightDisplayFor(latestTrueOneRMDisplayWeight, bodyweightOptional)}</strong></p>}
              <button type="button" aria-label="Ajouter un vrai 1RM"
                onClick={() => { setAddTrueOneRMDraft({ date: localToday(), weight: '' }); setShowAddTrueOneRM(true); }}
                className="btn-secondary-outline mt-3 min-h-11 rounded-lg px-4 text-xs font-medium">+ Ajouter un vrai 1RM</button>
            </>
          )}
        </div>
      ) : (
        <>
          {/* Haut de page : le record théorique en blanc, ce qui a été réalisé en vert. */}
          {overallPR > 0 && overallPRSet && (
            <section className="glass-card p-4 mb-4" aria-label="Record">
              <p className="text-xs text-muted-foreground">Record · 1RM estimé</p>
              <div className="flex items-end justify-between gap-3">
                <p className="text-5xl font-bold leading-tight tabular-nums text-foreground">
                  {formatKgNumber(overallPR)}<span className="ml-1 text-lg font-semibold text-muted-foreground">kg</span>
                </p>
                {trend && (
                  <p className="pb-1.5 text-right text-xs">
                    <span className="block font-semibold text-success">▲ +{formatKgNumber(trend.delta)} kg</span>
                    <span className="text-muted-foreground">{trend.since === 'window' ? 'sur 3 mois' : 'depuis le début'}</span>
                  </p>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Meilleure série : <strong className="font-semibold text-success">{overallPRSet.reps} × {formatWeightDisplayFor(overallPRSet.weight, bodyweightOptional)}</strong>
                {' · '}{agoLabel(overallPRSet.date, today)}
              </p>
            </section>
          )}

          <div role="tablist" aria-label="Sections" className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
            {([['progress', 'Progression'], ['history', 'Historique']] as const).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => { setTab(id); if (id === 'progress') setFocusDate(null); }}
                className={`min-h-11 rounded-lg text-sm font-semibold transition-colors ${tab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'progress' ? (
            <div role="tabpanel" aria-label="Progression">
              {sortedGroups.length > 1 && (
                <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Équipement">
                  {sortedGroups.map(g => {
                    const on = g === shownGroup;
                    return (
                      <button
                        key={keyOf(g)}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setVariantKey(keyOf(g))}
                        className={`min-h-11 rounded-full px-3.5 text-sm ${on ? 'border border-accent-blue/50 bg-accent-blue/10 text-accent-blue' : 'bg-secondary text-muted-foreground'}`}
                      >
                        {g.label ?? 'Sans précision'} <strong className="ml-1 font-semibold">{formatKgNumber(groupRecord(g))}</strong>
                      </button>
                    );
                  })}
                </div>
              )}

              <ExerciseProgressChart
                history={shownGroup.history}
                bodyweightOptional={bodyweightOptional}
                range={range}
                onRangeChange={setRange}
                onOpenSession={openSession}
              />

              <div className="mt-2">
                {!simple && programs.map(program => <ProgramCard key={program.key} program={program} base={base} />)}

                {!simple && (isForceEligible || !!data.forceExercises?.includes(base)) && (
                  <div className={rowClass}>
                    <p className="min-w-0 text-sm text-foreground">
                      Vrai 1RM{' '}
                      {latestTrueOneRM ? (
                        <>
                          <strong className="font-semibold text-success">{formatWeightDisplayFor(latestTrueOneRMDisplayWeight, bodyweightOptional)}</strong>
                          {defaultVariantPR > 0 && (() => {
                            const gap = Math.round((latestTrueOneRMDisplayWeight - defaultVariantPR) * 10) / 10;
                            return (
                              <span className="text-xs text-muted-foreground">
                                {' · '}{gap === 0 ? "égal à l'estimé" : `${formatKgNumber(Math.abs(gap))} ${gap < 0 ? "sous l'estimé" : "au-dessus de l'estimé"}`}
                              </span>
                            );
                          })()}
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">· Aucun vrai 1RM</span>
                      )}
                    </p>
                    <button
                      onClick={() => { setAddTrueOneRMDraft({ date: localToday(), weight: '' }); setShowAddTrueOneRM(true); }}
                      className="btn-secondary-outline min-h-11 shrink-0 rounded-lg px-3 text-xs font-medium"
                      aria-label="Ajouter un vrai 1RM"
                    >
                      + Ajouter
                    </button>
                  </div>
                )}

              </div>
            </div>
          ) : (
            <div role="tabpanel" aria-label="Historique">
              {levels.length > 0 && (
                <section className={`glass-card mb-3 divide-y divide-border/40 px-4 ${focusLevel ? 'animate-level-glow motion-reduce:animate-none' : ''}`} aria-label="Niveau">
                  {!data.gender || !latestBodyweight ? (
                    <div className="py-4">
                      <p className="text-xs text-muted-foreground">Niveau</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Renseigne ton sexe et ton poids dans Réglages pour voir ton niveau{isStandardMovement && ' et ta comparaison au record de France'}.
                      </p>
                    </div>
                  ) : levels.map(({ equipment, source, reached }) => reached && (
                    <div key={equipment} className="relative py-4 pr-8">
                      <button type="button" onClick={() => setLevelsOpen(equipment)}
                        aria-label={`Voir tous les niveaux${levels.length > 1 ? ` · ${EQUIPMENT_LABELS[equipment]}` : ''}`}
                        className="absolute -right-3 top-1 flex h-11 w-11 items-center justify-center text-accent-blue active:brightness-125">
                        <Info size={18} />
                      </button>
                      <p className="text-xs text-muted-foreground">
                        {source === 'estimated' ? 'Niveau estimé' : 'Niveau'}{(source === 'estimated' || levels.length > 1) && ` · ${EQUIPMENT_LABELS[equipment]}`}
                      </p>
                      <p className="text-2xl font-bold leading-tight text-foreground">{LEVEL_LABELS[reached.level].name}</p>
                      <p className="text-sm font-semibold text-success">{reached.kept ? 'Rang déjà atteint, tu le gardes' : getLevelMessage(reached.level, source, base)}</p>
                      {source !== 'estimated' && isStandardMovement && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {franceRecord ? (
                            <>Record de France {franceRecord.categoryLabel} : <strong className="font-semibold text-foreground">{franceRecord.recordKg} kg</strong><span className="block">{franceRecord.holder}, {franceRecord.year}</span></>
                          ) : 'Pas de record de France référencé pour ta catégorie de poids sur cet exercice.'}
                        </p>
                      )}
                    </div>
                  ))}
                </section>
              )}
              {volumeTrend && (
                <p className="mb-2 px-1 text-[11px] text-muted-foreground">
                  Volume des 7 derniers jours : <span className="tabular-nums text-foreground/80">{formatTonnage(volumeTrend.current)}</span>
                  {' '}<span className={`tabular-nums ${volumeTrend.deltaPct > 0 ? 'text-success' : ''}`}>({volumeTrend.deltaPct > 0 ? '+' : ''}{volumeTrend.deltaPct} % vs les 7 jours d'avant)</span>
                </p>
              )}
              <ExerciseSessionList
                entries={variantGroups.flatMap(g => g.history)}
                sessions={data.sessions}
                bodyweightOptional={bodyweightOptional}
                focusDate={focusDate}
                recordDates={overallPR > 0 ? record?.equals.map(h => h.date) : undefined}
                onUpdateSetVariant={updateSetVariant}
              />
            </div>
          )}
        </>
      )}
    </SwipeBackScreen>

    {openLevels && data.gender && latestBodyweight && (
      <Dialog open onOpenChange={open => { if (!open) setLevelsOpen(null); }}>
        <DialogContent
          // Sans ça la croix reçoit la sélection à l'ouverture et garde son contour bleu.
          onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
          className="outline-none w-[calc(100%-2rem)] max-w-sm gap-2 rounded-2xl bg-card p-4 [&>button]:right-1 [&>button]:top-1 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
          <DialogTitle className="pr-10 text-sm font-bold leading-snug text-foreground">
            {openLevels.source === 'estimated' ? `Niveaux estimés · ${base} · ${EQUIPMENT_LABELS[openLevels.equipment]}` : `Niveaux · ${base}`}
          </DialogTitle>
          <DialogDescription className="text-[11px]">
            1RM estimé pour {latestBodyweight} kg{openLevels.equipment === 'halteres' && ', poids d’un seul haltère'}
          </DialogDescription>
          <ul className="divide-y divide-border/40">
            {getLevelTargets(data.gender, openLevels.movement, latestBodyweight, openLevels.equipment).map(t => (
              <li key={t.level} aria-current={t.level === openLevels.reached?.level || undefined}
                className={`flex items-center justify-between gap-3 py-2.5 text-sm ${t.level === openLevels.reached?.level ? 'font-bold text-success' : 'text-foreground'}`}>
                <span>{LEVEL_LABELS[t.level].name}</span>
                <span className="tabular-nums">{t.kg !== null ? formatWeightDisplayFor(t.kg, bodyweightOptional) : bodyweightOptional ? 'assisté' : 'dès la 1re séance'}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1 text-[11px] leading-snug text-muted-foreground">
            {openLevels.reached?.kept && <p>Les repères ont changé : tu gardes le rang que tu avais déjà.</p>}
            {openLevels.source !== 'estimated' && openLevels.movement !== 'Muscle up' && <p>Avancé : devant 1 compétiteur sur 6. Élite : au niveau du compétiteur du milieu, à ton genre et à ton poids.</p>}
            {openLevels.source === 'estimated' && <p>Estimé à partir des niveaux {LIFT_OF[EXERCISE_SHARES[openLevels.movement].of]} : un ordre de grandeur, pas une mesure.</p>}
            {openLevels.movement === 'Développé incliné' && <p>Approximatif : dépend de l’angle du banc.</p>}
            <p>Données {openLevels.source === 'body' ? 'd’' : 'du projet '}<a
              href={openLevels.source === 'body' ? 'https://ranking.officialstreetlifting.com' : 'https://www.openpowerlifting.org'}
              target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-accent-blue underline">{openLevels.source === 'body' ? 'Official Streetlifting' : 'OpenPowerlifting'}</a></p>
          </div>
        </DialogContent>
      </Dialog>
    )}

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

export default ExerciseHistory;
