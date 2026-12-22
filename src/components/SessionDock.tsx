import { ChangeEvent, FocusEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';

/** Hauteur occupée en bas : la bulle du chrono se pose au-dessus (voir RestTimer). */
const HEIGHT_VAR = '--session-dock';
const REST_BOTTOM = 'calc(env(safe-area-inset-bottom, 0px) + 72px)';

interface SessionDockProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** « Série en cours », ou « Minute en cours » en EMOM. */
  title: string;
  header: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}

// Le bas de l'écran de séance : la série à faire, à portée du pouce. Posé par-dessus la liste,
// qu'il ne change jamais ; baissé, il ne reste que son bouton pour le remonter.
const SessionDock = ({ open, onOpenChange, title, header, children, footer }: SessionDockProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [keyboard, setKeyboard] = useState(0);

  useEffect(() => {
    const node = ref.current;
    const root = document.documentElement.style;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => root.setProperty(HEIGHT_VAR, `${Math.round(node.offsetHeight)}px`));
    observer.observe(node);
    return () => { observer.disconnect(); root.removeProperty(HEIGHT_VAR); };
  }, [open]);

  // Un champ d'ici est en cours de saisie : l'iPhone pose son clavier par-dessus le bas de l'écran.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const place = () => setKeyboard(ref.current?.contains(document.activeElement) ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0);
    vv.addEventListener('resize', place);
    vv.addEventListener('scroll', place);
    document.addEventListener('focusin', place);
    document.addEventListener('focusout', place);
    return () => {
      vv.removeEventListener('resize', place);
      vv.removeEventListener('scroll', place);
      document.removeEventListener('focusin', place);
      document.removeEventListener('focusout', place);
    };
  }, []);

  const typing = keyboard > 100;
  return (
    <div
      ref={ref}
      data-dock
      className="pointer-events-none fixed inset-x-2 z-30 mx-auto max-w-lg"
      style={{ bottom: typing ? keyboard + 8 : REST_BOTTOM }}
    >
      {open ? (
        <section aria-label={title} className="session-dock pointer-events-auto flex max-h-[calc(100dvh-12rem)] flex-col px-3 pb-2 pt-2" style={typing ? { maxHeight: `calc(100dvh - ${keyboard + 24}px - env(safe-area-inset-top, 0px))` } : undefined}>
          <div className="flex min-h-11 shrink-0 items-center gap-1 pb-1">
            {header}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label={`Baisser « ${title} »`}
              className="touch-target inline-flex shrink-0 items-center justify-center rounded-lg text-muted-foreground"
            >
              <ChevronDown size={22} aria-hidden />
            </button>
          </div>
          {/* Superset noté au RPE sur un petit écran : seul le milieu défile, jamais « Valider ». */}
          <div className="min-h-0 overflow-y-auto overscroll-contain">{children}</div>
          <div className="shrink-0">{footer}</div>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label={`Remonter « ${title} »`}
          className="session-dock pointer-events-auto mx-auto flex min-h-11 items-center gap-2 !rounded-full px-5 text-sm font-semibold text-foreground"
        >
          <ChevronUp size={18} aria-hidden /> {title}
        </button>
      )}
    </div>
  );
};

interface DockStepperProps {
  label: string;
  unit: string;
  value: string | number;
  placeholder?: string;
  decimal?: boolean;
  /** Repère du champ à remplir (voir askMissingReps). */
  dataReps?: number;
  onStep: (direction: 1 | -1) => void;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  onFocus?: (e: FocusEvent<HTMLInputElement>) => void;
  onBlur?: (e: FocusEvent<HTMLInputElement>) => void;
}

const stepButton = 'grid h-[52px] w-11 shrink-0 place-items-center rounded-2xl text-foreground active:bg-accent-blue/20';

// − valeur + : au pouce, ou en touchant le chiffre pour l'écrire.
export const DockStepper = ({ label, unit, value, placeholder, decimal, dataReps, onStep, onChange, onFocus, onBlur }: DockStepperProps) => (
  <div className="flex min-w-0 flex-1 items-center rounded-2xl bg-foreground/[0.07]">
    <button type="button" onClick={() => onStep(-1)} aria-label={`Moins, ${label}`} className={stepButton}><Minus size={18} aria-hidden /></button>
    <label className="min-w-0 flex-1 text-center leading-none">
      {onChange ? (
        <input
          type={decimal ? 'text' : 'number'}
          inputMode={decimal ? 'decimal' : 'numeric'}
          value={value}
          placeholder={placeholder}
          data-reps={dataReps}
          onChange={onChange}
          onFocus={onFocus}
          onBlur={onBlur}
          aria-label={label}
          className="h-8 w-full min-w-0 bg-transparent text-center font-mono text-xl font-semibold text-foreground outline-none placeholder:text-muted-foreground"
        />
      ) : <span className="block h-8 font-mono text-xl font-semibold leading-8 text-foreground" aria-label={label}>{value}</span>}
      <span aria-hidden className="block pb-1 text-[11px] text-muted-foreground">{unit}</span>
    </label>
    <button type="button" onClick={() => onStep(1)} aria-label={`Plus, ${label}`} className={stepButton}><Plus size={18} aria-hidden /></button>
  </div>
);

export default SessionDock;
