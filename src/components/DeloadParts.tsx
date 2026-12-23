import { useState } from 'react';
import { AppData, DeloadIntensity, DeloadType } from '@/lib/types';
import { getDeloadPreview } from '@/lib/deload';
import './deload.css';

// Briques communes à la carte de Séance (DeloadCard) et à la page Semaine de deload
// (DeloadPage). Le mode Simple est décidé par ces deux écrans.

const TYPES: [DeloadType, string][] = [['both', 'Les deux'], ['charges', 'Charges'], ['volume', 'Séries']];
const INTENSITIES: [DeloadIntensity, string][] = [['light', 'Un peu moins'], ['medium', 'Nettement moins']];

const Choice = <T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) => (
  <div className="deload-seg" role="group" aria-label={label}>
    {options.map(([key, text]) => (
      <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>
    ))}
  </div>
);

/** « Ce qui change », avec les options rangées derrière « Régler ». */
export const DeloadChanges = ({ data, type, intensity, onType, onIntensity }: {
  data: AppData; type: DeloadType; intensity: DeloadIntensity;
  onType: (type: DeloadType) => void; onIntensity: (intensity: DeloadIntensity) => void;
}) => {
  const [open, setOpen] = useState(false);
  const rows = getDeloadPreview(data, type, intensity);
  return (
    <div>
      {rows.length === 0 && <p className="py-3 text-sm text-muted-foreground">Toutes tes séances sont allégées.</p>}
      {rows.map(row => (
        <div key={row.name} className="deload-row">
          <span>{row.name}</span>
          <span className="deload-values">{row.before && <>{row.before} → </>}<b>{row.after}</b></span>
        </div>
      ))}
      <button type="button" className="min-h-[44px] pr-4 font-semibold text-accent-blue" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        {open ? 'Terminé' : 'Régler'}
      </button>
      <div className={`deload-options ${open ? 'open' : ''}`}>
        <div>
          <Choice label="Ce qui baisse" options={TYPES} value={type} onChange={onType} />
          <Choice label="De combien" options={INTENSITIES} value={intensity} onChange={onIntensity} />
        </div>
      </div>
    </div>
  );
};

export const DeloadActions = ({ onStart, onLater, onSkip }: { onStart: () => void; onLater: () => void; onSkip: () => void }) => (
  <>
    <button type="button" onClick={onStart} className="popup-main btn-neon">Commencer le deload</button>
    <div className="flex">
      <button type="button" onClick={onLater} className="popup-quiet flex-1">Dans une semaine</button>
      <button type="button" onClick={onSkip} className="popup-quiet flex-1">Pas besoin</button>
    </div>
  </>
);

/** Anneau en parts égales ; `color` donne la couleur de la part n° 1, 2, 3… */
export const DeloadRing = ({ parts, color, width = 10 }: { parts: number; color: (part: number) => string; width?: number }) => {
  const radius = 50 - width / 2;
  const length = 2 * Math.PI * radius;
  // Une seule part : l'anneau entier, sans coupure.
  const gap = parts > 1 ? width + 3.5 : 0;
  const dash = Math.max(0.1, length / parts - gap);
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {Array.from({ length: parts }, (_, i) => (
        <circle key={i} cx="50" cy="50" r={radius} fill="none" strokeLinecap="round" strokeWidth={width} style={{ stroke: color(i + 1) }}
          strokeDasharray={`${dash} ${length - dash}`} strokeDashoffset={-gap / 2} transform={`rotate(${-90 + (i * 360) / parts} 50 50)`} />
      ))}
    </svg>
  );
};
