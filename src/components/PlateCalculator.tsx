import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BAR_KG, platesPerSide } from '@/lib/plates';

export interface PlateTarget {
  name: string;
  /** Charges de la séance (échauffement compris), sans doublon. */
  weights: number[];
  /** Charge de la série à faire. */
  current: number;
}

const kg = (n: number) => String(n).replace('.', ',');
const BarbellIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M2 12h20M6 6v12M18 6v12M3 9v6M21 9v6" />
  </svg>
);

const chip = (on: boolean) =>
  `min-h-11 min-w-11 whitespace-nowrap rounded-full px-4 text-sm font-mono border ${on ? 'border-accent-blue bg-accent-blue/15 text-accent-blue' : 'border-border text-muted-foreground'}`;

// Plus le disque est lourd, plus il est haut.
const HEIGHT: Record<number, number> = { 20: 104, 15: 90, 10: 74, 5: 56, 2.5: 44, 1.25: 36 };
/** Glisser d'au moins cette distance (px) referme la fenêtre. */
const CLOSE_AFTER = 80;

// La barre entière, les mêmes disques en miroir de chaque côté. Sans disque : la barre nue.
const Barbell = ({ perSide }: { perSide: number[] }) => {
  const width = Math.min(18, 84 / Math.max(perSide.length, 1));
  return (
    <svg viewBox="0 0 320 112" className="mt-2 w-full" role="img"
      aria-label={perSide.length ? `Barre chargée de ${perSide.map(kg).join(' et ')} kg de chaque côté` : 'Barre vide'}>
      <rect x="4" y="53" width="312" height="6" rx="3" className="fill-muted-foreground" />
      {[0, 1].map(side => (
        <g key={side} transform={side ? 'translate(320 0) scale(-1 1)' : undefined}>
          <rect x="108" y="44" width="7" height="24" rx="2" className="fill-muted-foreground" />
          {perSide.map((p, i) => {
            const x = 106 - (i + 1) * (width + 2);
            const y = 56 - HEIGHT[p] / 2;
            return (
              <g key={i} data-plate={p}>
                <rect x={x} y={y} width={width} height={HEIGHT[p]} rx="4" className={p >= 10 ? 'fill-primary' : 'fill-accent-blue'} />
                <text transform={`translate(${x + width / 2} 56)${side ? ' scale(-1 1)' : ''} rotate(-90)`}
                  textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="700" className="fill-background">{kg(p)}</text>
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
};

// Bouton « disques » d'une carte d'exercice à la barre ; rien à l'écran tant qu'on n'y touche pas.
// Un superset de deux exercices à la barre : un seul bouton, on choisit l'exercice dans la fenêtre.
// La fenêtre se referme en la glissant vers le bas (ou en touchant à côté).
const PlateCalculator = ({ targets }: { targets: PlateTarget[] }) => {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);
  if (targets.length === 0) return null;

  const target = targets[index] ?? targets[0];
  const weight = picked ?? target.current;
  const load = platesPerSide(weight, BAR_KG);
  const close = () => { setOpen(false); setDrag(0); startY.current = null; };
  const release = () => {
    if (drag > CLOSE_AFTER) close();
    else { setDrag(0); startY.current = null; }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => { setPicked(null); setIndex(0); setOpen(true); }}
        className="touch-target inline-flex items-center justify-center rounded-lg text-accent-blue"
        aria-label={`Disques à mettre, ${targets.map(t => t.name).join(' et ')}`}
      >
        <BarbellIcon />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 bg-black/55 z-50 flex touch-none items-end justify-center p-2 animate-fade-in" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Disques à mettre"
            tabIndex={-1}
            ref={el => { if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true }); }}
            className="popup-card popup-sheet outline-none"
            style={{ transform: drag ? `translateY(${drag}px)` : undefined, transition: startY.current === null ? 'transform 0.2s ease-out' : 'none' }}
            onClick={e => e.stopPropagation()}
            onKeyDown={e => { if (e.key === 'Escape') close(); }}
            onTouchStart={e => { startY.current = e.touches[0].clientY; }}
            onTouchMove={e => { if (startY.current !== null) setDrag(Math.max(0, e.touches[0].clientY - startY.current)); }}
            onTouchEnd={release}
            onTouchCancel={release}
          >
            <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/25" />
            {/* Pour les lecteurs d'écran, qui ne peuvent pas glisser. */}
            <button type="button" onClick={close} className="sr-only">Fermer</button>
            <h3 className="text-center text-4xl font-extrabold tracking-tight">{kg(weight)} <span className="text-lg text-muted-foreground">kg</span></h3>
            <p className="popup-text">{target.name}</p>
            {targets.length > 1 && (
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {targets.map((t, i) => (
                  <button key={t.name} type="button" className={chip(i === index)} aria-pressed={i === index}
                    onClick={() => { setIndex(i); setPicked(null); }}>{t.name}</button>
                ))}
              </div>
            )}
            <Barbell perSide={load.perSide} />
            {load.perSide.length > 0 ? (
              <>
                <p className="mt-2 text-center text-xs text-muted-foreground">De chaque côté</p>
                <p className="text-center text-xl font-bold font-mono">{load.perSide.map(p => `${kg(p)} kg`).join(' + ')}</p>
              </>
            ) : (
              <p className="mt-2 text-center text-xl font-bold">{load.belowBar ? 'Moins lourd que la barre' : 'Barre seule'}</p>
            )}
            {load.missingPerSide > 0 && (
              <p className="popup-text">Il manque {kg(load.missingPerSide)} kg par côté avec ces disques.</p>
            )}
            <p className="mt-1 text-center text-xs text-muted-foreground">Barre de {BAR_KG} kg comprise</p>
            {target.weights.length > 1 && (
              <div className="mt-4 flex flex-wrap justify-center gap-2" role="group" aria-label="Charges de la séance">
                {target.weights.map(w => (
                  <button key={w} type="button" className={chip(w === weight)} aria-pressed={w === weight}
                    onClick={() => setPicked(w)}>{kg(w)} kg</button>
                ))}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

export default PlateCalculator;
