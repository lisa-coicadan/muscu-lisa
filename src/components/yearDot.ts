import type { CSSProperties } from 'react';
import type { YearDay } from '@/lib/yearView';

const color = (name: string) => `hsl(var(--${name}))`;

/** Un jour de l'année : muscu en rose, cardio en bleu, les deux moitié-moitié, prévu en contour. */
export function dotStyle(day: YearDay | undefined, future: boolean): CSSProperties {
  const strength = color(day?.deload ? 'warning' : 'primary');
  if (day?.strength && day.cardio) return { background: `linear-gradient(135deg, ${strength} 50%, ${color('accent-blue')} 50%)` };
  if (day?.strength) return { backgroundColor: strength };
  if (day?.cardio) return { backgroundColor: color('accent-blue') };
  if (day?.planned) return { background: 'none', boxShadow: `inset 0 0 0 2px ${color(day.planned === 'cardio' ? 'accent-blue' : 'primary')}` };
  return future ? { background: 'none', boxShadow: `inset 0 0 0 1px ${color('border')}` } : {};
}
