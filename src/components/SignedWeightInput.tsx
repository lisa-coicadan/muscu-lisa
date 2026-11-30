import { sanitizeDecimalInput } from '@/lib/decimalInput';

interface SignedWeightInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Vrai pour les exercices au poids de corps : une charge négative est une assistance. */
  signed: boolean;
}

// Champ « Poids » d'un vrai 1RM. Le clavier à virgule de l'iPhone n'a pas de touche « − » :
// sur les exercices au poids de corps, un bouton bascule le signe, comme le « +/− » des
// séries en séance.
const SignedWeightInput = ({ value, onChange, signed }: SignedWeightInputProps) => {
  const assisted = value.startsWith('-');

  return (
    <div className="flex items-center gap-2">
      {signed && (
        <button
          type="button"
          onClick={() => onChange(assisted ? value.slice(1) : `-${value}`)}
          className="touch-target shrink-0 rounded-xl bg-secondary text-lg font-bold text-foreground active:scale-95 transition-transform"
          aria-label={assisted
            ? 'Poids du corps, assisté (élastique/machine) — repasser en lesté'
            : 'Poids du corps, lesté — passer en assisté (élastique/machine)'}
          aria-pressed={assisted}
        >
          {assisted ? '−' : '+'}
        </button>
      )}
      <input
        autoFocus
        type="text"
        inputMode="decimal"
        aria-label="Poids du vrai 1RM (kg)"
        value={value}
        onChange={e => onChange(sanitizeDecimalInput(e.target.value, { allowNegative: signed }))}
        className="w-full min-w-0 bg-secondary text-foreground rounded-xl px-3 py-2.5 text-sm outline-none font-mono"
        placeholder="kg"
      />
    </div>
  );
};

export default SignedWeightInput;
