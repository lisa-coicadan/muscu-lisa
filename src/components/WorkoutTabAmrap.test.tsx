import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, SessionLog, SetLog } from '@/lib/types';

const method = { type: '531' as const, trainingMax: 100, currentWeek: 1, currentCycle: 1 };
const data = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [{ id: 'wt1', name: 'Force', color: '189 94% 55%', exercises: [
    { id: 'a', name: 'Squat', sets: 3, reps: 5, method },
    { id: 'b', name: 'Développé couché', sets: 3, reps: 5, method },
  ] }],
} as AppData;

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const bench = () => screen.getByLabelText('Répétitions AMRAP série 3, Développé couché') as HTMLInputElement;
const squat = () => screen.getByLabelText('Répétitions AMRAP série 3, Squat') as HTMLInputElement;
const type = (field: HTMLInputElement, value: string) => {
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field, { target: { value } });
};
const start = () => {
  const onSave = vi.fn();
  const onUpdateData = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={onSave} onUpdateData={onUpdateData} />);
  click(/démarrer la séance/i);
  return { onSave, onUpdateData };
};
const addWarmupOnSquat = () => fireEvent.click(screen.getAllByRole('button', { name: /échauffement/i })[0]);

describe('A14 — les reps AMRAP restent sur leur série', () => {
  it('ne bougent pas quand on ajoute une série plus haut, et sont enregistrées au bon endroit', () => {
    const { onSave } = start();
    type(bench(), '9');
    type(squat(), '7');
    addWarmupOnSquat();
    addWarmupOnSquat();
    expect(bench().value).toBe('9');
    expect(squat().value).toBe('7');

    click(/terminer la séance/i);
    click(/enregistrer la séance/i);
    const saved: SessionLog = onSave.mock.calls[0][0];
    const amrap = saved.sets.filter((s: SetLog) => !s.isWarmup && s.setNumber === 3).map(s => [s.exerciseName, s.reps]);
    expect(amrap).toEqual([['Squat', 7], ['Développé couché', 9]]);
    expect(saved.sets.filter(s => s.isWarmup).every(s => s.reps !== 7 && s.reps !== 9)).toBe(true);
  });

  it('sont gardées dans le brouillon d’une séance interrompue', () => {
    const { onUpdateData } = start();
    type(bench(), '9');
    const draft = onUpdateData.mock.calls.map(c => c[0].draftSession).filter(Boolean).pop();
    expect(draft.sets.find((s: SetLog) => s.exerciseId === 'b' && s.setNumber === 3).reps).toBe(9);
  });

  it('n’est jamais prérempli', () => {
    start();
    expect(bench().value).toBe('');
    expect(bench()).toHaveAttribute('placeholder', 'Max');
  });

  it('la coche sur un champ vide mène au champ au lieu de valider 0', () => {
    start();
    fireEvent.click(screen.getAllByRole('button', { name: /^Valider la série 3$/ })[1]);
    expect(document.activeElement).toBe(bench());
    expect(screen.getAllByRole('button', { name: /^Valider la série 3$/ })).toHaveLength(2);
    type(bench(), '6');
    fireEvent.click(screen.getAllByRole('button', { name: /^Valider la série 3$/ })[1]);
    expect(screen.getAllByRole('button', { name: /^Valider la série 3$/ })).toHaveLength(1);
  });

  it('un champ laissé vide vaut 0', () => {
    start();
    type(bench(), '');
    expect(bench().value).toBe('');
  });
});
