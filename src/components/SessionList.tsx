import { useRef, useState } from 'react';
import UndoToast from './UndoToast';
import { WorkoutType, Exercise, ExerciseMethod, ExerciseEquipment, EQUIPMENT_LABELS, Program, WORKOUT_COLORS } from '@/lib/types';
import { countExerciseBlocks, linkSuperset, unlinkSuperset, buildExerciseBlocks, flattenBlocks, ExerciseBlock } from '@/lib/superset';
import { setFiveThreeOneWeek } from '@/lib/531';
import { getEmomConfig, getEmomWeight, getDefaultEmomPercentage } from '@/lib/emom';
import { getClusterConfig, getMiniSeriesWeight, CLUSTER_PRESETS } from '@/lib/cluster';
import { estimateOneRepMax, estimateTrainingMax } from '@/lib/trainingMax';
import { detectEquipmentFromName, detectUnilateralFromName } from '@/lib/exerciseNormalize';
import { Plus, Trash2, Link2Off, Zap, Timer, Clock, Check, Calculator, TrendingDown, TrendingUp, Infinity as InfinityIcon, Pencil, X, ChevronDown, Repeat, MoreHorizontal } from 'lucide-react';
import { repsUnit } from '@/lib/timedExercise';
import { SortableList, DragHandle } from './SortableBlock';
import ExerciseCard, { SupersetBlock, type CardFlag } from './ExerciseCard';
import MethodDialog from './MethodDialog';
import Collapse from './Collapse';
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
  const [removed, setRemoved] = useState<{ type: WorkoutType; index: number; name: string } | null>(null);
  const removedTimer = useRef<ReturnType<typeof setTimeout>>();
  const [confirm, setConfirm] = useState<{ title: string; message: string; label: string; run: () => void } | null>(null);
  // Méthode qu'on vient d'ajouter et pas encore validée : fermer sans valider l'annule.
  const [freshMethod, setFreshMethod] = useState<string | null>(null);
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

  const renderLine = (ti: number, ex: Exercise, inBlock = false) => {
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
      const trainingMax = lastKnownTM[ex.id] ?? 0;
      updateExerciseMethod(ti, ei, kind === '531' ? { type: '531', trainingMax, currentCycle: 1, currentWeek: 1, increment: 2.5 } : kind === 'emom' ? { type: 'emom', trainingMax, durationMinutes: 10, repsPerMinute: 3 } : { type: kind, trainingMax });
      setFreshMethod(ex.id);
      setMethodOpen(ex.id);
      openMenu(null);
    };

    const setFlag = (flag: CardFlag, on: boolean) => {
      if (flag === 'dropset') updateExercise(ti, ei, 'dropSet', (on ? {} : undefined) as never);
      else if (flag === 'unilateral') updateExercise(ti, ei, 'unilateral', on || undefined);
      else setExercises(ti, type.exercises.map((e, i) => (i === ei ? { ...e, timed: on || undefined, reps: 0, amrap: undefined } : e)));
    };
    const removeMethod = () => {
      if (method) setLastKnownTM(prev => ({ ...prev, [ex.id]: method.trainingMax }));
      updateExerciseMethod(ti, ei, undefined);
    };

    return (
      <ExerciseCard
        context="settings"
        bare={inBlock}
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
        onMethodTap={!simple && method ? () => setMethodOpen(methodOpen === ex.id ? null : ex.id) : undefined}
        methodOpen={methodOpen === ex.id}
        below={!simple && method && (
          <MethodDialog
            open={methodOpen === ex.id}
            exercise={ex}
            filledInitially={false}
            onChange={next => updateExerciseMethod(ti, ei, next)}
            onWeekCycle={(week, cycle) => correctFiveThreeOneWeek(ex, week, cycle)}
            onValidate={() => { setMethodOpen(null); setFreshMethod(null); }}
            onDismiss={() => { setMethodOpen(null); if (freshMethod === ex.id) { setFreshMethod(null); removeMethod(); } }}
          />
        )}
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
        const naming = renaming === type.id || !type.name;
        return (
          <div key={type.id} data-session={type.id} className="glass-card px-3">
            <div className="flex items-center gap-1 min-h-[58px]">
              {/* Couleur : le rond et son crayon ouvrent le choix (et la suppression de la séance). */}
              <Popover open={menu === type.id} onOpenChange={o => openMenu(o ? type.id : null)}>
                <PopoverTrigger className="touch-target flex shrink-0 items-center gap-1 text-muted-foreground" aria-label={`Réglages de la séance ${name}`}>
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: `hsl(${type.color})` }} />
                  <Pencil size={12} />
                </PopoverTrigger>
                <PopoverContent align="start" className="w-60 p-1">
                  <div className="grid grid-cols-4 gap-1 p-1">
                    {WORKOUT_COLORS.map((c, ci) => (
                      <button key={c} onClick={() => patchType(ti, { color: c })} className="min-h-[44px] flex items-center justify-center" aria-label={`Couleur ${WORKOUT_COLOR_NAMES[ci] || ci + 1}`} aria-pressed={type.color === c}>
                        <span className={`w-6 h-6 rounded-full border-2 ${type.color === c ? 'border-foreground' : 'border-transparent'}`} style={{ backgroundColor: `hsl(${c})` }} />
                      </button>
                    ))}
                  </div>
                  {activeProgramId && type.programId && type.programId !== activeProgramId && (
                    <button className={menuItem} onClick={() => { patchType(ti, { hidden: true }); openMenu(null); }}>Masquer</button>
                  )}
                  <button
                    className={`${menuItem} text-destructive font-bold`}
                    onClick={() => {
                      openMenu(null);
                      setRemoved({ type, index: ti, name });
                      onChange(workoutTypes.filter((_, i) => i !== ti));
                      clearTimeout(removedTimer.current);
                      removedTimer.current = setTimeout(() => setRemoved(null), 6000);
                    }}
                  >
                    Supprimer la séance
                  </button>
                </PopoverContent>
              </Popover>
              {/* Le titre se modifie en le touchant. */}
              {naming ? (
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
              ) : (
                <button type="button" onClick={() => setRenaming(type.id)} className="touch-target min-w-0 max-w-[60%] truncate text-left text-sm font-bold text-foreground" aria-label={`Renommer la séance ${name}`}>{type.name}</button>
              )}
              <button
                type="button"
                onClick={() => setOpenTypes(prev => ({ ...prev, [type.id]: !isOpen }))}
                className="touch-target flex min-w-[56px] flex-1 items-center justify-end gap-1 text-xs text-muted-foreground"
                aria-expanded={isOpen}
                aria-label={`${isOpen ? 'Replier' : 'Ouvrir'} ${name}`}
              >
                {countExerciseBlocks(type.exercises)} exercice{countExerciseBlocks(type.exercises) > 1 ? 's' : ''}
                <ChevronDown size={16} className={`transition-transform duration-300 motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>
            <Collapse open={isOpen}>
              <div className="pb-2">
                {type.exercises.length === 0 && renderEmpty?.(type)}
                <SortableList items={blocks} onReorder={(next: ExerciseBlock[]) => setExercises(ti, flattenBlocks(next, type.exercises))}>
                  {block => {
                    const pair = block.exerciseIds.map(id => type.exercises.find(e => e.id === id)).filter(Boolean) as Exercise[];
                    const rows = pair.map(x => <div key={x.id}>{renderLine(ti, x, block.isSuperset)}</div>);
                    return (
                      <div className="flex items-start gap-2 py-1">
                        <DragHandle className="mt-4" />
                        <div className="min-w-0 flex-1">{block.isSuperset ? <SupersetBlock>{rows}</SupersetBlock> : rows}</div>
                      </div>
                    );
                  }}
                </SortableList>
                <button onClick={() => addExercise(ti)} className="w-full touch-target border-t border-border text-accent-blue text-sm font-bold flex items-center justify-center gap-1">
                  <Plus size={14} /> Ajouter un exercice
                </button>
              </div>
            </Collapse>
          </div>
        );
      })}
      <UndoToast
        open={!!removed}
        message={`Séance ${removed?.name ?? ''} supprimée`}
        onUndo={() => { if (removed && !workoutTypes.some(t => t.id === removed.type.id)) onChange([...workoutTypes.slice(0, removed.index), removed.type, ...workoutTypes.slice(removed.index)]); clearTimeout(removedTimer.current); setRemoved(null); }}
      />
      {confirm && (
        <div className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-6 animate-fade-in" role="alertdialog" aria-label={confirm.title}>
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
