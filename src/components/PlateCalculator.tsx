import { useState } from 'react';
import { createPortal } from 'react-dom';
import { BAR_WEIGHTS_KG, platesPerSide } from '@/lib/plates';

export interface PlateTarget {
  name: string;
  /** Charges de la séance (échauffement compris), sans doublon. */
  weights: number[];
  /** Charge de la série à faire. */
  current: number;
}

const kg = (n: number) => String(n).replace('.', ',');
// Plus le disque est lourd, plus il est haut.
const HEIGHT: Record<number, number> = { 20: 96, 15: 82, 10: 68, 5: 52, 2.5: 42, 1.25: 36 };

const BarbellIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M2 12h20M6 6v12M18 6v12M3 9v6M21 9v6" />
  </svg>
);

const chip = (on: boolean) =>
  `min-h-11 min-w-11 rounded-lg px-3 text-sm font-mono border ${on ? 'border-accent-blue bg-accent-blue/15 text-accent-blue' : 'border-border text-muted-foreground'}`;

// Bouton « disques » d'une carte d'exercice à la barre ; rien à l'écran tant qu'on n'y touche pas.
// Un superset de deux exercices à la barre : un seul bouton, on choisit l'exercice dans la fenêtre.
const PlateCalculator = ({ targets }: { targets: PlateTarget[] }) => {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [bars, setBars] = useState<Record<string, number>>({});
  if (targets.length === 0) return null;

  const target = targets[index] ?? targets[0];
  const weight = picked ?? target.current;
  const bar = bars[target.name] ?? BAR_WEIGHTS_KG[0];
  const load = platesPerSide(weight, bar);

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
        <div className="fixed inset-0 bg-black/55 z-50 flex items-end justify-center p-2 animate-fade-in" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Disques à mettre"
            className="popup-card popup-sheet max-h-[85dvh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
            onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}
          >
            <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/25" />
            <h3 className="popup-title">{kg(weight)} kg, barre de {kg(bar)} kg</h3>
            <p className="popup-text">{target.name}</p>
            {targets.length > 1 && (
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {targets.map((t, i) => (
                  <button key={t.name} type="button" className={chip(i === index)} aria-pressed={i === index}
                    onClick={() => { setIndex(i); setPicked(null); }}>{t.name}</button>
                ))}
              </div>
            )}
            {target.weights.length > 1 && (
              <div className="mt-3 flex flex-wrap justify-center gap-2" aria-label="Charges de la séance">
                {target.weights.map(w => (
                  <button key={w} type="button" className={chip(w === weight)} aria-pressed={w === weight}
                    onClick={() => setPicked(w)}>{kg(w)}</button>
                ))}
              </div>
            )}
            <p className="mt-4 text-center text-xs text-muted-foreground">De chaque côté</p>
            {load.perSide.length > 0 ? (
              <>
                <div className="mt-2 flex items-center justify-center gap-1 overflow-x-auto" aria-hidden="true">
                  <span className="h-2 w-10 shrink-0 bg-muted-foreground" />
                  {load.perSide.map((p, i) => (
                    <span key={i} style={{ height: HEIGHT[p] }}
                      className={`flex w-8 shrink-0 items-center justify-center rounded-md text-xs font-bold text-background ${p >= 10 ? 'bg-primary' : 'bg-accent-blue'}`}>
                      {kg(p)}
                    </span>
                  ))}
                  <span className="h-2 w-6 shrink-0 bg-muted-foreground" />
                </div>
                <p className="mt-2 text-center text-lg font-bold font-mono">{load.perSide.map(kg).join(' + ')}</p>
              </>
            ) : (
              <p className="mt-2 text-center text-lg font-bold">{load.belowBar ? 'Moins lourd que la barre' : 'Rien, barre seule'}</p>
            )}
            {load.missingPerSide > 0 && (
              <p className="popup-text">Il manque {kg(load.missingPerSide)} kg par côté avec ces disques.</p>
            )}
            <p className="mt-4 text-center text-xs text-muted-foreground">Poids de la barre</p>
            <div className="mt-2 flex justify-center gap-2">
              {BAR_WEIGHTS_KG.map(b => (
                <button key={b} type="button" className={chip(b === bar)} aria-pressed={b === bar}
                  aria-label={`Barre de ${kg(b)} kg`}
                  onClick={() => setBars(prev => ({ ...prev, [target.name]: b }))}>{kg(b)}</button>
              ))}
            </div>
            <div className="popup-actions">
              <button type="button" onClick={() => setOpen(false)} className="popup-main btn-neon">Fermer</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

export default PlateCalculator;
