import { useState } from 'react';
import type { ExerciseEquipment, WorkoutType } from '@/lib/types';
import { exercisesMissingEquipment, suggestEquipment } from '@/lib/equipment';
import EquipmentSelect from './EquipmentSelect';

/** Proposé une seule fois à qui avait déjà un programme. Rien n'est écrit sans « Valider ». */
const EquipmentReview = ({ types, onDone }: { types: WorkoutType[]; onDone: (types?: WorkoutType[]) => void }) => {
  const [missing] = useState(() => exercisesMissingEquipment(types));
  const [choices, setChoices] = useState<Record<string, ExerciseEquipment | undefined>>(
    () => Object.fromEntries(missing.map(e => [e.id, suggestEquipment(e.name)])),
  );
  const save = () => onDone(types.map(t => ({
    ...t,
    exercises: t.exercises.map(e => (choices[e.id] ? { ...e, equipment: choices[e.id] } : e)),
  })));
  return (
    <div role="dialog" aria-modal="true" aria-label="Précise ton matériel" className="fixed inset-0 z-[60] overflow-y-auto bg-background p-4 pb-10">
      <h2 className="mt-6 text-center text-2xl font-bold text-foreground">Précise ton matériel</h2>
      <p className="mb-4 mt-1 text-center text-sm text-muted-foreground">Vérifie nos suggestions. Tes séances passées ne changent pas.</p>
      <ul className="glass-card mb-4 divide-y divide-border/70 px-4">
        {missing.map(e => (
          <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm text-foreground">
            <span className="min-w-0">{e.name}</span>
            <EquipmentSelect exerciseName={e.name} value={choices[e.id]} onChange={v => setChoices(c => ({ ...c, [e.id]: v }))} />
          </li>
        ))}
      </ul>
      <button type="button" onClick={save} className="min-h-12 w-full rounded-xl bg-primary font-semibold text-primary-foreground">Valider</button>
      <button type="button" onClick={() => onDone()} className="min-h-11 w-full text-sm text-muted-foreground">Plus tard</button>
    </div>
  );
};

export default EquipmentReview;
