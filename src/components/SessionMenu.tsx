import { useState } from 'react';
import { Dumbbell, LogOut, Minus, PanelBottom, Plus, SlidersHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SwitchRow from './SwitchRow';
import { formatClock, stepRest } from '@/lib/sessionDock';

interface SessionMenuProps {
  rest: number;
  /** Présent quand la séance mêle force et autres exercices (mode Complet) : une 2e ligne. */
  forceRest?: number;
  onForceRestChange?: (seconds: number) => void;
  onRestChange: (seconds: number) => void;
  dockOpen: boolean;
  onDockChange: (open: boolean) => void;
  /** Absent quand la séance n'a rien à tester. */
  onTestMax?: () => void;
  onAbandon: () => void;
}

const row = 'flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm active:bg-accent-blue/20';

// Réglages de la séance (les curseurs, en haut) : seulement ce qui sert rarement.
const SessionMenu = ({ rest, onRestChange, forceRest, onForceRestChange, dockOpen, onDockChange, onTestMax, onAbandon }: SessionMenuProps) => {
  const [open, setOpen] = useState(false);
  const then = (action: () => void) => () => { setOpen(false); action(); };
  const step = 'touch-target grid place-items-center rounded-lg bg-background/60 text-accent-blue';
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Options de la séance" className="touch-target -mr-2 inline-flex items-center justify-center rounded-full text-muted-foreground data-[state=open]:bg-accent-blue/15 data-[state=open]:text-accent-blue">
          <SlidersHorizontal size={20} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={16} onCloseAutoFocus={e => e.preventDefault()}
        className="w-72 rounded-xl border-border bg-secondary p-1 shadow-[0_12px_32px_-8px_hsl(0_0%_0%/0.7)]">
        {[
          { label: 'Repos par défaut', value: rest, change: onRestChange, what: 'de repos' },
          ...(forceRest === undefined ? [] : [{ label: 'Repos en force', value: forceRest, change: onForceRestChange!, what: 'de repos en force' }]),
        ].map(({ label, value, change, what }) => (
          <div key={label} className="flex items-center gap-1 border-b border-border/70 py-1 pl-3 pr-1" role="group" aria-label={label}>
            <span className="flex-1 text-sm text-foreground">{label}</span>
            <button type="button" className={step} aria-label={`15 secondes ${what} en moins`} onClick={() => change(stepRest(value, -1))}><Minus size={16} aria-hidden /></button>
            <span className="w-12 text-center font-mono text-sm font-semibold text-foreground" aria-live="polite">{formatClock(value)}</span>
            <button type="button" className={step} aria-label={`15 secondes ${what} en plus`} onClick={() => change(stepRest(value, 1))}><Plus size={16} aria-hidden /></button>
          </div>
        ))}
        <SwitchRow icon={<PanelBottom size={16} aria-hidden />} label="« Série en cours » en bas" on={dockOpen} onToggle={() => onDockChange(!dockOpen)} />
        {onTestMax && (
          <button type="button" className={`${row} text-foreground`} aria-label="Jour de test — tester un 1RM" onClick={then(onTestMax)}>
            <Dumbbell size={16} aria-hidden /> Tester un 1RM
          </button>
        )}
        <button type="button" className={`${row} border-t border-border/70 text-destructive`} onClick={then(onAbandon)}>
          <LogOut size={16} aria-hidden /> Abandonner la séance
        </button>
      </PopoverContent>
    </Popover>
  );
};

export default SessionMenu;
