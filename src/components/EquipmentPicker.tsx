import { useState } from 'react';
import { Check, ChevronDown, Dumbbell } from 'lucide-react';
import { EQUIPMENT_LABELS, ExerciseEquipment } from '@/lib/types';

interface EquipmentPickerProps {
  value?: ExerciseEquipment;
  onChange: (equipment: ExerciseEquipment | undefined) => void;
}

/** La liste des matériels : la même sous la pastille de la carte et dans « ⋯ ». */
export const EquipmentChoices = ({ value, onChange }: EquipmentPickerProps) => (
  <ul>
    {[undefined, ...(Object.keys(EQUIPMENT_LABELS) as ExerciseEquipment[])].map(eq => (
      <li key={eq ?? 'none'}>
        <button
          type="button"
          aria-pressed={value === eq}
          onClick={() => onChange(eq)}
          className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm active:bg-accent-blue/20 ${value === eq ? 'text-accent-blue' : 'text-foreground'}`}
        >
          <span className="flex-1">{eq ? EQUIPMENT_LABELS[eq] : 'Non précisé'}</span>
          <Check size={14} className={value === eq ? '' : 'invisible'} />
        </button>
      </li>
    ))}
  </ul>
);

// Dans « ⋯ » : une ligne avec le matériel du jour ; la liste ne s'ouvre que si on la touche.
const EquipmentRow = ({ name, title = 'Matériel', value, onChange }: EquipmentPickerProps & { name: string; title?: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Matériel de ${name} : ${value ? EQUIPMENT_LABELS[value] : 'non précisé'}`}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-foreground active:bg-accent-blue/20"
      >
        <Dumbbell size={16} className="shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <span className="shrink-0 text-accent-blue">{value ? EQUIPMENT_LABELS[value] : 'Choisir'}</span>
        <ChevronDown size={14} aria-hidden className={`shrink-0 text-accent-blue transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mb-1 ml-3 border-l border-accent-blue/40 pl-1">
          <EquipmentChoices value={value} onChange={eq => { onChange(eq); setOpen(false); }} />
        </div>
      )}
    </>
  );
};

export default EquipmentRow;
