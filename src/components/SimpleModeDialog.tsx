import { EyeOff } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { METHOD_LABELS } from './ExerciseCard';
import type { WorkoutType } from '@/lib/types';

interface Props {
  open: boolean;
  /** Séances telles qu'elles sont maintenant : sert à compter les exercices en méthode. */
  workoutTypes: WorkoutType[];
  onConfirm: () => void;
  onCancel: () => void;
}

/** « Es-tu sûre ? » avant de passer de Complet à Simple : dit ce qui disparaît de l'écran, et que rien n'est effacé. */
const SimpleModeDialog = ({ open, workoutTypes, onConfirm, onCancel }: Props) => {
  const withMethod = workoutTypes.flatMap(t => t.exercises).filter(e => e.method);
  const lost = [
    'Le suivi du RPE série par série et le ressenti',
    'Le Training Max et les tests de 1RM',
    'La proposition de décharge (deload)',
    'Les records de force',
  ];
  return (
    <Dialog open={open} onOpenChange={o => { if (!o) onCancel(); }}>
      <DialogContent className="w-[calc(100%-32px)] max-w-sm gap-0 rounded-3xl border-border/60 p-5" onOpenAutoFocus={e => e.preventDefault()}>
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#ff1fa9]/15 text-[#ff1fa9]"><EyeOff size={22} /></div>
        <DialogTitle className="text-center text-xl font-bold">Passer en mode Simple ?</DialogTitle>
        <DialogDescription className="mt-1 text-center text-sm text-muted-foreground">
          L’app masque les options d’optimisation. Rien n’est effacé : si tu reviens en Complet, tout revient.
        </DialogDescription>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ce que tu ne verras plus</p>
        <ul className="mt-2 space-y-1.5 rounded-2xl bg-secondary/60 p-3 text-sm text-foreground">
          {withMethod.length > 0 && (
            <li>
              <span className="font-semibold">{withMethod.length} exercice{withMethod.length > 1 ? 's' : ''} en méthode</span>{withMethod.length > 1 ? ' deviennent des exercices normaux' : ' devient un exercice normal'} :
              <span className="block text-xs text-muted-foreground">{withMethod.map(e => `${e.name} (${METHOD_LABELS[e.method!.type]})`).join(', ')}</span>
            </li>
          )}
          {lost.map(l => <li key={l}>{l}</li>)}
        </ul>
        <div className="mt-5 space-y-2">
          <button type="button" onClick={onConfirm} className="btn-neon touch-target w-full rounded-2xl py-3 font-semibold active:scale-95">Passer en Simple</button>
          <button type="button" onClick={onCancel} className="touch-target w-full rounded-2xl py-3 text-sm font-semibold text-muted-foreground active:scale-95">Rester en Complet</button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SimpleModeDialog;
