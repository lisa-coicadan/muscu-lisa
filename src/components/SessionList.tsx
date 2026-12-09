import { useState } from 'react';
import { WorkoutType, Exercise, ExerciseMethod, ExerciseEquipment, EQUIPMENT_LABELS, Program, WORKOUT_COLORS } from '@/lib/types';
import { linkSuperset, unlinkSuperset, buildExerciseBlocks, flattenBlocks, ExerciseBlock } from '@/lib/superset';
import { setFiveThreeOneWeek } from '@/lib/531';
import { getEmomConfig, getEmomWeight, getDefaultEmomPercentage } from '@/lib/emom';
import { getClusterConfig, getMiniSeriesWeight, CLUSTER_PRESETS } from '@/lib/cluster';
import { estimateOneRepMax, estimateTrainingMax } from '@/lib/trainingMax';
import { detectEquipmentFromName, detectUnilateralFromName } from '@/lib/exerciseNormalize';
import { Plus, Trash2, Link2Off, Zap, Timer, Clock, Check, Calculator, TrendingDown, TrendingUp, Infinity as InfinityIcon, Pencil, X, ChevronDown, Repeat, MoreHorizontal } from 'lucide-react';
import { repsUnit } from '@/lib/timedExercise';
import { SortableList, DragHandle } from './SortableBlock';
import ExerciseCard, { type CardFlag } from './ExerciseCard';
import { withNameDetectedTags } from '@/lib/exerciseNormalize';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

// Noms français de WORKOUT_COLORS, même ordre, pour les pastilles de couleur.
const WORKOUT_COLOR_NAMES = ['cyan', 'violet', 'magenta', 'ambre', 'indigo', 'turquoise', 'rouge', 'jaune'];

type Tag = 'dropSet' | 'amrap' | 'unilateral';
const TAGS: { key: Tag; label: string; Icon: typeof Repeat }[] = [
  { key: 'dropSet', label: 'Drop set', Icon: TrendingDown },
  { key: 'amrap', label: 'Max de reps', Icon: InfinityIcon },
  { key: 'unilateral', label: 'Unilatéral', Icon: Repeat },
];
const METHOD_LABELS = { '531': '5/3/1', cluster: 'Cluster', emom: 'EMOM' } as const;
const menuItem = 'w-full flex items-center gap-2 text-left text-sm px-3 min-h-[44px] rounded-lg active:bg-secondary';

// Training Max input with the same "je connais mon TM" / "calculer" toggle as the
// onboarding wizard (SetupWizard's methodParams step) — lets her recompute a TM from a
// recent heavy set (weight x reps -> Brzycki 1RM -> 90%) directly in Réglages instead of
// only at setup time.
const TrainingMaxField = ({ trainingMax, onChange }: { trainingMax: number; onChange: (tm: number) => void }) => {
  const [mode, setMode] = useState<'direct' | 'compute'>('direct');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const oneRM = estimateOneRepMax(parseFloat(weight) || 0, parseInt(reps) || 0);
  const computedTm = estimateTrainingMax(oneRM);

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] text-muted-foreground">Training Max (kg)</span>
        <button
          onClick={() => setMode(m => m === 'direct' ? 'compute' : 'direct')}
          className="text-[10px] text-primary flex items-center gap-1"
        >
          <Calculator size={10} /> {mode === 'direct' ? 'Recalculer' : 'Saisie directe'}
        </button>
      </div>
      {mode === 'direct' ? (
        <input
          type="number"
          value={trainingMax || ''}
          onChange={e => onChange(e.target.value === '' ? 0 : parseFloat(e.target.value))}
          className="w-full bg-background/60 text-foreground text-lg font-bold rounded-lg px-2 py-2 text-center outline-none"
        />
      ) : (
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <input
              type="number"
              value={weight}
              onChange={e => setWeight(e.target.value)}
              placeholder="kg"
              className="flex-1 min-w-0 bg-background/60 text-foreground rounded-lg px-2 py-1.5 text-sm text-center outline-none font-mono"
            />
            <span className="text-xs text-muted-foreground">×</span>
            <input
              type="number"
              value={reps}
              onChange={e => setReps(e.target.value)}
              placeholder="reps"
              className="flex-1 min-w-0 bg-background/60 text-foreground rounded-lg px-2 py-1.5 text-sm text-center outline-none font-mono"
            />
          </div>
          {oneRM > 0 && (
            <p className="text-[10px] text-muted-foreground mb-1.5">
              1RM estimée : {oneRM} kg → TM (90%) : <span className="text-primary font-bold">{computedTm} kg</span>
            </p>
          )}
          <button
            onClick={() => { onChange(computedTm); setMode('direct'); }}
            disabled={computedTm <= 0}
            className="w-full bg-primary/15 text-primary rounded-lg py-1.5 text-xs font-medium disabled:opacity-40"
          >
            Utiliser ce TM
          </button>
        </div>
      )}
    </div>
  );
};

/** Une carte avec une case bleue vide (séries ou répétitions manquantes) empêche d'enregistrer. */
export const hasBlankCells = (types: WorkoutType[]) =>
  types.some(t => !t.hidden && t.exercises.some(e => !e.method && (!e.sets || (!e.reps && !e.amrap))));

export interface SessionListProps {
  types: WorkoutType[];
  onChange: (types: WorkoutType[]) => void;
  simple: boolean;
  /** Séances affichées (par défaut : toutes les non masquées). */
  visible?: (type: WorkoutType) => boolean;
  programs?: Program[];
  activeProgramId?: string | null;
  /** Séances dépliées d'office (celles qu'on vient d'ajouter). */
  openIds?: string[];
  renderEmpty?: (type: WorkoutType) => React.ReactNode;
}

const SessionList = ({ types: workoutTypes, onChange, simple, visible = t => !t.hidden, programs = [], activeProgramId, openIds = [], renderEmpty }: SessionListProps) => {
  const [openTypes, setOpenTypes] = useState<Record<string, boolean>>({});
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [submenu, setSubmenu] = useState<'method' | 'superset' | null>(null);
  const [methodOpen, setMethodOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; message: string; label: string; run: () => void } | null>(null);
  const [lastKnownTM, setLastKnownTM] = useState<Record<string, number>>({});

  const patchType = (ti: number, patch: Partial<WorkoutType>) => onChange(workoutTypes.map((t, i) => (i === ti ? { ...t, ...patch } : t)));
  const setExercises = (ti: number, exercises: Exercise[]) => patchType(ti, { exercises });

  const updateExercise = <K extends keyof Exercise>(ti: number, ei: number, field: K, value: Exercise[K]) => {
    const list = workoutTypes[ti].exercises;
    const ex = { ...list[ei], [field]: value };
    // Un renommage préremplit équipement et unilatéral, sans écraser un choix déjà fait.
    if (field === 'name') {
      ex.equipment = ex.equipment ?? detectEquipmentFromName(ex.name);
      ex.unilateral = ex.unilateral ?? (detectUnilateralFromName(ex.name) || undefined);
    }
    setExercises(ti, list.map((e, i) => {
      if (i === ei) return ex;
      // Les séries restent partagées entre les deux exercices d'un superset.
      return field === 'sets' && ex.supersetGroupId && e.supersetGroupId === ex.supersetGroupId ? { ...e, sets: ex.sets } : e;
    }));
  };
  const updateExerciseMethod = (ti: number, ei: number, method: ExerciseMethod | undefined) =>
    setExercises(ti, workoutTypes[ti].exercises.map((e, i) => (i === ei ? { ...e, method } : e)));
  const correctFiveThreeOneWeek = (movement: Exercise, week: number, cycle: number) =>
    onChange(setFiveThreeOneWeek(workoutTypes, movement, week, cycle));
  const removeExercise = (ti: number, id: string) => {
    const list = workoutTypes[ti].exercises;
    const group = list.find(e => e.id === id)?.supersetGroupId;
    setExercises(ti, (group ? unlinkSuperset(list, group) : list).filter(e => e.id !== id));
  };
  const addExercise = (ti: number) => {
    const id = `e${Date.now()}`;
    setExercises(ti, [...workoutTypes[ti].exercises, { id, name: '', sets: 3, reps: 10 }]);
    setRenaming(id);
  };
  const numberValue = (raw: string) => (raw === '' ? ('' as unknown as number) : parseInt(raw) || 0);
  const openMenu = (key: string | null) => { setMenu(key); setSubmenu(null); };

  const renderLine = (ti: number, ex: Exercise, superset?: 'A' | 'B') => {
    const type = workoutTypes[ti];
    const ei = type.exercises.findIndex(e => e.id === ex.id);
    const exIdx = ei;
    const label = ex.name || 'exercice';
    const method = ex.method;
    const method531 = method?.type === '531' ? method : null;
    const methodCluster = method?.type === 'cluster' ? method : null;
    const methodEmom = method?.type === 'emom' ? method : null;
    const partners = type.exercises.filter(e => e.id !== ex.id && !e.supersetGroupId && !e.method);
    const addMethod = (kind: ExerciseMethod['type']) => {
      const trainingMax = lastKnownTM[ex.id] ?? 60;
      updateExerciseMethod(ti, ei, kind === '531' ? { type: '531', trainingMax, currentCycle: 1, currentWeek: 1, increment: 2.5 } : { type: kind, trainingMax });
      setMethodOpen(ex.id);
      openMenu(null);
    };

    const setFlag = (flag: CardFlag, on: boolean) => {
      if (flag === 'dropset') updateExercise(ti, ei, 'dropSet', (on ? {} : undefined) as never);
      else if (flag === 'unilateral') updateExercise(ti, ei, 'unilateral', on || undefined);
      else setExercises(ti, type.exercises.map((e, i) => (i === ei ? { ...e, timed: on || undefined, reps: 0, amrap: undefined } : e)));
    };
    const replaceWith = (name: string) => setExercises(ti, type.exercises.map((e, i) => (i === ei ? withNameDetectedTags({ id: `e${Date.now()}`, name, sets: e.sets, reps: e.reps }) : e)));
    const removeMethod = () => {
      if (method) setLastKnownTM(prev => ({ ...prev, [ex.id]: method.trainingMax }));
      updateExerciseMethod(ti, ei, undefined);
    };

    return (
      <ExerciseCard
        context="settings"
        value={{ name: ex.name, sets: ex.sets, reps: ex.reps, maxReps: ex.amrap, timed: ex.timed, dropset: !!ex.dropSet, unilateral: ex.unilateral, method: method?.type, inSuperset: !!ex.supersetGroupId, equipment: ex.equipment }}
        partners={partners.map(p => ({ id: p.id, name: p.name }))}
        showMethods={!simple}
        onName={name => updateExercise(ti, ei, 'name', name)}
        onSets={sets => updateExercise(ti, ei, 'sets', sets)}
        onReps={reps => setExercises(ti, type.exercises.map((e, i) => (i === ei ? { ...e, reps, amrap: undefined } : e)))}
        onMaxReps={on => updateExercise(ti, ei, 'amrap', on || undefined)}
        onEquipment={v => updateExercise(ti, ei, 'equipment', v)}
        onFlag={setFlag}
        onMethod={m => (m ? addMethod(m) : removeMethod())}
        onPair={id => setExercises(ti, linkSuperset(type.exercises, ex.id, id))}
        onUnpair={() => ex.supersetGroupId && setExercises(ti, unlinkSuperset(type.exercises, ex.supersetGroupId))}
        onRemove={() => removeExercise(ti, ex.id)}
        onReplace={replaceWith}
        onMethodTap={!simple && method ? () => setMethodOpen(methodOpen === ex.id ? null : ex.id) : undefined}
        methodOpen={methodOpen === ex.id}
        below={
        !simple && methodOpen === ex.id && (
          <div className="mt-1.5">
                              {method531 ? (
                                <div className="rounded-xl p-3 bg-primary/10 border border-primary/30 space-y-2.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-primary flex items-center gap-1">
                                      <span className="relative inline-flex w-3 h-3 items-center justify-center">
                                        <span className="absolute inset-0 bg-primary/50 rounded-full blur-sm animate-pulse-glow" />
                                        <Zap size={12} className="relative" />
                                      </span> 5/3/1 actif
                                    </span>
                                    <button
                                      onClick={() => { if (method531) setLastKnownTM(prev => ({ ...prev, [ex.id]: method531.trainingMax })); updateExerciseMethod(ti, exIdx, undefined); }}
                                      className="text-[10px] text-muted-foreground underline"
                                    >
                                      Retirer
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <TrainingMaxField
                                        trainingMax={method531.trainingMax}
                                        onChange={tm => updateExerciseMethod(ti, exIdx, { ...method531, trainingMax: tm })}
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] text-muted-foreground block mb-1">
                                        Incrément / cycle (kg)
                                        <input
                                          type="number"
                                          step="0.5"
                                          value={method531.increment ?? 2.5}
                                          onChange={e => updateExerciseMethod(ti, exIdx, {
                                            ...method531,
                                            increment: e.target.value === '' ? 0 : parseFloat(e.target.value),
                                          })}
                                          className="w-full bg-background/60 text-foreground text-lg font-bold rounded-lg px-2 py-2 text-center outline-none mt-1"
                                        />
                                      </label>
                                    </div>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-muted-foreground block mb-1">Cycle actuel</span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        onClick={() => correctFiveThreeOneWeek(ex, method531.currentWeek, Math.max(1, method531.currentCycle - 1))}
                                        className="bg-background/60 text-foreground rounded-lg w-9 h-9 text-base font-bold touch-target"
                                        aria-label="Cycle précédent"
                                      >
                                        -
                                      </button>
                                      <span className="text-foreground text-base font-bold flex-1 text-center">{method531.currentCycle}</span>
                                      <button
                                        onClick={() => correctFiveThreeOneWeek(ex, method531.currentWeek, method531.currentCycle + 1)}
                                        className="bg-background/60 text-foreground rounded-lg w-9 h-9 text-base font-bold touch-target"
                                        aria-label="Cycle suivant"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-muted-foreground block mb-1">Semaine</span>
                                    <div className="flex gap-1">
                                      {[1, 2, 3, 4].map(w => (
                                        <button
                                          key={w}
                                          onClick={() => correctFiveThreeOneWeek(ex, w, method531.currentCycle)}
                                          className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                                            method531.currentWeek === w ? 'bg-primary text-primary-foreground' : 'bg-background/60 text-muted-foreground'
                                          }`}
                                          aria-label={w === 4 ? 'Semaine 4, deload' : `Semaine ${w}`}
                                          aria-pressed={method531.currentWeek === w}
                                        >
                                          {w === 4 ? 'D' : `S${w}`}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              ) : methodCluster ? (
                                <div className="rounded-xl p-3 bg-accent-purple/10 border border-accent-purple/30 space-y-2.5">
                                  <div className="flex items-center justify-between">
                                    {/* text-[hsl(262_83%_72%)] not text-accent-purple: the raw
                                        token on this same 10%-tint background fails AA
                                        (4.49:1) — lightened version fix, see SetupWizard.tsx. */}
                                    <span className="text-xs font-bold text-[hsl(262_83%_72%)] flex items-center gap-1">
                                      <span className="relative inline-flex w-3 h-3 items-center justify-center">
                                        <span className="absolute inset-0 bg-accent-purple/50 rounded-full blur-sm animate-pulse-glow" />
                                        <Timer size={12} className="relative" />
                                      </span> Cluster actif
                                    </span>
                                    <button
                                      onClick={() => { if (methodCluster) setLastKnownTM(prev => ({ ...prev, [ex.id]: methodCluster.trainingMax })); updateExerciseMethod(ti, exIdx, undefined); }}
                                      className="text-[10px] text-muted-foreground underline"
                                    >
                                      Retirer
                                    </button>
                                  </div>
                                  <div>
                                    <TrainingMaxField
                                      trainingMax={methodCluster.trainingMax}
                                      onChange={tm => updateExerciseMethod(ti, exIdx, { ...methodCluster, trainingMax: tm })}
                                    />
                                  </div>
                                  {(() => {
                                    const config = getClusterConfig(methodCluster);
                                    const updateMiniSeries = (next: typeof config.miniSeries) =>
                                      updateExerciseMethod(ti, exIdx, { ...methodCluster, miniSeries: next });
                                    return (
                                      <>
                                        <div>
                                          <label className="text-[10px] text-muted-foreground block mb-1">Formats de référence</label>
                                          <div className="flex flex-wrap gap-1">
                                            {CLUSTER_PRESETS.map(preset => (
                                              <button
                                                key={preset.key}
                                                onClick={() => updateMiniSeries(preset.miniSeries)}
                                                className="text-[10px] bg-background/60 hover:bg-primary/20 text-foreground px-2 py-1 rounded-md"
                                              >
                                                {preset.label}
                                              </button>
                                            ))}
                                          </div>
                                        </div>
                                        <div>
                                          <span className="text-[10px] text-muted-foreground block mb-1">Nombre de séries</span>
                                          <div className="flex items-center gap-2">
                                            <button
                                              onClick={() => updateExerciseMethod(ti, exIdx, { ...methodCluster, numSeries: Math.max(1, config.numSeries - 1) })}
                                              className="bg-background/60 text-foreground rounded-lg w-8 h-8 text-sm font-bold touch-target"
                                              aria-label="Une série de moins"
                                            >
                                              -
                                            </button>
                                            <span className="text-foreground text-sm font-bold flex-1 text-center">{config.numSeries}</span>
                                            <button
                                              onClick={() => updateExerciseMethod(ti, exIdx, { ...methodCluster, numSeries: config.numSeries + 1 })}
                                              className="bg-background/60 text-foreground rounded-lg w-8 h-8 text-sm font-bold touch-target"
                                              aria-label="Une série de plus"
                                            >
                                              +
                                            </button>
                                          </div>
                                        </div>
                                        <div>
                                          <label className="text-[10px] text-muted-foreground block mb-1">Mini-séries (répétées à chaque série)</label>
                                          <div className="space-y-1">
                                            {config.miniSeries.map((m, mi) => (
                                              <div key={mi} className="flex items-center gap-1.5">
                                                <input
                                                  type="number"
                                                  value={m.reps || ''}
                                                  onChange={e => {
                                                    const reps = e.target.value === '' ? 0 : parseInt(e.target.value) || 0;
                                                    updateMiniSeries(config.miniSeries.map((row, i) => i === mi ? { ...row, reps } : row));
                                                  }}
                                                  className="w-12 bg-background/60 text-foreground rounded-md px-1.5 py-1.5 text-xs text-center outline-none"
                                                  placeholder="reps"
                                                  aria-label={`Répétitions, mini-série ${mi + 1}`}
                                                />
                                                <span className="text-muted-foreground text-[10px]">reps ×</span>
                                                <input
                                                  type="number"
                                                  step="0.5"
                                                  value={m.percentage ? Math.round(m.percentage * 1000) / 10 : ''}
                                                  onChange={e => {
                                                    const pct = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
                                                    updateMiniSeries(config.miniSeries.map((row, i) => i === mi ? { ...row, percentage: pct / 100 } : row));
                                                  }}
                                                  className="w-14 bg-background/60 text-foreground rounded-md px-1.5 py-1.5 text-xs text-center outline-none"
                                                  placeholder="%TM"
                                                  aria-label={`Pourcentage du Training Max, mini-série ${mi + 1}`}
                                                />
                                                <span className="text-muted-foreground text-[10px]">%TM</span>
                                                <span className="text-[10px] text-primary font-mono ml-auto">
                                                  {getMiniSeriesWeight(methodCluster.trainingMax, m.percentage)}kg
                                                </span>
                                                {config.miniSeries.length > 1 && (
                                                  <button
                                                    onClick={() => updateMiniSeries(config.miniSeries.filter((_, i) => i !== mi))}
                                                    className="text-muted-foreground p-1 active:text-destructive"
                                                    aria-label={`Supprimer la mini-série ${mi + 1}`}
                                                  >
                                                    <Trash2 size={12} />
                                                  </button>
                                                )}
                                              </div>
                                            ))}
                                          </div>
                                          <button
                                            onClick={() => updateMiniSeries([...config.miniSeries, { reps: 2, percentage: 0.85 }])}
                                            className="flex items-center gap-1 text-primary text-[10px] font-medium py-1 mt-1"
                                          >
                                            <Plus size={10} /> Ajouter une mini-série
                                          </button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                          <div>
                                            <label className="text-[10px] text-muted-foreground block mb-1">
                                              Repos mini-séries (s)
                                              <input
                                                type="number"
                                                value={config.restMiniSeries || ''}
                                                onChange={e => updateExerciseMethod(ti, exIdx, {
                                                  ...methodCluster,
                                                  restMiniSeries: e.target.value === '' ? 0 : parseInt(e.target.value) || 0,
                                                })}
                                                className="w-full bg-background/60 text-foreground rounded-lg px-2 py-1.5 text-sm text-center outline-none mt-1"
                                              />
                                            </label>
                                          </div>
                                          <div>
                                            <label className="text-[10px] text-muted-foreground block mb-1">
                                              Repos séries (s)
                                              <input
                                                type="number"
                                                value={config.restSeries || ''}
                                                onChange={e => updateExerciseMethod(ti, exIdx, {
                                                  ...methodCluster,
                                                  restSeries: e.target.value === '' ? 0 : parseInt(e.target.value) || 0,
                                                })}
                                                className="w-full bg-background/60 text-foreground rounded-lg px-2 py-1.5 text-sm text-center outline-none mt-1"
                                              />
                                            </label>
                                          </div>
                                        </div>
                                      </>
                                    );
                                  })()}
                                </div>
                              ) : methodEmom ? (
                                <div className="rounded-xl p-3 bg-accent-blue/10 border border-accent-blue/30 space-y-2.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-accent-blue flex items-center gap-1">
                                      <span className="relative inline-flex w-3 h-3 items-center justify-center">
                                        <span className="absolute inset-0 bg-accent-blue/50 rounded-full blur-sm animate-pulse-glow" />
                                        <Clock size={12} className="relative" />
                                      </span> EMOM actif
                                    </span>
                                    <button
                                      onClick={() => { if (methodEmom) setLastKnownTM(prev => ({ ...prev, [ex.id]: methodEmom.trainingMax })); updateExerciseMethod(ti, exIdx, undefined); }}
                                      className="text-[10px] text-muted-foreground underline"
                                    >
                                      Retirer
                                    </button>
                                  </div>
                                  <div>
                                    <TrainingMaxField
                                      trainingMax={methodEmom.trainingMax}
                                      onChange={tm => updateExerciseMethod(ti, exIdx, { ...methodEmom, trainingMax: tm })}
                                    />
                                  </div>
                                  {(() => {
                                    const config = getEmomConfig(methodEmom);
                                    return (
                                      <>
                                        <div className="grid grid-cols-2 gap-2">
                                          <div>
                                            <label className="text-[10px] text-muted-foreground block mb-1">
                                              Durée (min)
                                              <input
                                                type="number"
                                                value={config.durationMinutes || ''}
                                                onChange={e => {
                                                  const durationMinutes = e.target.value === '' ? 0 : parseInt(e.target.value) || 0;
                                                  updateExerciseMethod(ti, exIdx, {
                                                    ...methodEmom,
                                                    durationMinutes,
                                                    percentage: getDefaultEmomPercentage(durationMinutes, config.repsPerMinute),
                                                  });
                                                }}
                                                className="w-full bg-background/60 text-foreground rounded-lg px-2 py-1.5 text-sm text-center outline-none mt-1"
                                              />
                                            </label>
                                          </div>
                                          <div>
                                            <label className="text-[10px] text-muted-foreground block mb-1">
                                              Reps / minute
                                              <input
                                                type="number"
                                                value={config.repsPerMinute || ''}
                                                onChange={e => {
                                                  const repsPerMinute = e.target.value === '' ? 0 : parseInt(e.target.value) || 0;
                                                  updateExerciseMethod(ti, exIdx, {
                                                    ...methodEmom,
                                                    repsPerMinute,
                                                    percentage: getDefaultEmomPercentage(config.durationMinutes, repsPerMinute),
                                                  });
                                                }}
                                                className="w-full bg-background/60 text-foreground rounded-lg px-2 py-1.5 text-sm text-center outline-none mt-1"
                                              />
                                            </label>
                                          </div>
                                        </div>
                                        <div>
                                          <label className="text-[10px] text-muted-foreground block mb-1">
                                            % du TM (suggéré automatiquement, modifiable)
                                            <input
                                              type="number"
                                              step="0.5"
                                              value={config.percentage ? Math.round(config.percentage * 1000) / 10 : ''}
                                              onChange={e => {
                                                const pct = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
                                                updateExerciseMethod(ti, exIdx, { ...methodEmom, percentage: pct / 100 });
                                              }}
                                              className="w-full bg-background/60 text-foreground rounded-lg px-2 py-1.5 text-sm text-center outline-none mt-1"
                                            />
                                          </label>
                                        </div>
                                        <p className="text-[10px] text-muted-foreground">
                                          <span className="text-primary font-bold">{getEmomWeight(methodEmom.trainingMax, config.percentage)}kg</span> × {config.repsPerMinute} chaque minute pendant {config.durationMinutes} min
                                        </p>
                                      </>
                                    );
                                  })()}
                                </div>
                              ) : null}
          </div>
        )
        }
      />
    );
  };

  return (
    <div className="space-y-2">
      {workoutTypes.map((type, ti) => {
        if (!visible(type)) return null;
        const isOpen = openTypes[type.id] ?? openIds.includes(type.id);
        const name = type.name || 'cette séance';
        const blocks = buildExerciseBlocks(type.exercises);
        return (
          <div key={type.id} data-session={type.id} className="glass-card px-3">
            <div className="flex items-center gap-2 min-h-[58px]">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: `hsl(${type.color})` }} />
              {renaming === type.id || !type.name ? (
                <input
                  autoFocus
                  value={type.name}
                  onChange={e => { setRenaming(type.id); patchType(ti, { name: e.target.value }); }}
                  onBlur={() => setRenaming(null)}
                  onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
                  className="flex-1 min-w-0 bg-secondary text-foreground rounded-lg px-2 min-h-[40px] text-base font-semibold outline-none"
                  placeholder="Nom de la séance"
                  aria-label="Nom de la séance"
                />
              ) : null}
              <button
                type="button"
                onClick={() => setOpenTypes(prev => ({ ...prev, [type.id]: !isOpen }))}
                className={`touch-target text-left ${renaming === type.id || !type.name ? 'px-2' : 'flex-1 min-w-0'}`}
                aria-expanded={isOpen}
                aria-label={`${isOpen ? 'Replier' : 'Ouvrir'} ${name}`}
              >
                {renaming !== type.id && type.name && <span className="block text-sm font-bold text-foreground truncate">{type.name}</span>}
                <span className="block text-xs text-muted-foreground">{type.exercises.length} exercice{type.exercises.length > 1 ? 's' : ''} {isOpen ? '▴' : '▾'}</span>
              </button>
              <Popover open={menu === type.id} onOpenChange={o => openMenu(o ? type.id : null)}>
                <PopoverTrigger className="touch-target flex items-center justify-center text-muted-foreground shrink-0" aria-label={`Réglages de la séance ${name}`}>
                  <MoreHorizontal size={18} />
                </PopoverTrigger>
                <PopoverContent align="end" className="w-60 p-1">
                  <button className={menuItem} onClick={() => { setRenaming(type.id); openMenu(null); }}>Modifier le nom</button>
                  <div className="grid grid-cols-4 gap-1 p-1">
                    {WORKOUT_COLORS.map((c, ci) => (
                      <button key={c} onClick={() => patchType(ti, { color: c })} className="min-h-[44px] flex items-center justify-center" aria-label={`Couleur ${WORKOUT_COLOR_NAMES[ci] || ci + 1}`} aria-pressed={type.color === c}>
                        <span className={`w-6 h-6 rounded-full border-2 ${type.color === c ? 'border-foreground' : 'border-transparent'}`} style={{ backgroundColor: `hsl(${c})` }} />
                      </button>
                    ))}
                  </div>
                  {programs.length > 1 && (
                    <label className={menuItem}>
                      Programme
                      <select value={type.programId ?? ''} onChange={e => patchType(ti, { programId: e.target.value })} className="ml-auto bg-secondary rounded-md text-xs py-1 max-w-[120px]" aria-label={`Programme de ${name}`}>
                        {programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </label>
                  )}
                  {activeProgramId && type.programId && type.programId !== activeProgramId && (
                    <button className={menuItem} onClick={() => { patchType(ti, { hidden: true }); openMenu(null); }}>Masquer</button>
                  )}
                  <button
                    className={`${menuItem} text-destructive font-bold`}
                    onClick={() => { openMenu(null); setConfirm({ title: 'Supprimer la séance ?', message: `« ${name} » sera retirée. Ton historique reste.`, label: 'Supprimer', run: () => onChange(workoutTypes.filter((_, i) => i !== ti)) }); }}
                  >
                    Supprimer la séance
                  </button>
                </PopoverContent>
              </Popover>
            </div>
            {isOpen && (
              <div className="pb-2">
                {type.exercises.length === 0 && renderEmpty?.(type)}
                <SortableList items={blocks} onReorder={(next: ExerciseBlock[]) => setExercises(ti, flattenBlocks(next, type.exercises))}>
                  {block => {
                    const pair = block.exerciseIds.map(id => type.exercises.find(e => e.id === id)).filter(Boolean) as Exercise[];
                    const rows = pair.map(x => <div key={x.id}>{renderLine(ti, x)}</div>);
                    return (
                      <div className="flex items-start gap-2 py-1">
                        <DragHandle className="mt-4" />
                        <div className="min-w-0 flex-1">
                          {block.isSuperset ? (
                            <div className="onb-superset" role="group" aria-label="Superset">
                              <span className="onb-superset-tag">Superset</span>
                              <div className="space-y-1">{rows}</div>
                            </div>
                          ) : rows}
                        </div>
                      </div>
                    );
                  }}
                </SortableList>
                <button onClick={() => addExercise(ti)} className="w-full touch-target border-t border-border text-accent-blue text-sm font-bold flex items-center justify-center gap-1">
                  <Plus size={14} /> Ajouter un exercice
                </button>
              </div>
            )}
          </div>
        );
      })}
      {confirm && (
        <div className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-6" role="alertdialog" aria-label={confirm.title}>
          <div className="glass-card bg-card p-4 w-full max-w-xs">
            <h3 className="font-bold text-foreground mb-1">{confirm.title}</h3>
            <p className="text-sm text-muted-foreground mb-4">{confirm.message}</p>
            <div className="grid grid-cols-2 gap-2">
              <button className="touch-target rounded-xl bg-secondary" onClick={() => setConfirm(null)}>Annuler</button>
              <button className="touch-target rounded-xl bg-destructive text-destructive-foreground font-bold" onClick={() => { confirm.run(); setConfirm(null); }}>{confirm.label}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SessionList;
