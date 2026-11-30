import { ReactNode, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

export interface ExerciseMenuAction {
  key: string;
  label: string;
  /** Nom complet pour les lecteurs d'écran, quand le libellé visible est plus court. */
  ariaLabel?: string;
  icon: ReactNode;
  onSelect: () => void;
  /** Réglage actuellement en cours (mode activé, note présente…). */
  active?: boolean;
  /** L'action s'active et se désactive (drop set, panneau) : annoncée comme une bascule. */
  toggle?: boolean;
  /** Valeur à garder visible menu fermé, ex. « RPE 7/10 ». */
  detail?: string;
}

interface ExerciseMenuProps {
  /** Nom du bouton « ⋯ », ex. « Options de Dips lestés ». */
  label: string;
  actions: ExerciseMenuAction[];
  /** Valeur en lecture seule à afficher à côté du bouton (RPE moyen d'un exercice Force). */
  summary?: string;
  /** Contenu placé sur la même ligne, avant le bouton (titre d'une carte). */
  children?: ReactNode;
  className?: string;
}

// Menu « ⋯ » d'une carte d'exercice : range les actions secondaires pour alléger la carte.
// La liste se déplie dans la carte (pas en flottant) pour ne jamais être rognée par le
// `glass-card`. Menu fermé, un point et les valeurs en cours signalent ce qui est réglé :
// ranger un bouton ne doit pas cacher son état.
const ExerciseMenu = ({ label, actions, summary, children, className = 'mb-1' }: ExerciseMenuProps) => {
  const [open, setOpen] = useState(false);
  const hasActive = actions.some(a => a.active);
  const details = [summary, ...actions.map(a => a.detail)].filter(Boolean);

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2">
        {children}
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {details.length > 0 && (
            <span className="text-[11px] font-mono text-accent-blue">{details.join(' · ')}</span>
          )}
          <button
            type="button"
            onClick={() => setOpen(v => !v)}
            className="touch-target relative inline-flex items-center justify-center rounded-lg text-muted-foreground active:text-foreground"
            aria-label={label}
            aria-expanded={open}
          >
            <MoreHorizontal size={20} />
            {hasActive && (
              <span data-active-dot aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent-blue" />
            )}
          </button>
        </div>
      </div>
      {open && (
        <ul className="ml-auto mb-2 w-full max-w-[16rem] rounded-xl border border-border bg-secondary p-1">
          {actions.map(action => (
            <li key={action.key}>
              <button
                type="button"
                onClick={() => { setOpen(false); action.onSelect(); }}
                className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm active:bg-accent-blue/20 ${
                  action.active ? 'text-accent-blue' : 'text-foreground'
                }`}
                aria-label={action.ariaLabel}
                aria-pressed={action.toggle ? !!action.active : undefined}
              >
                {action.icon}
                <span className="flex-1">{action.label}</span>
                {action.detail && <span className="text-xs font-mono">{action.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ExerciseMenu;
