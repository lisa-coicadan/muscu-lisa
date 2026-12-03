import type { SetLog } from './types';

// Time-based exercises (plank, hang…) reuse the `reps` field to hold SECONDS, flagged by
// `timed` on the Exercise and on each SetLog. This keeps every reps-driven flow (set rows,
// copy-last-set, history) working unchanged; only maths on reps (tonnage, e1RM, PR) skips
// timed sets, and displays switch unit through the helpers below.
export const formatRepsOrTime = (set: Pick<SetLog, 'reps' | 'timed'>): string =>
  set.timed ? `${set.reps} s` : String(set.reps);
