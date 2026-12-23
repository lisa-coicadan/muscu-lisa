import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { openCard } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise, SessionLog } from '@/lib/types';

const curl: Exercise = { id: 'a', name: 'Curl pupitre', sets: 2, reps: 10 };
const press: Exercise = { id: 'b', name: 'Leg press', sets: 4, reps: 12 };
const past: SessionLog = {
  id: 'p', date: '2026-01-01', workoutTypeId: 'autre', workoutTypeName: 'Autre', startTime: 0,
  sets: [40, 45, 50].map((weight, i) => ({ exerciseId: 'z', exerciseName: 'Rowing barre', setNumber: i + 1, reps: 8 - i, weight, completed: true })),
};
const start = (exercises: Exercise[] = [curl, press], extra: Partial<AppData> = {}) => {
  const onSave = vi.fn();
  const onUpdate = vi.fn();
  render(<WorkoutTab data={{ ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'w', name: 'Haut', color: '0 0% 0%', exercises }], ...extra } as AppData} onSaveSession={onSave} onUpdateData={onUpdate} />);
  click(/démarrer la séance/i);
  return { onSave, onUpdate };
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const query = (name: string | RegExp) => screen.queryByRole('button', { name });

describe('séance en cours — un seul exercice ouvert', () => {
  it('ouvre le premier, montre les autres sur une ligne avec leur volume, et change au toucher', () => {
    start([curl, press, { id: 'c', name: 'Face pull', sets: 3, reps: 5, method: { type: 'cluster', trainingMax: 60 } } as Exercise]);
    // Les exercices à méthode restent en tête, comme avant.
    expect(query('Options de Face pull')).toBeInTheDocument();
    expect(query('Ouvrir Leg press')).toHaveTextContent('4 × 12');
    openCard('Curl pupitre');
    expect(query('Ouvrir Face pull')).toHaveTextContent(/Cluster \d+ × \d+/);
    openCard('Leg press');
    expect(query('Options de Leg press')).toBeInTheDocument();
    expect(query('Options de Curl pupitre')).not.toBeInTheDocument();
  });

  it('la ligne repliée compte les séries faites, puis dit « terminé »', () => {
    start();
    click('Valider Série 1');
    openCard('Leg press');
    expect(query('Ouvrir Curl pupitre')).toHaveTextContent('1/2');
    openCard('Curl pupitre');
    click('Valider Série 2');
    // Fini, il reste ouvert : rien ne se referme sous le doigt.
    expect(query('Options de Curl pupitre')).toBeInTheDocument();
    openCard('Leg press');
    expect(query('Ouvrir Curl pupitre, terminé')).toBeInTheDocument();
  });

  it('lier puis délier un superset garde la carte ouverte', () => {
    start();
    click('Options de Curl pupitre');
    click('Lier avec Leg press');
    expect(query('Options du superset Curl pupitre + Leg press')).toBeInTheDocument();
    click('Délier le superset Curl pupitre + Leg press');
    expect(query('Options de Curl pupitre')).toBeInTheDocument();
  });

  it('historique et note sont sur la carte', () => {
    start();
    expect(query('Ajouter une note pour Curl pupitre')).toBeInTheDocument();
    click('Historique de Curl pupitre');
    expect(query('Options de Curl pupitre')).not.toBeInTheDocument();
  });
});

describe('« ⋯ » de la séance', () => {
  it('règle le repos par défaut, « Série en cours » et l’abandon', () => {
    const { onUpdate } = start();
    click('Options de la séance');
    expect(query('Jour de test — tester un 1RM')).not.toBeInTheDocument(); // aucun exercice de force
    click('15 secondes de repos en plus');
    expect(onUpdate).toHaveBeenCalledWith({ restDuration: 105 });
    expect(within(screen.getByRole('group', { name: 'Repos par défaut' })).getByText('1:45')).toBeInTheDocument();
    // Un interrupteur : il laisse le menu ouvert, et reflète ce qui est affiché.
    const dock = () => screen.getByRole('switch', { name: '« Série en cours » en bas' });
    expect(dock()).not.toBeChecked();
    fireEvent.click(dock());
    expect(dock()).toBeChecked();
    expect(screen.getByRole('region', { name: 'Série en cours', hidden: true })).toBeInTheDocument();
    click('Abandonner la séance');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('ajouter un exercice', () => {
  it('se cherche par son nom et reprend les séries, charges et reps de la dernière fois', () => {
    const { onSave } = start([curl], { sessions: [past] });
    click(/Ajouter un exercice/);
    fireEvent.change(screen.getByPlaceholderText(/exercice/i), { target: { value: 'rowing barre' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Rowing barre/i })[0]);
    expect(screen.getAllByLabelText(/^Poids .*Rowing barre/).map(i => (i as HTMLInputElement).value)).toEqual(['40', '45', '50']);
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    expect(onSave.mock.calls[0][0].sets.filter((s: { exerciseName: string }) => s.exerciseName === 'Rowing barre').map((s: { reps: number }) => s.reps)).toEqual([8, 7, 6]);
  });

  it('lié en superset pendant la séance, il a sa colonne comme un superset prévu', () => {
    const { onSave } = start([curl]);
    click(/Ajouter un exercice/);
    fireEvent.change(screen.getByPlaceholderText(/exercice/i), { target: { value: 'Dips banc' } });
    fireEvent.keyDown(screen.getByPlaceholderText(/exercice/i), { key: 'Enter' });
    const added = screen.queryByRole('button', { name: 'Options de Dips banc' });
    if (!added) fireEvent.click(screen.getAllByRole('button', { name: /Dips banc/i })[0]);
    click('Options de Dips banc');
    click('Lier avec Curl pupitre');
    ['Curl pupitre', 'Dips banc'].forEach(name => {
      const column = within(screen.getByRole('group', { name }));
      expect(column.getByRole('button', { name: `Historique de ${name}` })).toBeInTheDocument();
      expect(column.getByRole('button', { name: /^Matériel/ })).toBeInTheDocument();
    });
    // La note se garde dans le programme : sur celui des deux qui y est.
    expect(query('Ajouter une note pour Curl pupitre')).toBeInTheDocument();
    // Matériel changé alors que tout est fait : la série ajoutée ensuite porte le nouveau.
    screen.getAllByRole('button', { name: /^Valider la série/ }).forEach(b => fireEvent.click(b));
    fireEvent.click(within(screen.getByRole('group', { name: 'Dips banc' })).getByRole('button', { name: /^Matériel/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Machine' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    click(/Ajouter une série/);
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    const dips = onSave.mock.calls[0][0].sets.filter((s: { exerciseName: string }) => s.exerciseName === 'Dips banc');
    expect(dips.at(-1).equipment).toBe('machine');
    expect(dips[0].equipment).not.toBe('machine');
  });

  it('un exercice jamais nommé n’est pas enregistré', () => {
    const { onSave } = start([curl]);
    click(/Ajouter un exercice/);
    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    expect(new Set(onSave.mock.calls[0][0].sets.map((s: { exerciseName: string }) => s.exerciseName))).toEqual(new Set(['Curl pupitre']));
  });
});

describe('déplacer un exercice ouvert', () => {
  it('le replie le temps du glissement, puis le rouvre', () => {
    vi.useFakeTimers();
    start([curl, { ...curl, id: 'z', name: 'Leg press' }]);
    const card = document.querySelector<HTMLElement>('[data-exercise-card]')!;
    const folded = () => within(card).queryByRole('button', { name: 'Ouvrir Curl pupitre' });
    expect(folded()).toBeNull();
    const handle = within(card).getByRole('button', { name: 'Réorganiser' });
    fireEvent.touchStart(handle, { touches: [{ clientX: 10, clientY: 10 }] });
    act(() => { vi.advanceTimersByTime(250); });
    expect(folded()).toBeInTheDocument();
    fireEvent.touchEnd(handle);
    act(() => { vi.advanceTimersByTime(500); });
    expect(folded()).toBeNull();
    vi.useRealTimers();
  });
});

describe('le bas de la séance', () => {
  it('met « Ajouter un exercice » et le cardio sur la même ligne', () => {
    start([curl]);
    const add = query(/Ajouter un exercice/)!;
    expect(add.nextElementSibling).toBe(query('Finir par du cardio'));
    expect(add.parentElement).toHaveClass('grid-cols-2');
  });
});
