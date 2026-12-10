import { useState } from 'react';
import { Check, MoreHorizontal, Trash2 } from 'lucide-react';
import EquipmentSelect from './EquipmentSelect';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { METHOD_LABELS, type MethodKind, type CardFlag } from './ExerciseCard';
import type { ExerciseEquipment } from '@/lib/types';

interface Props {
  name: string;
  equipment?: ExerciseEquipment;
  unilateral?: boolean;
  dropset?: boolean;
  timed?: boolean;
  maxReps?: boolean;
  method?: MethodKind;
  inSuperset?: boolean;
  partners: { id: string; name: string }[];
  showMethods: boolean;
  onEquipment: (v: ExerciseEquipment | undefined) => void;
  onFlag: (flag: CardFlag, on: boolean) => void;
  onMaxReps: (on: boolean) => void;
  onMethod: (method: MethodKind | undefined) => void;
  onPair: (partnerId: string) => void;
  onUnpair: () => void;
  onRemove: () => void;
}

/**
 * Le menu « ⋯ » d'un exercice, identique à celui des Réglages (ExerciseCard), pour corriger
 * une séance passée. Mêmes lignes, mêmes classes : si l'un change, changer l'autre.
 */
const EditExerciseMenu = ({ name, equipment, unilateral, dropset, timed, maxReps, method, inSuperset, partners, showMethods, onEquipment, onFlag, onMaxReps, onMethod, onPair, onUnpair, onRemove }: Props) => {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<'superset' | null>(null);
  const close = () => { setOpen(false); setSub(null); };
  const label = name || 'exercice';
  const seg = (on: boolean) => `flex-1 min-h-9 rounded-lg text-xs font-semibold ${on ? 'bg-[#ff1fa9]/15 text-[#ff1fa9]' : 'text-muted-foreground'}`;
  const item = 'flex w-full min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-left text-sm active:bg-secondary';
  return (
    <Popover open={open} onOpenChange={o => (o ? setOpen(true) : close())}>
      <PopoverTrigger className="touch-target flex shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors active:scale-95 data-[state=open]:bg-accent-blue/15 data-[state=open]:text-accent-blue" aria-label={`Options de ${label}`}>
        <MoreHorizontal size={20} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-1 p-1.5" onOpenAutoFocus={ev => ev.preventDefault()}>
            <div className="flex min-h-11 items-center justify-between px-2 text-sm">
              <span className="text-muted-foreground">Matériel</span>
              <EquipmentSelect compact exerciseName={name} value={equipment} onChange={onEquipment} />
            </div>
            <button type="button" aria-pressed={!!unilateral} onClick={() => onFlag('unilateral', !unilateral)} className={`${item} ${unilateral ? 'text-accent-blue' : ''}`}>Unilatéral {unilateral && <Check size={16} />}</button>
            <button type="button" aria-pressed={!!dropset} onClick={() => onFlag('dropset', !dropset)} className={`${item} ${dropset ? 'text-accent-blue' : ''}`}>Drop set {dropset && <Check size={16} />}</button>
            {showMethods && !inSuperset && (
              <div className="flex flex-wrap gap-1 px-1 pt-1">
                {(Object.keys(METHOD_LABELS) as MethodKind[]).map(m => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={method === m}
                    onClick={() => { close(); onMethod(method === m ? undefined : m); }}
                    className={`min-h-11 rounded-full border px-3 text-sm ${method === m ? 'border-[#ff1fa9] bg-[#ff1fa9]/10 text-[#ff1fa9]' : 'border-border text-foreground'}`}
                  >
                    {METHOD_LABELS[m]}
                  </button>
                ))}
              </div>
            )}
            {!method && (
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-0.5" role="radiogroup" aria-label="Comptage">
                <button type="button" role="radio" aria-checked={!timed} onClick={() => onFlag('timed', false)} className={seg(!timed)}>Reps</button>
                <button type="button" role="radio" aria-checked={!!timed} onClick={() => onFlag('timed', true)} className={seg(!!timed)}>Sec</button>
              </div>
            )}
            {!method && !timed && (
              <button type="button" aria-pressed={!!maxReps} onClick={() => onMaxReps(!maxReps)} className={`${item} ${maxReps ? 'text-accent-blue' : ''}`}>Max de reps {maxReps && <Check size={16} />}</button>
            )}
            {inSuperset ? (
              <button type="button" className={`${item} text-accent-blue`} onClick={() => { close(); onUnpair(); }}>Dissocier le superset</button>
            ) : !method && partners.length > 0 && (
              <Popover open={sub === 'superset'} onOpenChange={o => setSub(o ? 'superset' : null)}>
                    <PopoverTrigger className={item}>Superset avec… <span aria-hidden className="text-muted-foreground">›</span></PopoverTrigger>
                    <PopoverContent side="top" align="start" sideOffset={6} className="z-[60] w-64 space-y-1 p-1.5" onOpenAutoFocus={ev => ev.preventDefault()}>
                      <p className="px-2 pt-1 text-xs text-muted-foreground">Superset avec…</p>
                      {partners.map(p => (
                        <button key={p.id} type="button" className={item} onClick={() => { close(); onPair(p.id); }}>{p.name || 'Sans nom'}</button>
                      ))}
                    </PopoverContent>
                  </Popover>
            )}
            <button type="button" onClick={() => { close(); onRemove(); }} className={`${item} font-bold text-destructive`}>
              <span className="flex items-center gap-2"><Trash2 size={16} /> Supprimer l’exercice</span>
            </button>
                </PopoverContent>
    </Popover>
  );
};

export default EditExerciseMenu;
