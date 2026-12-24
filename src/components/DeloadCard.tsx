import { PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AppData, DeloadIntensity, DeloadType } from '@/lib/types';
import { isSimpleMode } from '@/lib/experienceMode';
import { DELOAD_CYCLE_WEEKS, DeloadPlan, RECOMMENDED_INTENSITY, RECOMMENDED_TYPE, buildDeloadAcceptPatch, buildDeloadDismissPatch, buildDeloadSkipPatch, shouldShowDeloadRecommendation } from '@/lib/deload';
import { DeloadActions, DeloadChanges, DeloadRing } from './DeloadParts';
import { weekColor } from './deloadRing';
import { useDeloadUndo } from './useDeloadUndo';

const DRAG_THRESHOLD = 10;
// Ressort sans rebond, qui se pose en 0,4 s environ.
const STIFFNESS = (2 * Math.PI / 0.38) ** 2;
const DAMPING = 2 * Math.sqrt(STIFFNESS);

/**
 * Ouverture au doigt : tout repart de la position et de la vitesse du moment, donc on peut
 * refermer en plein mouvement. `position` va de 0 (repliée) à 1 (dépliée).
 */
function useUnfold() {
  const [open, setOpen] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const chevron = useRef<SVGSVGElement>(null);
  const motion = useRef({ position: 0, velocity: 0, goal: 0, frame: 0 });
  const drag = useRef<{ y: number; from: number; height: number; moved: boolean; trail: [number, number][] } | null>(null);
  const swallowClick = useRef(false);

  const paint = useCallback(() => {
    const { position, goal } = motion.current;
    const box = body.current;
    const inner = box?.firstElementChild as HTMLElement | null;
    if (!box || !inner) return;
    box.style.height = goal === 1 && position > 0.999 ? 'auto' : `${inner.offsetHeight * Math.max(0, position)}px`;
    inner.style.opacity = String(Math.min(1, Math.max(0, position * 1.6 - 0.4)));
    if (chevron.current) chevron.current.style.transform = `rotate(${180 * position}deg)`;
  }, []);

  const settle = useCallback((goal: 0 | 1) => {
    const m = motion.current;
    cancelAnimationFrame(m.frame);
    m.goal = goal;
    setOpen(goal === 1);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      m.position = goal;
      m.velocity = 0;
      paint();
      return;
    }
    let last = performance.now();
    const step = (time: number) => {
      const dt = Math.min(0.032, Math.max(0, time - last) / 1000);
      last = time;
      for (let i = 0; i < 4; i++) {
        m.velocity += ((-STIFFNESS * (m.position - m.goal) - DAMPING * m.velocity) * dt) / 4;
        m.position += (m.velocity * dt) / 4;
      }
      if (Math.abs(m.position - m.goal) < 0.001 && Math.abs(m.velocity) < 0.01) {
        m.position = m.goal;
        m.velocity = 0;
        paint();
        return;
      }
      paint();
      m.frame = requestAnimationFrame(step);
    };
    m.frame = requestAnimationFrame(step);
  }, [paint]);

  useEffect(() => {
    const m = motion.current;
    return () => cancelAnimationFrame(m.frame);
  }, []);

  const release = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const m = motion.current;
    if (!d.moved) return;
    const [t0, y0] = d.trail[0];
    const [t1, y1] = d.trail[d.trail.length - 1];
    m.velocity = ((y1 - y0) / Math.max(1, t1 - t0)) * 1000 / d.height;
    settle(m.position + m.velocity * 0.2 > 0.5 ? 1 : 0);
  };

  const handle = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      swallowClick.current = false;
      const height = (body.current?.firstElementChild as HTMLElement | null)?.offsetHeight || 1;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      drag.current = { y: e.clientY, from: motion.current.position, height, moved: false, trail: [[e.timeStamp, e.clientY]] };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d) return;
      const delta = e.clientY - d.y;
      if (!d.moved) {
        if (Math.abs(delta) < DRAG_THRESHOLD) return;
        // Le doigt prend la main : on repart de là où la carte se trouve, sans à-coup.
        d.moved = true;
        d.y = e.clientY;
        d.from = motion.current.position;
        swallowClick.current = true;
        cancelAnimationFrame(motion.current.frame);
      }
      d.trail = [...d.trail, [e.timeStamp, e.clientY] as [number, number]].slice(-5);
      motion.current.position = Math.min(1, Math.max(0, d.from + (e.clientY - d.y) / d.height));
      motion.current.velocity = 0;
      paint();
    },
    onPointerUp: release,
    onPointerCancel: release,
    onClick: () => {
      if (swallowClick.current) { swallowClick.current = false; return; }
      settle(motion.current.goal === 1 ? 0 : 1);
    },
  };
  return { open, body, chevron, handle };
}

const signalsText = ({ fatigue, highEffort }: DeloadPlan) =>
  fatigue && highEffort ? 'Fatigue et effort élevés' : fatigue ? 'Fatigue élevée' : 'Effort élevé';

function whyText(plan: DeloadPlan): string {
  const signals = [
    plan.highEffort && plan.effort !== null ? `effort moyen de ${String(plan.effort).replace('.', ',')} sur 2 semaines` : '',
    plan.fatigue ? `${plan.weakCount} de tes 5 dernières séances en petite forme` : '',
  ].filter(Boolean).join(', et ');
  if (plan.early) return `${signals[0].toUpperCase()}${signals.slice(1)}.`;
  const done = plan.week - 1;
  return `${done} semaines d'entraînement sans deload${plan.aligned ? ', et ton 5/3/1 est à sa semaine 4' : ''}.`;
}

const Unfolding = ({ data, plan, apply }: { data: AppData; plan: DeloadPlan; apply: ReturnType<typeof useDeloadUndo>['apply'] }) => {
  const [type, setType] = useState<DeloadType>(RECOMMENDED_TYPE);
  const [intensity, setIntensity] = useState<DeloadIntensity>(RECOMMENDED_INTENSITY);
  const { open, body, chevron, handle } = useUnfold();
  // `inert` n'est pas encore connu de React 18 : posé à la main pour sortir le contenu replié du clavier.
  useEffect(() => { body.current?.toggleAttribute('inert', !open); }, [open, body]);
  return (
    <section className="deload-card" aria-label="Semaine de deload">
      <button type="button" className="deload-head" aria-expanded={open} {...handle}>
        <span className="deload-mini"><DeloadRing parts={DELOAD_CYCLE_WEEKS} color={weekColor(plan.early ? plan.week : DELOAD_CYCLE_WEEKS)} width={11} /></span>
        <span className="flex-1">
          <b>{plan.early ? 'Un deload te ferait du bien' : 'Semaine de deload'}</b>
          <small>{plan.early ? signalsText(plan) : 'Conseillée cette semaine'}</small>
        </span>
        <ChevronDown ref={chevron} size={20} className="shrink-0 text-muted-foreground" />
      </button>
      <div ref={body} className="deload-body">
        <div className="px-4 pb-1.5">
          <p className="pb-2 text-[0.9375rem] text-foreground/80">{whyText(plan)}</p>
          <DeloadChanges data={data} type={type} intensity={intensity} onType={setType} onIntensity={setIntensity} />
          <DeloadActions
            onStart={() => apply(buildDeloadAcceptPatch(data, type, intensity).deload, 'Deload commencé')}
            onLater={() => apply(buildDeloadDismissPatch(data), 'Reproposé dans une semaine')}
            onSkip={() => apply(buildDeloadSkipPatch(data), 'On en reparle dans 8 semaines')}
          />
        </div>
      </div>
    </section>
  );
};

/** La carte de Séance qui propose le deload ; absente quand il n'y a rien à proposer. */
const DeloadCard = ({ data, onUpdateData }: { data: AppData; onUpdateData: (partial: Partial<AppData>) => void }) => {
  const { apply, toast } = useDeloadUndo(data, onUpdateData);
  const { show, plan } = shouldShowDeloadRecommendation(data);
  if (isSimpleMode(data)) return null;
  return <>{show && <Unfolding data={data} plan={plan} apply={apply} />}{toast}</>;
};

export default DeloadCard;
