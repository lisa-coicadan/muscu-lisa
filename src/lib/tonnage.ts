import { BodyWeightLog, SetLog, calculate1RM } from './types';
import { bodyweightTonnageFraction } from './exerciseNormalize';
import { tonnageFactor } from './equipment';

// Resolves the bodyweight to use for a session on a given date: the most recent logged
// bodyweight ON OR BEFORE that date, never the current/latest one — so tonnage for past
// sessions stays stable when bodyweight is logged later, instead of being silently
// rewritten every time she weighs in. Falls back to the earliest available log if every
// log postdates the session (no data yet at that point in time): an approximate figure
// beats treating a bodyweight-driven exercise as if it carried no load at all.
export function resolveBodyWeightAtDate(logs: BodyWeightLog[] | undefined, date: string): number | undefined {
  if (!logs || logs.length === 0) return undefined;
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  let best: BodyWeightLog | undefined;
  for (const log of sorted) {
    if (log.date <= date) best = log;
    else break;
  }
  return (best ?? sorted[0]).weight;
}

// La dernière pesée ; deux le même jour : la dernière saisie.
export function latestBodyWeightLog(logs: BodyWeightLog[] | undefined): BodyWeightLog | undefined {
  return (logs ?? []).reduce<BodyWeightLog | undefined>((a, b) => (a && a.date > b.date ? a : b), undefined);
}

// Real kg moved for one set. For tractions/dips/pompes, `weight` is logged as an addition
// to (or, negative, an assistance against) bodyweight rather than the total load — see
// bodyweightTonnageFraction — so the effective load is bodyweight*fraction + weight,
// clamped at 0 (a heavily band-assisted rep can't move negative kg). Every other exercise
// logs `weight` as the total load already. `bodyWeightKg` should come from
// resolveBodyWeightAtDate for the set's own session date, not the current bodyweight.
// A unilateral set is logged once (one weight/reps pair) but physically performed on BOTH
// sides — the reps she typed are what one leg/arm did, not a shared total — so the real
// tonnage moved is double. Only tonnage counts this: e1RM/effective-load-at-1-rep stay
// per-side, since those describe per-rep intensity on one limb, not total volume.
export function computeSetTonnage(
  set: Pick<SetLog, 'weight' | 'reps' | 'exerciseName' | 'unilateral' | 'timed' | 'equipment'>,
  bodyWeightKg: number | undefined
): number {
  if (set.timed) return 0; // reps are seconds: no tonnage
  const fraction = bodyweightTonnageFraction(set.exerciseName);
  const effectiveWeight = fraction === 0 ? set.weight : Math.max(0, (bodyWeightKg ?? 0) * fraction + set.weight);
  const tonnage = effectiveWeight * set.reps;
  return tonnage * tonnageFactor(set);
}

// Estimated 1RM, expressed as a DELTA from bodyweight (0 = a strict bodyweight rep) so
// it reads on the same axis she already thinks in — added weight positive, assistance
// negative — rather than an absolute kg figure. This IS the same number used by
// HistoryEntry.e1rm and the France-record "niveau" ratio (src/lib/strengthStandards.ts,
// via ExerciseHistory.tsx/SessionSummary.tsx) — both consume this function directly, not
// a separate raw-calculate1RM path.
//
// Epley's rep-scaling is applied to the TRUE total effective load (bodyweight*fraction +
// weight), then the bodyweight contribution is subtracted back out for display — applying
// Epley directly to a negative (assisted) delta has no physical meaning, since the
// rep-difficulty of an assisted rep scales with the actual weight moved (bodyweight minus
// assistance), not with the assistance amount alone.
export function computeBodyweightAdjustedE1RM(
  set: Pick<SetLog, 'weight' | 'reps' | 'exerciseName' | 'timed'>,
  bodyWeightKg: number | undefined
): number {
  if (set.timed) return 0; // reps are seconds: no 1RM
  const fraction = bodyweightTonnageFraction(set.exerciseName);
  if (fraction === 0) return calculate1RM(set.weight, set.reps);
  const bwContribution = (bodyWeightKg ?? 0) * fraction;
  const effectiveLoad = bwContribution + set.weight;
  return Math.round((calculate1RM(effectiveLoad, set.reps) - bwContribution) * 10) / 10;
}

// Total absolute load actually moved for a genuine 1-rep max (a TESTED 1RM, not an
// estimate — no Epley extrapolation needed, the set itself IS the 1RM). For tractions/dips
// lestés, `weight` is logged as a delta from bodyweight, so the real load a true 1RM
// represents is bodyweight*fraction + weight, same as computeSetTonnage/
// computeBodyweightAdjustedE1RM above — everywhere else `weight` already is the total load.
export function computeEffectiveLoadAtOneRep(
  set: Pick<SetLog, 'weight' | 'exerciseName'>,
  bodyWeightKg: number | undefined
): number {
  const fraction = bodyweightTonnageFraction(set.exerciseName);
  if (fraction === 0) return set.weight;
  return Math.round(((bodyWeightKg ?? 0) * fraction + set.weight) * 10) / 10;
}

// Inverse de computeEffectiveLoadAtOneRep, pour l'affichage : un vrai 1RM est stocké en
// charge totale, mais se lit comme tout le reste de l'app (« pdc +11,2 kg » pour tractions,
// dips et muscle up). Le poids du corps retiré est celui de la date du test. Sans effet
// pour les autres mouvements.
export function trueOneRepMaxDisplayWeight(
  entry: { weight: number; date: string; exerciseName: string },
  logs: BodyWeightLog[] | undefined
): number {
  const fraction = bodyweightTonnageFraction(entry.exerciseName);
  if (fraction === 0) return entry.weight;
  return Math.round((entry.weight - (resolveBodyWeightAtDate(logs, entry.date) ?? 0) * fraction) * 10) / 10;
}

// Meilleure série réussie selon `score`. Une tentative ratée reste « completed » (elle a été
// tentée) mais n'est jamais une performance, pas plus qu'un échauffement : ni 1RM affiché, ni comparaison de progression.
export function bestSuccessfulSet<T extends Pick<SetLog, 'failed' | 'isWarmup'>>(sets: T[], score: (set: T) => number): T | undefined {
  return sets
    .filter(s => !s.failed && !s.isWarmup)
    .reduce<T | undefined>((best, s) => (best === undefined || score(s) > score(best) ? s : best), undefined);
}

// LA règle de tonnage d'une séance, la même sur tous les écrans : séries cochées, hors
// échauffement et hors tentatives ratées. Ne jamais refiltrer à la main ailleurs.
export function computeSessionTonnage(sets: SetLog[], bodyWeightKg: number | undefined): number {
  return sets
    .filter(s => s.completed && !s.isWarmup && !s.failed)
    .reduce((sum, s) => sum + computeSetTonnage(s, bodyWeightKg), 0);
}
