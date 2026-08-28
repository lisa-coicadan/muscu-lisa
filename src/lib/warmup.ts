// Warm-up ramp protocol supplied by Lisa (coach guidance): the percentage of each stage
// depends on the TOTAL number of warm-up sets planned, not just its position — going from
// 3 to 4 warm-ups shifts every stage's percentage, it doesn't just add a new one at the end.
const WARMUP_TABLE: Record<number, number[]> = {
  1: [0.5],
  2: [0.45, 0.7],
  3: [0.4, 0.6, 0.8],
  4: [0.35, 0.55, 0.75, 0.9],
  5: [0.3, 0.45, 0.6, 0.75, 0.9],
};

const MAX_TABLE_STAGES = 5;

// Beyond the supplied protocol (5 stages) there's no established guidance — keep the
// 5-stage ramp shape and hold at 90% for any further stage rather than inventing a curve.
export function getWarmupPercentages(totalCount: number): number[] {
  if (totalCount <= 0) return [];
  if (totalCount <= MAX_TABLE_STAGES) return WARMUP_TABLE[totalCount];
  return [...WARMUP_TABLE[MAX_TABLE_STAGES], ...Array(totalCount - MAX_TABLE_STAGES).fill(0.9)];
}

// An empty Olympic barbell weighs 20kg — universal practice is to start ANY barbell
// warm-up with just the bar, no matter how heavy the working weight ends up being
// (nobody skips straight to a loaded bar).
export const BARBELL_WEIGHT_KG = 20;

// Forces the first warm-up stage to exactly the empty bar for a barbell exercise —
// unconditionally, even when the plain percentage calculation would already have put it
// above 20kg. Every OTHER stage is left completely untouched: same WARMUP_TABLE
// percentages, same roundWeightSmart rounding as every other exercise in the app — no
// separate rounding scheme, no re-interpolation of the whole ramp. An earlier version
// tried to re-spread every stage between the bar and the working weight, which (a)
// invented a new "nearest 2.5kg" rounding rule instead of reusing the one already
// established for 531/cluster/emom, and (b) pinned the heaviest stage to whatever
// anchor it used, which broke the moment the stage count changed. Overriding only the
// first stage avoids both problems entirely.
export function applyBarbellFirstStage(roundedWeights: number[]): number[] {
  if (roundedWeights.length === 0) return roundedWeights;
  return [BARBELL_WEIGHT_KG, ...roundedWeights.slice(1)];
}

// STARTING stage count offered the first time she taps "+ Échauffement" for an exercise —
// after that, + only ever appends one more (blank) rather than recomputing this. Scales
// with the working weight itself: a heavier lift benefits from more graduated steps
// between a light first rep and the work set; a light one doesn't need many. Round-number
// thresholds, proposed as a starting point — meant to be sanity-checked against a real
// coach's input (see WARMUP_TABLE's own "supplied by Lisa" provenance above), not treated
// as exact science.
export function getRecommendedWarmupCount(workingWeight: number): number {
  if (workingWeight <= 20) return 1;
  if (workingWeight <= 50) return 2;
  if (workingWeight <= 90) return 3;
  if (workingWeight <= 130) return 4;
  return 5;
}
