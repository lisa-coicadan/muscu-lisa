import { ChangeEvent, Component, createRef, FocusEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';

/** Hauteur occupée en bas : la bulle du chrono se pose au-dessus (voir RestTimer). */
const HEIGHT_VAR = '--session-dock';
const REST_BOTTOM = 'calc(env(safe-area-inset-bottom, 0px) + 72px)';

/** Glisser d'au moins cette distance (px), ou d'un petit coup sec, baisse le bas de l'écran. */
const CLOSE_AFTER = 70;
/** Glisser le bouton vers le haut d'au moins cette distance (px) la remonte. */
const OPEN_AFTER = 24;
const FLICK = 0.5; // px par ms
const SLIDE_MS = 320;
const SLIDE_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Les séries défilent de droite à gauche : celle d'avant sort à gauche, la suivante arrive.
class SlideStage extends Component<{ slideKey: string; children: ReactNode }> {
  private node = createRef<HTMLDivElement>();
  getSnapshotBeforeUpdate(prev: { slideKey: string }) {
    const node = this.node.current;
    return prev.slideKey !== this.props.slideKey && node?.animate && !reducedMotion() ? node.cloneNode(true) as HTMLElement : null;
  }
  componentDidUpdate(_: unknown, __: unknown, leaving: HTMLElement | null) {
    const node = this.node.current;
    if (!leaving || !node) return;
    leaving.setAttribute('aria-hidden', 'true');
    leaving.setAttribute('inert', '');
    Object.assign(leaving.style, { position: 'absolute', inset: '0 0 auto 0', pointerEvents: 'none' });
    node.parentElement?.append(leaving);
    const timing = { duration: SLIDE_MS, easing: SLIDE_EASING };
    const out = leaving.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(-104%)', opacity: 0.4 }], timing);
    out.onfinish = out.oncancel = () => leaving.remove();
    node.animate([{ transform: 'translateX(104%)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], timing);
  }
  render() {
    return <div className="relative overflow-x-clip"><div ref={this.node}>{this.props.children}</div></div>;
  }
}

interface SessionDockProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** « Série en cours », ou « Minute en cours » en EMOM. */
  title: string;
  header: ReactNode;
  /** Ce qui est affiché (série 2, repos…) : en changer fait défiler le milieu. */
  slideKey: string;
  children: ReactNode;
  footer: ReactNode;
}

// Le bas de l'écran de séance : la série à faire, à portée du pouce. Posé par-dessus la liste,
// qu'il ne change jamais ; baissé, il ne reste que son bouton pour le remonter.
const SessionDock = ({ open, onOpenChange, title, header, slideKey, children, footer }: SessionDockProps) => {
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

  // Glisser vers le bas pour le baisser : il suit le doigt, puis part ou revient. Écouteurs
  // natifs : React ne permet pas de retenir le défilement de la page depuis onTouchMove.
  const [drag, setDrag] = useState<{ y: number; held: boolean }>({ y: 0, held: false });
  const liftFrom = useRef<number | null>(null);
  const section = useRef<HTMLElement>(null);
  const middle = useRef<HTMLDivElement>(null);
  const change = useRef(onOpenChange);
  change.current = onOpenChange;
  useEffect(() => {
    const node = section.current;
    if (!open || !node) return;
    setDrag({ y: 0, held: false });
    let from: { x: number; y: number } | null = null;
    let last = { y: 0, t: 0, speed: 0 };
    let held = false;
    let leaving: ReturnType<typeof setTimeout>;
    const start = (e: TouchEvent) => {
      const target = e.target as Element;
      const touch = e.touches[0];
      const body = middle.current;
      // Le curseur du RPE et un milieu qui défile gardent leur propre geste.
      const scrolls = !!body && body.contains(target) && body.scrollHeight > body.clientHeight + 1;
      held = false;
      from = e.touches.length > 1 || scrolls || target.closest('input[type="range"]') ? null : { x: touch.clientX, y: touch.clientY };
      last = { y: touch.clientY, t: e.timeStamp, speed: 0 };
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const touch = e.touches[0];
      const dy = touch.clientY - from.y;
      if (e.cancelable) e.preventDefault(); // la liste dessous ne défile pas
      if (!held && (dy < 8 || dy < Math.abs(touch.clientX - from.x))) return;
      held = true;
      const dt = e.timeStamp - last.t;
      last = { y: touch.clientY, t: e.timeStamp, speed: dt > 0 ? (touch.clientY - last.y) / dt : last.speed };
      setDrag({ y: Math.max(0, dy), held: true });
    };
    const end = (e: TouchEvent) => {
      if (!from || !held) { from = null; return; }
      const dy = last.y - from.y;
      from = null;
      held = false;
      if (e.type === 'touchend' && (dy > CLOSE_AFTER || (dy > 20 && last.speed > FLICK))) {
        setDrag({ y: node.offsetHeight + 40, held: false });
        leaving = setTimeout(() => change.current(false), reducedMotion() ? 0 : 200);
      } else setDrag({ y: 0, held: false });
    };
    node.addEventListener('touchstart', start, { passive: true });
    node.addEventListener('touchmove', move, { passive: false });
    node.addEventListener('touchend', end);
    node.addEventListener('touchcancel', end);
    return () => {
      clearTimeout(leaving);
      node.removeEventListener('touchstart', start);
      node.removeEventListener('touchmove', move);
      node.removeEventListener('touchend', end);
      node.removeEventListener('touchcancel', end);
    };
  }, [open]);

  const typing = keyboard > 100;
  return (
    <div
      ref={ref}
      data-dock
      className="pointer-events-none fixed inset-x-2 z-30 mx-auto max-w-lg"
      style={{ bottom: typing ? keyboard + 8 : REST_BOTTOM }}
    >
      {open ? (
        <section
          ref={section}
          aria-label={title}
          className="session-dock pointer-events-auto flex max-h-[calc(100dvh-12rem)] flex-col px-3 pb-2 pt-1.5"
          style={{
            ...(typing && { maxHeight: `calc(100dvh - ${keyboard + 24}px - env(safe-area-inset-top, 0px))` }),
            transform: drag.y ? `translateY(${drag.y}px)` : undefined,
            transition: drag.held ? 'none' : 'transform 0.2s ease-out',
          }}
        >
          <div aria-hidden className="mx-auto h-1 w-9 shrink-0 rounded-full bg-foreground/25" />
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
          <div ref={middle} className="min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain"><SlideStage slideKey={slideKey}>{children}</SlideStage></div>
          <div className="shrink-0">{footer}</div>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          // Se remonte aussi en la glissant vers le haut.
          onTouchStart={e => { liftFrom.current = e.touches[0].clientY; }}
          onTouchMove={e => {
            if (liftFrom.current === null || liftFrom.current - e.touches[0].clientY < OPEN_AFTER) return;
            liftFrom.current = null;
            onOpenChange(true);
          }}
          onTouchEnd={() => { liftFrom.current = null; }}
          onTouchCancel={() => { liftFrom.current = null; }}
          aria-label={`Remonter « ${title} »`}
          className="session-dock pointer-events-auto mx-auto flex touch-none min-h-11 items-center gap-2 !rounded-full px-5 text-sm font-semibold text-foreground"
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
  /** Allégé par le deload : écrit en jaune. */
  lighter?: boolean;
  /** Repère du champ à remplir (voir askMissingReps). */
  dataReps?: number;
  onStep: (direction: 1 | -1) => void;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  onFocus?: (e: FocusEvent<HTMLInputElement>) => void;
  onBlur?: (e: FocusEvent<HTMLInputElement>) => void;
}

const stepButton = 'grid h-[52px] w-11 shrink-0 place-items-center rounded-2xl text-foreground active:bg-accent-blue/20';

// − valeur + : au pouce, ou en touchant le chiffre pour l'écrire.
export const DockStepper = ({ label, unit, value, placeholder, decimal, lighter, dataReps, onStep, onChange, onFocus, onBlur }: DockStepperProps) => (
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
          className={`h-8 w-full min-w-0 bg-transparent text-center font-mono text-xl font-semibold outline-none placeholder:text-muted-foreground ${lighter ? 'text-warning' : 'text-foreground'}`}
        />
      ) : <span className="block h-8 font-mono text-xl font-semibold leading-8 text-foreground" aria-label={label}>{value}</span>}
      <span aria-hidden className="block pb-1 text-[11px] text-muted-foreground">{unit}</span>
    </label>
    <button type="button" onClick={() => onStep(1)} aria-label={`Plus, ${label}`} className={stepButton}><Plus size={18} aria-hidden /></button>
  </div>
);

export default SessionDock;
