import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { DragHandle } from './SortableBlock';

interface ExerciseRowProps {
  name: string;
  /** « 3 × 10 », puis « 1/3 » dès qu'une série est faite. */
  detail: ReactNode;
  done: boolean;
  onOpen: () => void;
}

// Un exercice replié sur une ligne ; le toucher l'ouvre et replie l'autre.
const ExerciseRow = ({ name, detail, done, onOpen }: ExerciseRowProps) => (
  <div className="glass-card flex items-center pl-3">
    <DragHandle />
    <button type="button" onClick={onOpen} aria-expanded={false} aria-label={`Ouvrir ${name}${done ? ', terminé' : ''}`} className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2 pl-2 pr-3 text-left">
      <span className={`line-clamp-2 min-w-0 flex-1 text-sm font-semibold ${done ? 'text-muted-foreground' : 'text-foreground'}`}>{name}</span>
      {!done && <span className="shrink-0 font-mono text-xs text-muted-foreground">{detail}</span>}
      <span aria-hidden className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full ${done ? 'bg-success/20 text-success' : 'border border-muted-foreground/40'}`}>
        {done && <Check size={13} strokeWidth={3} />}
      </span>
    </button>
  </div>
);

export default ExerciseRow;
