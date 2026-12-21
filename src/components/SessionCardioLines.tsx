import type { SessionCardio, SessionLog } from '@/lib/types';
import { cardioDetail, lastSameMachine, machineLabel, vsLast } from '@/lib/sessionCardio';
import { formatCardioDuration } from '@/lib/cardio';
import { MACHINE_ICONS } from './SessionCardioSheet';

// Le cardio d'une séance terminée (bilan, détail, séance d'un ami) : machine, mesure, durée et
// écart avec la dernière fois, en gris : plus long n'est pas forcément mieux.
const SessionCardioLines = ({ list, earlier = [] }: { list: SessionCardio[]; earlier?: SessionLog[] }) => (
  <ul className="space-y-3">
    {list.map((c, i) => {
      const Icon = MACHINE_ICONS[c.machine] ?? MACHINE_ICONS.Autre;
      const compared = vsLast(c, lastSameMachine(earlier, c));
      return (
        <li key={c.id ?? i} className="flex items-center gap-3">
          <Icon size={18} className="shrink-0 text-accent-blue" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-foreground">{machineLabel(c)}</span>
            {cardioDetail(c) && <span className="block text-xs text-muted-foreground">{cardioDetail(c)}</span>}
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-sm font-bold tabular-nums text-foreground">{formatCardioDuration(c.durationMinutes)}</span>
            {compared && <span className="block text-xs text-muted-foreground">{compared}</span>}
          </span>
        </li>
      );
    })}
  </ul>
);

export default SessionCardioLines;
