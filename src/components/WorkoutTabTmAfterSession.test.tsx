import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { openCard } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise, SessionLog } from '@/lib/types';

const lift = (id: string, name: string): Exercise =>
  ({ id, name, sets: 3, reps: 5, method: { type: '531', trainingMax: 80, currentWeek: 3, currentCycle: 5 } });
const data = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [
    { id: 'wt1', name: 'Force', color: '0 0% 0%', exercises: [lift('a', 'Squat'), lift('b', 'Développé couché')] },
    { id: 'wt2', name: 'Autre jour', color: '0 0% 0%', exercises: [lift('c', 'Squat')] },
  ],
} as AppData;

// Un échec seul ne propose rien : il faut que la séance d'avant ait aussi eu un échec sur le
// même mouvement.
const missed = (id: string, name: string): SessionLog => ({
  id, date: '2020-01-01', workoutTypeId: 'wt1', workoutTypeName: 'Force', startTime: 1577872800000,
  sets: [{ exerciseId: id, exerciseName: name, setNumber: 2, reps: 1, weight: 67.5, completed: true, failed: true }],
});
const withHistory = { ...data, sessions: [missed('a', 'Squat'), missed('b', 'Développé couché')] } as AppData;

const dialog = () => screen.queryByRole('dialog', { name: 'Mettre à jour le TM ?' });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const start = (source: AppData = withHistory) => {
  const onUpdate = vi.fn();
  render(<WorkoutTab data={source} onSaveSession={vi.fn()} onUpdateData={onUpdate} />);
  screen.getAllByRole('button', { expanded: false }).slice(0, 1).forEach(row => fireEvent.click(row)); // date passée : tout est replié
  fireEvent.click(screen.getAllByRole('button', { name: /démarrer la séance/i })[0]);
  return onUpdate;
};
const miss = (exercise: number) => {
  if (exercise) openCard('Développé couché');
  click(/^Série 2 échouée/);
};
const save = () => { click(/terminer la séance/i); click(/enregistrer la séance/i); };
const maxes = (onUpdate: ReturnType<typeof vi.fn>) => onUpdate.mock.calls.map(c => c[0].workoutTypes).filter(Boolean).pop()
  .flatMap((t: AppData['workoutTypes'][number]) => t.exercises.map(e => [e.id, (e.method as { trainingMax: number }).trainingMax]));

describe('Training Max après deux échecs de suite — à la fin de la séance', () => {
  it('ne demande rien pendant la séance, même après la saisie des reps', () => {
    start();
    miss(0);
    const reps = screen.getByLabelText('Répétitions réellement faites, série 2, Squat');
    fireEvent.change(reps, { target: { value: '1' } });
    fireEvent.blur(reps, { target: { value: '1' } });
    expect(dialog()).not.toBeInTheDocument();
  });

  it('ne dit rien après un échec isolé', () => {
    start({ ...data, sessions: [] } as AppData);
    miss(0);
    save();
    expect(dialog()).not.toBeInTheDocument();
  });

  it('propose la baisse au deuxième échec de suite, et l’applique au mouvement dans ses deux séances', () => {
    const onUpdate = start();
    miss(0);
    save();
    expect(dialog()).toHaveTextContent('Tu as raté une série de Squat deux séances de suite');
    expect(screen.getByRole('button', { name: 'Garder 80 kg' })).toBeInTheDocument();
    click('Baisser à 62.5 kg');
    expect(maxes(onUpdate)).toEqual([['a', 62.5], ['b', 80], ['c', 62.5]]);
    expect(dialog()).not.toBeInTheDocument();
  });

  it('garder le Training Max le laisse tel quel mais remet le décompte à zéro, et passe à l’exercice suivant', () => {
    const onUpdate = start();
    miss(0);
    miss(1);
    save();
    click('Garder 80 kg');
    expect(dialog()).toHaveTextContent('Développé couché');
    click('Garder 80 kg');
    expect(dialog()).not.toBeInTheDocument();
    expect(maxes(onUpdate)).toEqual([['a', 80], ['b', 80], ['c', 80]]);
    // Chaque réponse note la date sur son mouvement (le Squat de ses deux séances, puis le développé).
    const [first, second] = onUpdate.mock.calls.map(c => c[0].workoutTypes).filter(Boolean)
      .map((types: AppData['workoutTypes']) => types.flatMap(t => t.exercises.map(e => [e.id, !!(e.method as { tmReviewedAt?: string }).tmReviewedAt])));
    expect(first).toEqual([['a', true], ['b', false], ['c', true]]);
    expect(second).toEqual([['a', false], ['b', true], ['c', false]]);
  });

  it('ne redemande pas tant que la séance d’avant précède la dernière réponse', () => {
    const answered = { ...data, workoutTypes: data.workoutTypes.map(t => ({ ...t, exercises: t.exercises.map(e => ({ ...e, method: { ...e.method, tmReviewedAt: '2020-01-01' } })) })), sessions: withHistory.sessions } as AppData;
    start(answered);
    miss(0);
    save();
    expect(dialog()).not.toBeInTheDocument();
  });

  it('ne demande rien quand aucune série n’est ratée', () => {
    start();
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    expect(dialog()).not.toBeInTheDocument();
  });
});
