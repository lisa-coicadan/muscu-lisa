import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const lift = (id: string, name: string): Exercise =>
  ({ id, name, sets: 3, reps: 5, method: { type: '531', trainingMax: 80, currentWeek: 3, currentCycle: 5 } });
const data = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [
    { id: 'wt1', name: 'Force', color: '0 0% 0%', exercises: [lift('a', 'Squat'), lift('b', 'Développé couché')] },
    { id: 'wt2', name: 'Autre jour', color: '0 0% 0%', exercises: [lift('c', 'Squat')] },
  ],
} as AppData;

const dialog = () => screen.queryByRole('dialog', { name: 'Mettre à jour le TM ?' });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const start = () => {
  const onUpdate = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdate} />);
  fireEvent.click(screen.getAllByRole('button', { name: /démarrer la séance/i })[0]);
  return onUpdate;
};
const miss = (exercise: number) => fireEvent.click(screen.getAllByRole('button', { name: /^Série 2 échouée/ })[exercise]);
const save = () => { click(/terminer la séance/i); click(/enregistrer la séance/i); };
const maxes = (onUpdate: ReturnType<typeof vi.fn>) => onUpdate.mock.calls.map(c => c[0].workoutTypes).filter(Boolean).pop()
  .flatMap((t: AppData['workoutTypes'][number]) => t.exercises.map(e => [e.id, (e.method as { trainingMax: number }).trainingMax]));

describe('Training Max après un échec 5/3/1 — à la fin de la séance', () => {
  it('ne demande rien pendant la séance, même après la saisie des reps', () => {
    start();
    miss(0);
    const reps = screen.getByLabelText('Répétitions réellement faites, série 2, Squat');
    fireEvent.change(reps, { target: { value: '1' } });
    fireEvent.blur(reps, { target: { value: '1' } });
    expect(dialog()).not.toBeInTheDocument();
  });

  it('propose la baisse après l’enregistrement, et l’applique au mouvement dans ses deux séances', () => {
    const onUpdate = start();
    miss(0);
    save();
    expect(dialog()).toHaveTextContent('Tu as raté une série de Squat');
    expect(screen.getByRole('button', { name: 'Garder 80 kg' })).toBeInTheDocument();
    click('Baisser à 62.5 kg');
    expect(maxes(onUpdate)).toEqual([['a', 62.5], ['b', 80], ['c', 62.5]]);
    expect(dialog()).not.toBeInTheDocument();
  });

  it('ne change rien quand elle garde son Training Max, et passe à l’exercice suivant', () => {
    const onUpdate = start();
    miss(0);
    miss(1);
    save();
    const before = onUpdate.mock.calls.length;
    click('Garder 80 kg');
    expect(dialog()).toHaveTextContent('Développé couché');
    click('Garder 80 kg');
    expect(dialog()).not.toBeInTheDocument();
    expect(onUpdate.mock.calls.length).toBe(before);
  });

  it('ne demande rien quand aucune série n’est ratée', () => {
    start();
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    expect(dialog()).not.toBeInTheDocument();
  });
});
