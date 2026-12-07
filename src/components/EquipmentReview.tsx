import { useState } from 'react';
import type { ExerciseEquipment, WorkoutType } from '@/lib/types';
import { exercisesMissingEquipment, suggestEquipment } from '@/lib/equipment';
import EquipmentSelect from './EquipmentSelect';

/** Proposé une seule fois à qui avait déjà un programme. Rien n'est écrit sans « Valider ». */
const EquipmentReview = ({ types, onDone }: { types: WorkoutType[]; onDone: (types?: WorkoutType[]) => void }) => {
  const [missing] = useState(() => exercisesMissingEquipment(types));
  // Un même exercice présent dans plusieurs séances n'est demandé qu'une fois.
  const key = (name: string) => name.trim().toLowerCase();
  const rows = missing.filter((e, i) => missing.findIndex(x => key(x.name) === key(e.name)) === i);
  const [choices, setChoices] = useState<Record<string, ExerciseEquipment | undefined>>(
    () => Object.fromEntries(rows.map(e => [key(e.name), suggestEquipment(e.name)])),
  );
  const save = () => onDone(types.map(t => ({
    ...t,
    exercises: t.exercises.map(e => (!e.equipment && choices[key(e.name)] ? { ...e, equipment: choices[key(e.name)] } : e)),
  })));
  return (
    // Boutons hors de la zone qui défile : on peut toujours sortir, même avec une longue liste.
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Précise ton matériel"
      className="fixed inset-0 z-[60] mx-auto flex max-w-lg flex-col bg-background px-4"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1rem)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 0.5rem)' }}
    >
      <h2 className="text-center text-2xl font-bold text-foreground">Précise ton matériel</h2>
      <p className="mb-3 mt-1 text-center text-sm text-muted-foreground">Vérifie nos suggestions. Tes séances passées ne changent pas.</p>
      <div className="mb-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <ul className="glass-card divide-y divide-border/70 px-4">
        {rows.map(e => (
          <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm text-foreground">
            <span className="min-w-0">{e.name}</span>
            <EquipmentSelect exerciseName={e.name} value={choices[key(e.name)]} onChange={v => setChoices(c => ({ ...c, [key(e.name)]: v }))} />
          </li>
        ))}
      </ul>
      </div>
      <button type="button" onClick={save} className="min-h-12 w-full shrink-0 rounded-xl bg-primary font-semibold text-primary-foreground">Valider</button>
      <button type="button" onClick={() => onDone()} className="min-h-11 w-full shrink-0 text-sm text-muted-foreground">Plus tard</button>
    </div>
  );
};

export default EquipmentReview;
