import { Fragment, type ReactNode } from 'react';
import FitLine from './FitLine';
import { supersetRows } from '@/lib/superset';
import { formatRepsOrTime } from '@/lib/timedExercise';
import { formatWeightDisplay } from '@/lib/exerciseNormalize';
import type { SetLog } from '@/lib/types';

export type NamedSets = [name: string, sets: SetLog[]];

export const Plus = () => <span className="font-normal text-muted-foreground"> + </span>;

/** « A + B » : le superset porte les deux noms, comme un seul exercice. */
export const SupersetTitle = ({ names }: { names: string[] }) => (
  <FitLine min={9} wrap>{names.map((n, i) => <Fragment key={n}>{i > 0 && <Plus />}{n}</Fragment>)}</FitLine>
);

/** Une ligne par tour, les deux exercices côte à côte : « Série 1   15 × 6 kg + 12 × 23 kg ». */
export const SupersetSeries = ({ a, b, rowClass, valueClass = '' }: { a: NamedSets; b: NamedSets; rowClass: string; valueClass?: string }) => {
  const side = (name: string, set?: SetLog): ReactNode => set
    ? <span className={set.failed ? 'text-muted-foreground' : 'text-foreground'}>{formatRepsOrTime(set)} × {formatWeightDisplay(set.weight, name)}</span>
    : <span className="text-muted-foreground">–</span>;
  return (
    <>
      {supersetRows(a[1], b[1]).map(row => (
        <div key={row.label + (row.a?.setNumber ?? '') + (row.b?.setNumber ?? '')} data-superset-row className={`${rowClass} gap-2`}>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="text-xs text-muted-foreground">{row.label}</span>
            {(row.a?.failed || row.b?.failed) && <span className="text-[10px] font-bold text-destructive bg-destructive/15 px-1.5 py-0.5 rounded-full">Raté</span>}
          </span>
          <FitLine className={`flex-1 text-right tabular-nums ${valueClass}`}>{side(a[0], row.a)}<Plus />{side(b[0], row.b)}</FitLine>
        </div>
      ))}
    </>
  );
};
