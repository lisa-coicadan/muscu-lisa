import { LEVEL_LABELS, LEVEL_ORDER, type LevelKey } from '@/lib/strengthStandards';

/** Les cinq barres du niveau. Au-dessus de la dernière verte : ce qu'il faut pour passer au niveau suivant. */
const LevelBars = ({ level, target }: { level: LevelKey; target?: string | null }) => {
  const rank = LEVEL_ORDER.indexOf(level);
  const next = LEVEL_ORDER[rank + 1];
  return (
    <div className="mt-3 grid grid-cols-5 gap-1">
      {next && target && (
        <p style={{ gridColumn: rank + 1 }} className={`flex whitespace-nowrap text-xs font-semibold tabular-nums text-foreground ${rank ? 'justify-end' : ''}`}>
          <span className="sr-only">{LEVEL_LABELS[next].name} à </span>{target}
        </p>
      )}
      {LEVEL_ORDER.map((l, i) => <span key={l} aria-hidden="true" style={{ gridColumn: i + 1, gridRow: 2 }} className={`h-1.5 rounded-full ${i <= rank ? 'bg-success' : 'bg-foreground/15'}`} />)}
    </div>
  );
};

export default LevelBars;
