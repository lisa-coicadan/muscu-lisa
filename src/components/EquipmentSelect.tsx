import { EQUIPMENT_LABELS, type ExerciseEquipment } from '@/lib/types';
import { equipmentKind, equipmentOptions } from '@/lib/equipment';

/** Liste de matériel d'un exercice (ou d'aide pour tractions/dips). `undefined` = non précisé. */
const EquipmentSelect = ({ exerciseName, value, onChange }: {
  exerciseName: string;
  value: ExerciseEquipment | undefined;
  onChange: (value: ExerciseEquipment | undefined) => void;
}) => {
  const assist = equipmentKind(exerciseName) === 'assist';
  const options = equipmentOptions(exerciseName);
  if (value && !options.includes(value)) options.push(value);
  return (
    <select
      value={value ?? ''}
      onChange={e => onChange((e.target.value || undefined) as ExerciseEquipment | undefined)}
      aria-label={`${assist ? 'Aide' : 'Matériel'} : ${exerciseName}`}
      className="min-h-11 shrink-0 rounded-lg border border-accent-blue/40 bg-background/60 px-2 text-sm text-foreground"
    >
      <option value="">{assist ? 'Sans aide' : 'Je ne sais pas'}</option>
      {options.map(o => <option key={o} value={o}>{assist ? `Aide ${EQUIPMENT_LABELS[o].toLowerCase()}` : EQUIPMENT_LABELS[o]}</option>)}
    </select>
  );
};

export default EquipmentSelect;
