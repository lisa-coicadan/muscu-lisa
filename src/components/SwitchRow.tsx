import { ReactNode } from 'react';

interface SwitchRowProps {
  icon: ReactNode;
  label: string;
  /** Nom complet pour les lecteurs d'écran. */
  ariaLabel?: string;
  on: boolean;
  onToggle: () => void;
}

// Un réglage qui s'allume et s'éteint, dans « ⋯ » : symbole, nom, interrupteur.
const SwitchRow = ({ icon, label, ariaLabel, on, onToggle }: SwitchRowProps) => (
  <button type="button" role="switch" aria-checked={on} aria-label={ariaLabel} onClick={onToggle}
    className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-foreground active:bg-accent-blue/20">
    <span className={`shrink-0 ${on ? 'text-accent-blue' : ''}`}>{icon}</span>
    <span className="flex-1">{label}</span>
    <span aria-hidden className={`flex h-7 w-[46px] shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? 'bg-success' : 'bg-foreground/15'}`}>
      <span className={`h-6 w-6 rounded-full bg-foreground transition-transform ${on ? 'translate-x-[18px]' : ''}`} />
    </span>
  </button>
);

export default SwitchRow;
