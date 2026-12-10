import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import MethodCard from './OnboardingMethod';
import type { Exercise, ExerciseMethod } from '@/lib/types';
import type { DraftExercise, MethodSettings } from '@/lib/onboardingProgram';

interface Props {
  open: boolean;
  exercise: Exercise;
  /** Méthode qui existait déjà : son Training Max est considéré comme rempli, même à 0. */
  filledInitially: boolean;
  onChange: (method: ExerciseMethod) => void;
  /** Cycle et semaine du 5/3/1 : corrigés par la logique 5/3/1 de l'app, pas seulement ce mouvement. */
  onWeekCycle: (week: number, cycle: number) => void;
  /** Fermeture avec « Valider ». */
  onValidate: () => void;
  /** Fermeture autrement (croix, hors de la fenêtre). */
  onDismiss: () => void;
}

/** Réglage d'une méthode en pop-up, comme au premier démarrage : Training Max, puis ses réglages. */
const MethodDialog = ({ open, exercise: ex, filledInitially, onChange, onWeekCycle, onValidate, onDismiss }: Props) => {
  const method = ex.method;
  // Le Training Max doit être rempli (0 permis) : sans lui, « Valider » reste grisé.
  const [touched, setTouched] = useState(filledInitially);
  useEffect(() => { if (open) setTouched(filledInitially); }, [open, filledInitially]);
  if (!method) return null;
  const { type: _kind, ...settings } = method;
  const draft = { name: ex.name, sets: ex.sets, reps: ex.reps, method: method.type, settings } as unknown as DraftExercise;
  const patch = (p: MethodSettings) => {
    if ('trainingMax' in p) setTouched(true);
    const week = (p as { currentWeek?: number }).currentWeek;
    const cycle = (p as { currentCycle?: number }).currentCycle;
    if (method.type === '531' && (week !== undefined || cycle !== undefined)) {
      onWeekCycle(week ?? method.currentWeek, cycle ?? method.currentCycle);
      return;
    }
    onChange({ ...method, ...p } as ExerciseMethod);
  };
  const missing = !touched && !method.trainingMax;
  return (
    <Dialog open={open} onOpenChange={o => { if (!o) onDismiss(); }}>
      <DialogContent className="max-h-[88dvh] w-[calc(100%-24px)] overflow-y-auto rounded-3xl p-3" onOpenAutoFocus={e => e.preventDefault()}>
        <DialogTitle className="sr-only">Méthode de {ex.name}</DialogTitle>
        <DialogDescription className="sr-only">Training Max et réglages de la méthode</DialogDescription>
        <DialogClose aria-label="Fermer" className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95"><X size={18} /></DialogClose>
        <MethodCard exercise={draft} simple={false} onChange={patch} defaultFine={method.type !== 'cluster'} tmFilled={touched} />
        {missing && <p className="text-center text-xs text-muted-foreground" role="status">Remplis le Training Max pour valider.</p>}
        <button type="button" disabled={missing} onClick={onValidate} className="btn-neon touch-target w-full rounded-2xl py-3 font-semibold disabled:opacity-40">Valider</button>
      </DialogContent>
    </Dialog>
  );
};

export default MethodDialog;
