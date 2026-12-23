import { CSSProperties, PointerEvent } from 'react';
import { RPE_FLOOR, formatRpe } from '@/lib/effort';
import { RPE_TONE_COLOR, rpeTone } from '@/lib/exerciseProgress';

interface RpeSliderProps {
  value?: number;
  onChange: (value: number) => void;
  /** Nom lu par les lecteurs d'écran (« RPE Série 1, Squat »). */
  label: string;
  className?: string;
  /** La note est attendue maintenant : curseur en bleu tant qu'elle n'est pas donnée. */
  invite?: boolean;
}

const STEPS = [RPE_FLOOR, 7, 8, 9, 10];
/** Où repose le curseur tant qu'il n'est pas touché. */
const RESTING = 8;

// Le même curseur pour noter un exercice ou une série, partout dans l'app : « ≤6 » à 10.
// Rien n'est prérempli : tant qu'il n'est pas touché, il reste grisé (bleu si la note est
// attendue maintenant) et affiche « — ».
// Une fois noté, seul le point (et le chiffre à droite) prend la couleur de la note, comme
// les points de la fiche exercice : vert facile, jaune moyen, rouge difficile. La ligne reste grise.
const RpeSlider = ({ value, onChange, label, className = '', invite = false }: RpeSliderProps) => {
  const unrated = value === undefined;
  // Toucher la position grisée ne change pas la valeur du curseur : sans cela, aucune note.
  const asking = unrated && invite;
  const color = asking ? 'hsl(var(--accent-blue))' : unrated ? undefined : RPE_TONE_COLOR[rpeTone(value)];
  const commit = (e: PointerEvent<HTMLInputElement>) => { if (unrated) onChange(Number(e.currentTarget.value)); };
  return (
    <div className={`flex flex-wrap items-center gap-x-2 ${className}`}>
      <span className={`w-6 shrink-0 text-[10px] ${asking ? 'font-semibold text-accent-blue' : 'text-muted-foreground'}`}>RPE</span>
      <input
        type="range"
        min={RPE_FLOOR}
        max={10}
        step={1}
        value={unrated ? RESTING : Math.max(RPE_FLOOR, value)}
        onChange={e => onChange(Number(e.target.value))}
        onPointerUp={commit}
        // 44px à toucher sans agrandir la ligne.
        style={color ? { '--rpe-color': color } as CSSProperties : undefined}
        className={`rpe-range -my-2.5 h-11 min-w-0 flex-1 ${unrated && !asking ? 'opacity-60' : ''}`}
        aria-label={label}
        aria-valuetext={unrated ? 'Pas encore noté' : `${value <= RPE_FLOOR ? `${RPE_FLOOR} ou moins` : value} sur 10`}
      />
      <span style={color ? { color } : undefined} className={`w-6 shrink-0 text-right font-mono text-xs ${unrated && !asking ? 'text-muted-foreground' : ''}`}>
        {unrated ? '—' : formatRpe(value)}
      </span>
      {/* Les crans, sous la course du curseur ; un toucher les traverse. */}
      <div aria-hidden="true" className="pointer-events-none flex basis-full justify-between px-[42px] font-mono text-[10px] text-muted-foreground">
        {STEPS.map(step => <span key={step} className="flex w-0 justify-center whitespace-nowrap">{formatRpe(step)}</span>)}
      </div>
    </div>
  );
};

export default RpeSlider;
