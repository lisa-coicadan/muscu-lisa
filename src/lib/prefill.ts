// Règles de préremplissage des séries en cours de séance.
import { SessionLog, SetLog } from './types';
import { getDropSetStage, ResolvedDropSetConfig } from './dropset';
import { applyBarbellFirstStage, getWarmupPercentages } from './warmup';
import { roundWeightSmart } from './weightRounding';
import { isBodyweightOptionalExercise } from './exerciseNormalize';

/** La série que « + Série » recopie : la dernière série de travail, jamais un drop set. */
export function setToCopy(own: SetLog[]): SetLog | undefined {
  return [...own].reverse().find(s => !s.dropSetStage && !s.isWarmup) ?? own[own.length - 1];
}

export interface ExerciseHistoryPrefill {
  /** Charge de chaque série de travail, dans l'ordre ; absente si la série n'a pas été réussie. */
  weights: (number | undefined)[];
  /** Baisse réalisée à chaque palier de drop set, la dernière fois sur ce type de séance. */
  dropRatios: number[];
  warmups: { weight: number; reps: number }[];
}

const succeeded = (s: SetLog) =>
  s.completed && !s.failed && !s.isTestMax && (s.weight > 0 || isBodyweightOptionalExercise(s.exerciseName));

/** La dernière fois que cet exercice a été réussi : sur ce type de séance, sinon n'importe où. */
export function lastPerformance(sessions: SessionLog[], typeId: string, name: string): ExerciseHistoryPrefill | undefined {
  const newestFirst = [...sessions].reverse().sort((a, b) => b.date.localeCompare(a.date));
  const has = (s: SessionLog) => s.sets.some(set => set.exerciseName === name && !set.dropSetStage && succeeded(set));
  const sameType = newestFirst.find(s => s.workoutTypeId === typeId && has(s));
  const session = sameType ?? newestFirst.find(has);
  if (!session) return undefined;

  const own = session.sets.filter(s => s.exerciseName === name && !s.isTestMax);
  const weights = own.filter(s => !s.isWarmup && !s.dropSetStage).map(s => (succeeded(s) ? s.weight : undefined));
  // Validés ou non : un échauffement fait sans le cocher revient quand même.
  const warmups = own.filter(s => s.isWarmup && (s.completed || s.weight > 0)).map(s => ({ weight: s.weight, reps: s.reps }));
  const dropRatios: number[] = [];
  if (sameType) {
    own.forEach((s, i) => {
      const previous = own[i - 1];
      if (!s.dropSetStage || !s.completed || !previous || !previous.weight) return;
      const ratio = (previous.weight - s.weight) / Math.abs(previous.weight);
      if (ratio > 0 && ratio < 1) dropRatios[s.dropSetStage - 1] ??= ratio;
    });
  }
  return { weights, dropRatios, warmups };
}

/** La charge de la série n° `position` ; à défaut, celle de la dernière série réussie. */
export function historyWeight(history: ExerciseHistoryPrefill | undefined, position: number): number | undefined {
  return history?.weights[position] ?? history?.weights.filter(w => w !== undefined).pop();
}

export interface DropRule {
  config: ResolvedDropSetConfig;
  ratios?: number[];
}

/** Charge d'un drop set, calculée depuis la ligne juste au-dessus ; reps depuis la série de travail. */
export function dropFrom(previousWeight: number, anchorReps: number, stage: number, { config, ratios = [] }: DropRule) {
  const stepPercentage = ratios[stage - 1] ?? ratios.filter(Boolean).pop() ?? config.stepPercentage;
  const { weight } = getDropSetStage(previousWeight, 0, 1, { stepPercentage, stepReps: 0 });
  // Sans objectif de reps (« max »), on n'en invente pas.
  const reps = anchorReps > 0 ? Math.max(1, anchorReps - config.stepReps * stage) : 0;
  return { weight, reps };
}

/** Recalcule les drop sets d'un exercice, sans toucher aux lignes validées ou saisies à la main. */
export function refreshDrops(sets: SetLog[], exerciseId: string, rule: DropRule, only?: Set<number>): SetLog[] {
  let anchor: SetLog | undefined;
  let previous: SetLog | undefined;
  let follow = false;
  return sets.map((s, i) => {
    if (s.exerciseId !== exerciseId || s.isWarmup) return s;
    if (!s.dropSetStage) {
      anchor = previous = s;
      follow = !only || only.has(i);
      return s;
    }
    if (!anchor || !previous || !follow) return s;
    const next = dropFrom(previous.weight, anchor.reps, s.dropSetStage, rule);
    previous = s.completed ? s : {
      ...s,
      weight: s.manualWeight ? s.weight : next.weight,
      reps: s.manualReps ? s.reps : next.reps,
    };
    return previous;
  });
}

/**
 * Une charge ou des reps modifiées à la main : le même écart se répercute sur les séries
 * suivantes ni validées ni personnalisées, et leurs drop sets suivent.
 */
export function propagateEdit(
  sets: SetLog[], index: number, field: 'weight' | 'reps', before: number, rule: DropRule,
): SetLog[] {
  const edited = sets[index];
  const delta = edited ? edited[field] - before : 0;
  if (!delta) return sets;
  const mark = field === 'weight' ? 'manualWeight' : 'manualReps';
  const negativeAllowed = field === 'weight' && isBodyweightOptionalExercise(edited.exerciseName);
  const changed = new Set([index]);
  const next = sets.map((s, i) => {
    if (i === index) return { ...s, [mark]: true };
    if (i < index || edited.dropSetStage || s.exerciseId !== edited.exerciseId) return s;
    if (s.isWarmup || s.dropSetStage || s.isTestMax || s.completed || s[mark] || (field === 'reps' && s.amrap)) return s;
    changed.add(i);
    const value = Math.round((s[field] + delta) * 100) / 100;
    return { ...s, [field]: negativeAllowed ? value : Math.max(0, value) };
  });
  return edited.dropSetStage ? next : refreshDrops(next, edited.exerciseId, rule, changed);
}

/** Remplace les échauffements d'un exercice par ceux faits la dernière fois. */
export function withWarmups(sets: SetLog[], exerciseId: string, warmups: ExerciseHistoryPrefill['warmups']): SetLog[] {
  const model = sets.find(s => s.exerciseId === exerciseId);
  // Un superset n'a pas de bloc échauffement à l'écran.
  if (!model || model.supersetGroupId || warmups.length === 0) return sets;
  const rows: SetLog[] = warmups.map((w, i) => ({
    exerciseId, exerciseName: model.exerciseName, setNumber: i + 1, reps: w.reps, weight: w.weight,
    completed: false, isWarmup: true, equipment: model.equipment, unilateral: model.unilateral,
  }));
  const rest = sets.filter(s => !(s.exerciseId === exerciseId && s.isWarmup));
  const at = rest.findIndex(s => s.exerciseId === exerciseId);
  return [...rest.slice(0, at), ...rows, ...rest.slice(at)];
}

/**
 * Applique une nouvelle charge de travail série par série : démarrage et renommage. Les drop
 * sets sont recalculés ; sans échauffements connus, ceux déjà affichés suivent la charge.
 */
export function reweightExercise(
  sets: SetLog[], exerciseId: string, weightFor: (position: number) => number | undefined,
  { rule, barbell, warmups = [] }: { rule: DropRule; barbell: boolean; warmups?: ExerciseHistoryPrefill['warmups'] },
): SetLog[] {
  let position = 0;
  const working = sets.map(s => {
    if (s.exerciseId !== exerciseId || s.isWarmup || s.dropSetStage) return s;
    const weight = weightFor(position++);
    return s.completed || weight === undefined ? s : { ...s, weight };
  });
  const next = refreshDrops(working, exerciseId, rule);
  if (warmups.length > 0) return withWarmups(next, exerciseId, warmups);
  const count = next.filter(s => s.exerciseId === exerciseId && s.isWarmup).length;
  const top = next.find(s => s.exerciseId === exerciseId && !s.isWarmup)?.weight ?? 0;
  const rounded = getWarmupPercentages(count).map(p => roundWeightSmart(top * p));
  // Sans charge connue, pas de barre à vide inventée : tout reste à 0.
  const computed = barbell && top > 0 ? applyBarbellFirstStage(rounded) : rounded;
  let i = 0;
  return next.map(s => {
    if (s.exerciseId !== exerciseId || !s.isWarmup) return s;
    const weight = computed[i++];
    return s.completed ? s : { ...s, weight };
  });
}
