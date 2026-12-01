import { Minus, Plus } from 'lucide-react';

interface LegacyDifficultyProps {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}

// L'ancienne note de difficulté (1 à 10) n'est plus saisie depuis la « forme », mais celles qui
// existent restent affichées. Une note doublée par erreur sur un téléphone ne se reconnaît pas
// automatiquement : ici, on la corrige à la main, ou on la retire.
const LegacyDifficulty = ({ value, onChange }: LegacyDifficultyProps) => {
  if (value === undefined) return null;
  const step = 'touch-target inline-flex items-center justify-center rounded-lg bg-secondary text-foreground disabled:opacity-40';
  return (
    <div className="mt-2 flex items-center gap-2">
      <p className="flex-1 text-[11px] text-muted-foreground">Ancienne note conservée : difficulté {value}/10</p>
      <button type="button" className={step} disabled={value <= 1} onClick={() => onChange(value - 1)} aria-label="Baisser l’ancienne note">
        <Minus size={14} />
      </button>
      <button type="button" className={step} disabled={value >= 10} onClick={() => onChange(value + 1)} aria-label="Monter l’ancienne note">
        <Plus size={14} />
      </button>
      <button
        type="button"
        onClick={() => onChange(undefined)}
        className="touch-target inline-flex items-center px-1 text-[11px] text-muted-foreground underline underline-offset-4 active:text-destructive"
        aria-label="Retirer l’ancienne note"
      >
        Retirer
      </button>
    </div>
  );
};

export default LegacyDifficulty;
