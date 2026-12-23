import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SwitchRow from './SwitchRow';
import { MenuPlacement, menuPlacement } from '@/lib/menuPlacement';

export interface ExerciseMenuAction {
  key: string;
  label: string;
  /** Nom complet pour les lecteurs d'écran, quand le libellé visible est plus court. */
  ariaLabel?: string;
  icon: ReactNode;
  onSelect: () => void;
  /** Réglage actuellement en cours (mode activé, note présente…). */
  active?: boolean;
  /** Réglage déjà visible sur la carte (la note) : pas de point sur « ⋯ ». */
  shownOnCard?: boolean;
  /** L'action s'allume et s'éteint (drop set) : un interrupteur, qui laisse le pop-up ouvert. */
  toggle?: boolean;
  /** Valeur à garder visible menu fermé, ex. « RPE 7/10 ». */
  detail?: string;
  /** Placée tout en haut du pop-up, avant les réglages. */
  first?: boolean;
}

interface ExerciseMenuProps {
  /** Nom du bouton « ⋯ », ex. « Options de Dips lestés ». */
  label: string;
  actions: ExerciseMenuAction[];
  /** Réglages faits directement dans le pop-up, au-dessus des actions. `close` le referme. */
  panel?: (close: () => void) => ReactNode;
  /** Valeur en lecture seule à afficher à côté du bouton (RPE moyen d'un exercice Force). */
  summary?: string;
  /** Couleur du résumé (la couleur de la note moyenne) ; cyan sans elle. */
  summaryColor?: string;
  /** Bouton propre à l'exercice (disques), juste avant « ⋯ ». */
  tool?: ReactNode;
  /** Contenu placé sur la même ligne, avant le bouton (titre d'une carte). */
  children?: ReactNode;
  className?: string;
  /** Montre tout le pop-up sans défilement, quitte à recouvrir le bouton. */
  showAll?: boolean;
}

// Menu « ⋯ » d'une carte d'exercice : range les réglages et actions secondaires pour alléger
// la carte. On règle directement dans le pop-up, jamais en dépliant un panneau sur la carte.
// La liste flotte par-dessus les séries (rien ne se décale) ; elle est rendue hors de la
// carte pour ne jamais être rognée par le `glass-card`, passe au-dessus du bouton quand la
// place manque en bas, et un toucher à côté la referme sans rien activer dessous. Menu
// fermé, un point et les valeurs en cours signalent ce qui est réglé : ranger un bouton ne
// doit pas cacher son état.
const ExerciseMenu = ({ label, actions, panel, summary, summaryColor, tool, children, className = 'mb-1', showAll }: ExerciseMenuProps) => {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);
  // À chaque rendu : le contenu peut grandir pop-up ouvert (« Garder pour les prochaines fois »).
  // Pas de boucle : à mesures égales, l'état reste le même objet.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!showAll || !content || !trigger.current) return;
    const borders = content.offsetHeight - content.clientHeight;
    const next = menuPlacement(trigger.current.getBoundingClientRect(), content.scrollHeight + borders, window.innerHeight);
    setPlacement(prev => (prev && prev.side === next.side && prev.offset === next.offset && prev.maxHeight === next.maxHeight ? prev : next));
  });
  // Le contenu peut aussi s'allonger tout seul (la liste du matériel) : on remesure.
  const [, remeasure] = useState(0);
  const [inner, setInner] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!inner || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => remeasure(n => n + 1));
    observer.observe(inner);
    return () => observer.disconnect();
  }, [inner]);
  const hasActive = actions.some(a => a.active && !a.shownOnCard);
  const details = actions.map(a => a.detail).filter(Boolean);

  const renderList = (list: ExerciseMenuAction[], className?: string) => list.length > 0 && (
    <ul className={className}>
      {list.map(action => (
        <li key={action.key}>
          {action.toggle ? (
            <SwitchRow icon={action.icon} label={action.label} ariaLabel={action.ariaLabel} on={!!action.active} onToggle={action.onSelect} />
          ) : <button
            type="button"
            onClick={() => { setOpen(false); action.onSelect(); }}
            className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm active:bg-accent-blue/20 ${
              action.active ? 'text-accent-blue' : 'text-foreground'
            }`}
            aria-label={action.ariaLabel}
          >
            {action.icon}
            <span className="flex-1">{action.label}</span>
            {action.detail && <span className="text-xs font-mono">{action.detail}</span>}
          </button>}
        </li>
      ))}
    </ul>
  );

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2">
        {children}
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {summary && (
            <span className="text-[11px] font-mono text-accent-blue" style={summaryColor ? { color: summaryColor } : undefined}>{summary}</span>
          )}
          {summary && details.length > 0 && <span className="text-[11px] font-mono text-accent-blue">·</span>}
          {details.length > 0 && (
            <span className="text-[11px] font-mono text-accent-blue">{details.join(' · ')}</span>
          )}
          {tool}
          <Popover open={open} onOpenChange={setOpen} modal>
            <PopoverTrigger asChild>
              <button
                ref={trigger}
                type="button"
                className="touch-target relative inline-flex items-center justify-center rounded-full text-muted-foreground active:text-foreground data-[state=open]:bg-accent-blue/15 data-[state=open]:text-accent-blue"
                aria-label={label}
              >
                <MoreHorizontal size={20} />
                {hasActive && (
                  <span data-active-dot aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent-blue" />
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent
              ref={setContent}
              align="end"
              {...(showAll && placement && { side: placement.side, sideOffset: placement.offset, avoidCollisions: false, style: { maxHeight: placement.maxHeight } })}
              collisionPadding={{ top: 96, bottom: 96, left: 16, right: 16 }}
              // Le choix ouvre souvent une fenêtre avec un champ : ne pas lui reprendre le focus.
              onCloseAutoFocus={e => e.preventDefault()}
              // S'ouvrir ne touche aucun réglage : sur iPhone, un champ actif déroulait son menu.
              onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
              className="w-72 max-h-[min(var(--radix-popover-content-available-height),55vh)] overflow-y-auto rounded-xl border-border bg-secondary p-1 shadow-[0_12px_32px_-8px_hsl(0_0%_0%/0.7)]"
            >
              <div ref={setInner}>
                {renderList(actions.filter(a => a.first))}
                {panel?.(() => setOpen(false))}
                {renderList(actions.filter(a => !a.first))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </div>
  );
};

export default ExerciseMenu;
