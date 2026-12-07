import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const data: AppData = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [{ id: 'wt', name: 'Push', color: '0 0% 50%', exercises: [
    { id: 'a', name: 'Curl pupitre', sets: 2, reps: 10, weight: 10 },
    { id: 'b', name: 'Pec deck', sets: 1, reps: 12, weight: 20 },
  ] }],
};

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.scrollTo = () => {};
  vi.stubEnv('VITE_APP_CHANNEL', 'dev');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('photo du prévu en séance', () => {
  it('est enregistrée avec la séance, même quand des séries restent à faire', () => {
    const onSaveSession = vi.fn();
    const onUpdateData = vi.fn();
    render(<WorkoutTab data={data} onSaveSession={onSaveSession} onUpdateData={onUpdateData} selectedDate={null} onClearSelectedDate={vi.fn()} />);
    click('Démarrer la séance');
    const expected = [
      { exerciseId: 'a', name: 'Curl pupitre', reps: [10, 10] },
      { exerciseId: 'b', name: 'Pec deck', reps: [12] },
    ];
    // Le brouillon la garde aussi : fermer l'app en pleine séance ne la perd pas.
    expect(onUpdateData).toHaveBeenCalledWith({ draftSession: expect.objectContaining({ plan: expected }) });
    fireEvent.click(screen.getAllByRole('button', { name: 'Valider Série 1' })[0]);
    click(/terminer la séance/i);
    if (screen.queryByRole('button', { name: /terminer quand même/i })) click(/terminer quand même/i);
    click(/enregistrer la séance/i);
    expect(onSaveSession.mock.calls[0][0].plan).toEqual(expected);
  }, 20000);

  it('hors « Muscu DEV », rien n\'est ajouté à la séance (fonction pas terminée)', () => {
    vi.stubEnv('VITE_APP_CHANNEL', 'prod');
    const onSaveSession = vi.fn();
    render(<WorkoutTab data={data} onSaveSession={onSaveSession} onUpdateData={vi.fn()} selectedDate={null} onClearSelectedDate={vi.fn()} />);
    click('Démarrer la séance');
    fireEvent.click(screen.getAllByRole('button', { name: 'Valider Série 1' })[0]);
    click(/terminer la séance/i);
    if (screen.queryByRole('button', { name: /terminer quand même/i })) click(/terminer quand même/i);
    click(/enregistrer la séance/i);
    expect(onSaveSession.mock.calls[0][0].plan).toBeUndefined();
  }, 20000);

  it('reprendre un brouillon d\'avant n\'invente pas de prévu', () => {
    const onSaveSession = vi.fn();
    const sets = [{ exerciseId: 'a', exerciseName: 'Curl pupitre', setNumber: 1, reps: 10, weight: 10, completed: true }];
    render(<WorkoutTab data={{ ...data, draftSession: { workoutTypeId: 'wt', sets, startTime: Date.now() } }}
      onSaveSession={onSaveSession} onUpdateData={vi.fn()} selectedDate={null} onClearSelectedDate={vi.fn()} />);
    click(/reprendre/i);
    click(/terminer la séance/i);
    if (screen.queryByRole('button', { name: /terminer quand même/i })) click(/terminer quand même/i);
    click(/enregistrer la séance/i);
    expect(onSaveSession.mock.calls[0][0].plan).toBeUndefined();
  }, 20000);
});
