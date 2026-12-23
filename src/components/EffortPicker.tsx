import { TrendingDown, TrendingUp } from 'lucide-react';
import { EffortComparison } from '@/lib/effort';
import { formatWeightDisplay } from '@/lib/exerciseNormalize';
import RpeSlider from './RpeSlider';

interface EffortPickerProps {
  exerciseName: string;
  /** La série à laquelle la note se rapporte (la plus lourde). */
  top: { weight: number; reps: number };
  value?: number;
  onPick: (value: number) => void;
  /** Comparaison avec la dernière fois à charge et reps égales, montrée après la note. */
  comparison?: EffortComparison | null;
  /** Nomme l'exercice quand plusieurs notes se suivent (superset, récap). */
  showName?: boolean;
  /** Encadre la question en séance, pour qu'elle ne passe pas inaperçue. */
  highlight?: boolean;
  /** Libellé lu à voix haute, quand la même note est aussi ailleurs à l'écran. */
  label?: string;
  /** Demandée dans « Série en cours » : curseur en bleu tant qu'elle n'est pas donnée. */
  asked?: boolean;
}

/** Contour cyan tant que la note attend une réponse ; une fois donnée, le cadre se fait discret. */
export const effortFrame = (value?: number) => `rounded-xl border bg-secondary p-3 ${value === undefined ? 'border-accent-blue/70' : 'border-border'}`;

// La note d'un exercice : le même curseur que celui des séries, avec ce à quoi il se rapporte.
const EffortPicker = ({ exerciseName, top, value, onPick, comparison, showName, highlight, label, asked }: EffortPickerProps) => {
  const easier = comparison?.trend === 'easier';
  const frame = highlight ? effortFrame(value) : '';
  return (
    <div data-effort-question className={`mt-3 ${frame}`}>
      <p className="truncate text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">{showName ? exerciseName : 'Tout l’exercice'}</span>
        {` · sur ${formatWeightDisplay(top.weight, exerciseName)} × ${top.reps}`}
      </p>
      <RpeSlider invite={asked} value={value} onChange={onPick} label={label ?? `RPE, ${exerciseName}`} className="mt-3" />
      {comparison && (
        <p className={`mt-2 flex items-center gap-1 text-[11px] ${easier ? 'text-success' : 'text-muted-foreground'}`}>
          {easier && <TrendingDown size={12} className="shrink-0" />}
          {comparison.trend === 'harder' && <TrendingUp size={12} className="shrink-0" />}
          <span className="truncate">{comparison.text}</span>
        </p>
      )}
    </div>
  );
};

export default EffortPicker;
