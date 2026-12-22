import { ButtonHTMLAttributes, forwardRef } from 'react';

interface CardChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Ambre = conseil ; gris sinon. */
  tone?: 'plain' | 'tip';
}

// Pastille d'une carte d'exercice : basse à l'œil, mais 44 px de haut sous le doigt.
const CardChip = forwardRef<HTMLButtonElement, CardChipProps>(({ tone = 'plain', className = '', children, ...props }, ref) => (
  <button ref={ref} type="button" {...props} className={`group/chip inline-flex min-h-11 min-w-0 max-w-full items-center ${className}`}>
    <span className={`inline-flex h-[30px] min-w-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-medium ${
      tone === 'tip' ? 'bg-warning/15 text-warning' : 'bg-secondary text-foreground'
    } group-active/chip:bg-accent-blue/20 group-data-[state=open]/chip:bg-accent-blue/15 group-data-[state=open]/chip:text-accent-blue`}>
      {children}
    </span>
  </button>
));

CardChip.displayName = 'CardChip';

export default CardChip;
