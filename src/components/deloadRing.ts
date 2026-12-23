import { DELOAD_CYCLE_WEEKS } from '@/lib/deload';

// Couleurs des parts de l'anneau (DeloadRing).
export const RING_EMPTY = 'hsl(var(--secondary))';
export const RING_DELOAD = 'hsl(var(--warning))';

/** Faites en gris, la semaine en cours en blanc, le deload (la dernière) en ambre. */
export const weekColor = (week: number) => (part: number): string => {
  if (part === DELOAD_CYCLE_WEEKS) return week >= DELOAD_CYCLE_WEEKS ? RING_DELOAD : 'hsl(var(--warning) / 0.4)';
  if (part < week) return 'hsl(var(--muted-foreground))';
  return part === week ? 'hsl(var(--foreground))' : RING_EMPTY;
};
