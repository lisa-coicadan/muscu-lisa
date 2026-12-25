import { Fragment } from 'react';
import { AppData, DeloadIntensity, DeloadType } from '@/lib/types';
import { DeloadPlan, HIGH_EFFORT, getDeloadPreview, getRecentForm } from '@/lib/deload';
import { RPE_FLOOR } from '@/lib/effort';
import './deload.css';

// Briques communes à la carte de Séance (DeloadCard) et à la page Semaine de deload
// (DeloadPage). Le mode Simple est décidé par ces deux écrans.

const TYPES: [DeloadType, string][] = [['charges', 'Charges'], ['volume', 'Séries'], ['both', 'Les deux']];
const INTENSITIES: [DeloadIntensity, string][] = [['light', 'Un peu moins'], ['medium', 'Nettement moins']];

const Choice = <T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) => (
  <div className="deload-choice">
    <p aria-hidden="true">{label}</p>
    <div className="deload-seg" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>
      ))}
    </div>
  </div>
);

/** « 2 × 35 kg » : en jaune, seulement ce qui baisse vraiment (les séries, la charge ou les deux). */
const Lightened = ({ before, after }: { before?: string; after: string }) => {
  const usual = before?.split(' × ') ?? [];
  return after.split(' × ').map((part, i) => (
    <Fragment key={i}>{i > 0 && ' × '}<span className={parseFloat(part.replace(',', '.')) === parseFloat(usual[i]?.replace(',', '.') ?? '') ? undefined : 'text-warning'}>{part}</span></Fragment>
  ));
};

/** Le choix du deload d'abord, puis ce qu'il change. Le choix conseillé est déjà fait. */
export const DeloadChanges = ({ data, type, intensity, onType, onIntensity }: {
  data: AppData; type: DeloadType; intensity: DeloadIntensity;
  onType: (type: DeloadType) => void; onIntensity: (intensity: DeloadIntensity) => void;
}) => {
  const rows = getDeloadPreview(data, type, intensity);
  return (
    <div>
      <Choice label="Qu'est-ce qui baisse ?" options={TYPES} value={type} onChange={onType} />
      <Choice label="De combien ?" options={INTENSITIES} value={intensity} onChange={onIntensity} />
      {rows.length === 0 && (
        <p className="py-3 text-sm text-muted-foreground">Toutes tes séances sont allégées.</p>
      )}
      {rows.map(row => (
        <div key={row.name} className="deload-row">
          <span>{row.name}</span>
          <span className="deload-values">{row.before && <>{row.before} → </>}<b><Lightened {...row} /></b></span>
        </div>
      ))}
    </div>
  );
};

/** Pourquoi faire un deload : l'effort (RPE) et la forme des dernières séances. */
export const DeloadSignals = ({ data, plan }: { data: AppData; plan: DeloadPlan }) => {
  const form = getRecentForm(data.sessions);
  return (
    <>
      <div className="deload-signal">
        <p><b>Effort</b><b>{plan.effort === null ? 'Aucune note' : String(plan.effort).replace('.', ',')}</b></p>
        <div className="deload-track" aria-hidden="true">
          <i style={{ left: `${((HIGH_EFFORT - RPE_FLOOR) / (10 - RPE_FLOOR)) * 100}%` }} />
          {plan.effort !== null && <u style={{ left: `${Math.min(97, Math.max(3, ((plan.effort - RPE_FLOOR) / (10 - RPE_FLOOR)) * 100))}%` }} />}
        </div>
        <small>RPE moyen sur 2 semaines</small>
      </div>
      <div className="deload-signal">
        <p><b>Forme</b><b>{plan.ratedCount === 0 ? 'Aucune note' : `${plan.weakCount} faible${plan.weakCount > 1 ? 's' : ''} sur ${form.length}`}</b></p>
        <div className="deload-dots" aria-hidden="true">{form.map((weak, i) => <i key={i} className={weak ? 'weak' : ''}>{weak && <em>Fatigue</em>}</i>)}</div>
        {form.length > 0 && <small>{form.length > 1 ? `Tes ${form.length} dernières séances` : 'Ta dernière séance'}</small>}
      </div>
    </>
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
