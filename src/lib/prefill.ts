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
  /** Jour de la séance reprise (AAAA-MM-JJ). */
  date: string;
  /** Charge de chaque série de travail, dans l'ordre, réussie ou non. */
  weights: (number | undefined)[];
  /** Ce qu'il faut savoir d'une série reprise : « ratée (6 reps) », « non validée ». */
  notes: (string | undefined)[];
  /** Baisse réalisée à chaque palier de drop set, la dernière fois sur ce type de séance. */
  dropRatios: number[];
  warmups: { weight: number; reps: number }[];
  /** Reprise d'une séance de deload : charges déjà allégées. */
  deload?: boolean;
}

const succeeded = (s: SetLog) =>
  s.completed && !s.failed && !s.isTestMax && (s.weight > 0 || isBodyweightOptionalExercise(s.exerciseName));

/**
 * Une jambe ou un bras à la fois, la charge n'est pas la même : on ne reprend que la même variante.
 * Jamais faite, on prend ce qu'il y a. `unilateral` absent : peu importe.
 */
export function sameSide(sessions: SessionLog[], name: string, unilateral?: boolean): (s: SetLog) => boolean {
  if (unilateral === undefined) return () => true;
  const same = (s: SetLog) => !!s.unilateral === unilateral;
  const known = sessions.some(x => x.sets.some(s => s.exerciseName === name && !s.otherMachine && !s.dropSetStage && !s.isWarmup && succeeded(s) && same(s)));
  return known ? same : () => true;
}

/** La dernière fois que cet exercice a été réussi : sur ce type de séance, sinon n'importe où. */
export function lastPerformance(sessions: SessionLog[], typeId: string, name: string, unilateral?: boolean): ExerciseHistoryPrefill | undefined {
  const newestFirst = [...sessions].reverse().sort((a, b) => b.date.localeCompare(a.date));
  const side = sameSide(sessions, name, unilateral);
  const has = (s: SessionLog) => s.sets.some(set => set.exerciseName === name && side(set) && !set.dropSetStage && !set.otherMachine && succeeded(set));
  // Les charges allégées d'un deload ne deviennent pas la référence, sauf s'il n'y a qu'elles.
  const usual = newestFirst.filter(s => !s.isDeload);
  const pool = usual.some(has) ? usual : newestFirst;
  const sameType = pool.find(s => s.workoutTypeId === typeId && has(s));
  const session = sameType ?? pool.find(has);
  if (!session) return undefined;

  const own = session.sets.filter(s => s.exerciseName === name && side(s) && !s.isTestMax && !s.otherMachine);
  const working = own.filter(s => !s.isWarmup && !s.dropSetStage);
  const weights = working.map(s => (s.weight !== 0 || isBodyweightOptionalExercise(s.exerciseName) ? s.weight : undefined));
  // Validée avec moins de reps que prévu au démarrage : ratée aussi, sans rien à toucher.
  const planned = session.plan?.find(p => p.exerciseId === own[0]?.exerciseId)?.reps ?? [];
  const notes = working.map((s, i) => {
    if (s.failed) return `ratée (${s.reps} reps)`;
    if (!s.completed) return 'non validée';
    const target = planned[i];
    return target && !s.amrap && !s.timed && s.reps < target ? `ratée (${s.reps} reps sur ${target})` : undefined;
  });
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
  return { date: session.date, weights, notes, dropRatios, warmups, ...(session.isDeload ? { deload: true } : {}) };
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
 * Une charge ou des reps modifiées à la main : les séries suivantes qui avaient la même valeur
 * suivent, si elles ne sont ni validées ni personnalisées ; leurs drop sets aussi.
 */
export function propagateEdit(
  sets: SetLog[], index: number, field: 'weight' | 'reps', before: number, rule: DropRule,
): SetLog[] {
  const edited = sets[index];
  if (!edited || edited[field] === before) return sets;
  const mark = field === 'weight' ? 'manualWeight' : 'manualReps';
  const changed = new Set([index]);
  const next = sets.map((s, i) => {
    if (i === index) return { ...s, [mark]: true };
    if (i < index || edited.dropSetStage || s.exerciseId !== edited.exerciseId) return s;
    if (s.isWarmup || s.dropSetStage || s.isTestMax || s.completed || s[mark] || (field === 'reps' && s.amrap)) return s;
    if (s[field] !== before) return s;
    changed.add(i);
    return { ...s, [field]: edited[field] };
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
