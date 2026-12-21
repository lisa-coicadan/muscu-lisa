import { useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { SessionLog, WorkoutType } from '@/lib/types';
import { ExerciseTags, exerciseLabel, freeHistory, knownExercises, recognizeExercise, searchExercises } from '@/lib/freeHistory';
import { formatWeightDisplay } from '@/lib/exerciseNormalize';

interface Props {
  title: string;
  initial: string;
  sessions: SessionLog[];
  workoutTypes: WorkoutType[];
  autoFocus: boolean;
  onPick: (exercise: ExerciseTags) => void;
  /** Exercice déjà nommé : on peut renoncer à changer. Sinon, on peut le supprimer. */
  onCancel?: () => void;
  onRemove?: () => void;
}

const shortDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

// Séance libre : le nom d'un exercice, avec ceux déjà faits proposés pendant la saisie.
const FreeExerciseName = ({ title, initial, sessions, workoutTypes, autoFocus, onPick, onCancel, onRemove }: Props) => {
  const [text, setText] = useState(initial);
  const typed = text.trim();
  const known = useMemo(() => knownExercises(sessions), [sessions]);
  const found = useMemo(() => searchExercises(known, typed), [known, typed]);
  const kept = useMemo(() => recognizeExercise(known, typed), [known, typed]);
  const detail = (e: ExerciseTags) => {
    const last = freeHistory(sessions, workoutTypes, e);
    if (!last) return 'Nouvel exercice, sans charge connue';
    const load = last.timed ? `${last.reps[0]} s` : formatWeightDisplay(last.weights[0], e.exerciseName);
    return `${load} · ${shortDate(last.date)}, ${last.typeName}`;
  };
  // « Garder » ferait doublon quand le nom tapé est exactement celui d'une proposition.
  const same = found.some(k => k.label.toLowerCase() === typed.toLowerCase());
  const row = 'flex min-h-[52px] w-full flex-col justify-center px-3 py-2 text-left active:bg-accent-blue/15';
  const corner = 'touch-target inline-flex shrink-0 items-center justify-center text-muted-foreground';

  return (
    <div className="glass-card p-4">
      <div className="mb-2 flex min-h-11 items-center justify-between">
        <label htmlFor="free-exercise-name" className="text-xs font-semibold text-muted-foreground">{title}</label>
        {onCancel
          ? <button type="button" onClick={onCancel} className={corner} aria-label="Garder l’ancien nom"><X size={16} /></button>
          : onRemove && <button type="button" onClick={onRemove} className={corner} aria-label="Supprimer cet exercice"><Trash2 size={16} /></button>}
      </div>
      <input
        id="free-exercise-name"
        autoFocus={autoFocus}
        autoComplete="off"
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && typed) onPick(same ? found.find(k => k.label.toLowerCase() === typed.toLowerCase())! : kept); }}
        placeholder="Nom de l’exercice"
        className="w-full rounded-xl border border-accent-blue/50 bg-background/60 px-3 py-3 text-base text-foreground outline-none"
      />
      {typed && (
        <ul className="mt-2 divide-y divide-border/60 overflow-hidden rounded-xl bg-secondary/50" aria-label="Exercices proposés">
          {found.map(k => (
            <li key={`${k.exerciseName}|${k.label}`}>
              <button type="button" className={row} onClick={() => onPick(k)}>
                <span className="text-sm font-semibold text-foreground">{exerciseLabel(k)}</span>
                <span className="text-xs text-muted-foreground">{detail(k)}</span>
              </button>
            </li>
          ))}
          {!same && (
            <li>
              <button type="button" className={row} onClick={() => onPick(kept)}>
                <span className="text-sm font-semibold text-accent-blue">Garder « {typed} »</span>
                <span className="text-xs text-muted-foreground">{detail(kept)}</span>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
};

export default FreeExerciseName;
