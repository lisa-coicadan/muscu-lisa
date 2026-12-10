import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import MethodCard from './OnboardingMethod';
import type { Exercise, ExerciseMethod } from '@/lib/types';
import type { DraftExercise, MethodSettings } from '@/lib/onboardingProgram';

interface Props {
  open: boolean;
  exercise: Exercise;
  /** Le Training Max du 5/3/1 est obligatoire : sans lui, « Valider » reste grisé. */
  onChange: (method: ExerciseMethod) => void;
  /** Cycle et semaine du 5/3/1 : corrigés par la logique 5/3/1 de l'app, pas seulement ce mouvement. */
  onWeekCycle: (week: number, cycle: number) => void;
  /** Fermeture avec « Valider ». */
  onValidate: () => void;
  /** Fermeture autrement (croix, hors de la fenêtre) : un 5/3/1 sans Training Max est retiré. */
  onDismiss: () => void;
}

/** Réglage d'une méthode en pop-up, comme au premier démarrage : Training Max, puis ses réglages. */
const MethodDialog = ({ open, exercise: ex, onChange, onWeekCycle, onValidate, onDismiss }: Props) => {
  const method = ex.method;
  if (!method) return null;
  const { type: _kind, ...settings } = method;
  const draft = { name: ex.name, sets: ex.sets, reps: ex.reps, method: method.type, settings } as unknown as DraftExercise;
  const patch = (p: MethodSettings) => {
    const week = (p as { currentWeek?: number }).currentWeek;
    const cycle = (p as { currentCycle?: number }).currentCycle;
    if (method.type === '531' && (week !== undefined || cycle !== undefined)) {
      onWeekCycle(week ?? method.currentWeek, cycle ?? method.currentCycle);
      return;
    }
    onChange({ ...method, ...p } as ExerciseMethod);
  };
  const missing = method.type === '531' && !method.trainingMax;
  return (
    <Dialog open={open} onOpenChange={o => { if (!o) onDismiss(); }}>
      <DialogContent className="max-h-[88dvh] w-[calc(100%-24px)] overflow-y-auto rounded-3xl p-3" onOpenAutoFocus={e => e.preventDefault()}>
        <DialogTitle className="sr-only">Méthode de {ex.name}</DialogTitle>
        <DialogDescription className="sr-only">Training Max et réglages de la méthode</DialogDescription>
        <MethodCard exercise={draft} simple={false} onChange={patch} defaultFine />
        {missing && <p className="text-center text-xs text-muted-foreground" role="status">Le Training Max est obligatoire pour le 5/3/1.</p>}
        <button type="button" disabled={missing} onClick={onValidate} className="btn-neon touch-target w-full rounded-2xl py-3 font-semibold disabled:opacity-40">Valider</button>
      </DialogContent>
    </Dialog>
  );
};

export default MethodDialog;
