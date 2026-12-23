import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';
import { buildDeloadDeactivatePatch } from '@/lib/deload';

const lift = (id: string, name: string): Exercise =>
  ({ id, name, sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } });
const data = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [
    { id: 's', name: 'Squat lourd', color: '0 0% 0%', exercises: [lift('a', 'Squat'), lift('b', 'Soulevé de terre')] },
    { id: 'p', name: 'Bench lourd', color: '0 0% 0%', exercises: [lift('c', 'Développé couché')] },
  ],
} as AppData;

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const finish = (before: () => void) => {
  const onUpdate = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdate} selectedDate="2026-11-30" />);
  screen.getAllByRole('button', { expanded: false }).slice(0, 1).forEach(row => fireEvent.click(row)); // date passée : tout est replié
  fireEvent.click(screen.getAllByRole('button', { name: /démarrer la séance/i })[0]);
  before();
  click(/terminer la séance/i);
  click(/enregistrer la séance/i);
  const types = onUpdate.mock.calls.map(c => c[0].workoutTypes).filter(Boolean).pop();
  return types?.flatMap((t: AppData['workoutTypes'][number]) => t.exercises.map(e => [e.name, (e.method as { currentWeek: number }).currentWeek]));
};
// Les trois séries du premier mouvement (Squat) : les deux premières cochées, l'AMRAP saisi.
const validate = (n: number) => fireEvent.click(screen.getAllByRole('button', { name: `Valider la série ${n}` })[0]);
const amrap = (reps: string) => {
  const field = screen.getByLabelText('Répétitions AMRAP série 3, Squat');
  fireEvent.change(field, { target: { value: reps } });
  fireEvent.blur(field, { target: { value: reps } });
};
const allThree = () => { validate(1); validate(2); amrap('6'); validate(3); };
const untouched = ['Soulevé de terre', 1];

describe('semaines 5/3/1 — un mouvement avance quand ses trois séries sont faites', () => {
  it('n’avance que le mouvement fait en entier', () => {
    expect(finish(allThree)).toEqual([['Squat', 2], untouched, ['Développé couché', 1]]);
  });

  it('n’avance pas avec deux séries sur trois', () => {
    expect(finish(() => { validate(1); validate(2); })).toBeUndefined();
  });

  it('n’avance rien quand aucune série n’est validée', () => {
    expect(finish(() => {})).toBeUndefined();
  });

  it('compte les échecs, AMRAP compris : la séance a été faite', () => {
    expect(finish(() => {
      validate(1);
      fireEvent.click(screen.getAllByRole('button', { name: /^Série 2 échouée/ })[0]);
      fireEvent.click(screen.getAllByRole('button', { name: /^Série 3 échouée/ })[0]);
      expect((screen.getByLabelText('Répétitions AMRAP série 3, Squat') as HTMLInputElement).value).toBe('0');
    })?.[0]).toEqual(['Squat', 2]);
  });

  it('un AMRAP échoué puis décoché redevient vide, sans rien préremplir', () => {
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getAllByRole('button', { name: /démarrer la séance/i })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: /^Série 3 échouée/ })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Série 3 validée' })[0]);
    expect((screen.getByLabelText('Répétitions AMRAP série 3, Squat') as HTMLInputElement).value).toBe('');
    expect(screen.getAllByRole('button', { name: 'Valider la série 3', hidden: true })).toHaveLength(2);
  });

  it('deux séances faites la même semaine avancent de deux crans', () => {
    let current = data;
    const run = () => {
      const view = render(<WorkoutTab data={current} onSaveSession={vi.fn()} onUpdateData={patch => { current = { ...current, ...patch }; }} />);
      fireEvent.click(screen.getAllByRole('button', { name: /démarrer la séance/i })[0]);
      allThree();
      click(/terminer la séance/i);
      click(/enregistrer la séance/i);
      view.unmount();
    };
    run(); // lundi
    run(); // dimanche
    expect(current.workoutTypes[0].exercises[0].method).toMatchObject({ currentWeek: 3, currentCycle: 1 });
  });

  it('désactiver le deload dans les Réglages rend la semaine normale en séance', () => {
    const pending = { ...data, deload: { active: { type: 'both' as const, intensity: 'medium' as const, pendingWorkoutTypeIds: ['s'], acceptedAt: new Date().toISOString().slice(0, 10) } } };
    const open = (d: AppData) => {
      const view = render(<WorkoutTab data={d} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
      fireEvent.click(screen.getAllByRole('button', { name: /démarrer la séance/i })[0]);
      const labels = screen.getAllByText(/^Cycle 1 - /).map(e => e.textContent);
      view.unmount();
      return labels;
    };
    expect(open(pending)).toEqual(['Cycle 1 - deload', 'Cycle 1 - deload']);
    // Ce que fait le bouton « Désactiver le deload » des Réglages.
    expect(open({ ...pending, deload: buildDeloadDeactivatePatch(pending) })).toEqual(['Cycle 1 - semaine 1', 'Cycle 1 - semaine 1']);
  });
});
