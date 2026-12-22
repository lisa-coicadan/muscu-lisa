import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { openTestDay } from '@/test/session';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise, SetLog } from '@/lib/types';

const done = (name: string, weight: number, setNumber = 1): SetLog =>
  ({ exerciseId: name, exerciseName: name, setNumber, reps: 5, weight, completed: true });
const ex = (name: string, more: Partial<Exercise> = {}): Exercise => ({ id: name, name, sets: 1, reps: 5, ...more });
const start = (exercises: Exercise[], sets: SetLog[]) => {
  const data: AppData = {
    ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS],
    workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises }],
    sessions: [{ id: 's1', date: '2026-09-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, sets }],
  };
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  click(/démarrer la séance/i);
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const charges = (name: string) =>
  screen.getAllByLabelText(new RegExp(`^Poids .*, ${name} \\(kg\\)$`)).map(i => (i as HTMLInputElement).value);
const rename = (from: string, to: string) => {
  fireEvent.click(screen.getByTitle('Renommer pour cette séance (ex. quel équipement utilisé)'));
  const field = screen.getByDisplayValue(from);
  fireEvent.change(field, { target: { value: to } });
  fireEvent.blur(field);
};

describe('Préremplissages en séance', () => {
  it('« Ajouter une série » après un drop set recopie la série de travail', () => {
    start([ex('Squat', { dropSet: {} })], [done('Squat', 80)]);
    click(/Ajouter une série/);
    expect(charges('Squat')).toEqual(['80', '65', '80']);
  });

  it('au renommage, prend la série correspondante de la dernière fois', () => {
    start([ex('Squat', { dropSet: {} })], [done('Squat', 80), done('Presse', 120), done('Presse', 100, 2)]);
    rename('Squat', 'Presse');
    expect(charges('Presse')).toEqual(['120', '95']);
  });

  it('la dernière fois en unilatéral : reprend la charge à deux jambes, au départ comme au renommage', () => {
    const past = (name: string) => [done(name, 100), { ...done(name, 55), exerciseId: `${name}-uni`, unilateral: true }];
    start([ex('Squat')], [...past('Presse'), ...past('Squat')]);
    expect(charges('Squat')).toEqual(['100']);
    rename('Squat', 'Presse');
    expect(charges('Presse')).toEqual(['100']);
  });

  it('exercice prévu en unilatéral : reprend sa charge en unilatéral', () => {
    start([ex('Presse', { unilateral: true })], [{ ...done('Presse', 55), unilateral: true }, done('Presse', 100, 2)]);
    expect(charges('Presse')).toEqual(['55']);
  });

  it('refermer le nom sans le changer ne réécrit rien', () => {
    start([ex('Squat')], [done('Squat', 80)]);
    const field = screen.getByLabelText(/^Poids .*, Squat \(kg\)$/);
    fireEvent.change(field, { target: { value: '90' } });
    rename('Squat', 'Squat');
    expect(charges('Squat')).toEqual(['90']);
  });

  it('annuler un test 1RM rend les séries telles qu’elles étaient', () => {
    start([ex('Squat')], [done('Squat', 80)]);
    click(/Échauffement/);
    const before = charges('Squat');
    openTestDay();
    fireEvent.change(screen.getByLabelText('Charge cible, Squat (kg)'), { target: { value: '100' } });
    click('🎯 Lancer le test');
    click('Annuler le test — reprendre les séries normales');
    expect(charges('Squat')).toEqual(before);
  });

  it('revenir en « Normal » reprend la charge connue et garde les échauffements', () => {
    start([ex('Squat', { method: { type: 'emom', trainingMax: 100 } })], [done('Squat', 80)]);
    click(/Échauffement/);
    const warmups = screen.getAllByLabelText(/^Poids échauffement/).map(i => (i as HTMLInputElement).value);
    click('Options de Squat');
    click('Méthode Normal');
    expect(charges('Squat')).toEqual([...warmups, '80']);
  });

  const type = (label: RegExp, index: number, value: string) => {
    const field = screen.getAllByLabelText(label)[index];
    fireEvent.change(field, { target: { value } });
    fireEvent.blur(field);
  };

  it('reprend les charges série par série et les échauffements de la dernière fois', () => {
    start([ex('Squat', { sets: 3 })], [{ ...done('Squat', 30), isWarmup: true }, done('Squat', 60), done('Squat', 70, 2)]);
    expect(charges('Squat')).toEqual(['30', '60', '70', '70']);
    expect(screen.getAllByLabelText(/^Poids échauffement/).map(i => (i as HTMLInputElement).value)).toEqual(['30']);
  });

  it('les séries qui avaient le même poids suivent, les autres non', () => {
    start([ex('Squat', { sets: 3 })], [done('Squat', 60), done('Squat', 70, 2)]);
    type(/^Poids .*, Squat \(kg\)$/, 1, '75');
    expect(charges('Squat')).toEqual(['60', '75', '75']);
    type(/^Poids .*, Squat \(kg\)$/, 0, '65');
    expect(charges('Squat')).toEqual(['65', '75', '75']);
  });

  it('signale la série ratée, sans date en plus', () => {
    start([ex('Squat', { sets: 2 })], [done('Squat', 60), { ...done('Squat', 60, 2), failed: true, reps: 3 }]);
    expect(screen.queryByText(/Charges du/)).not.toBeInTheDocument();
    expect(screen.getByText('Dernière fois : ratée (3 reps)')).toBeInTheDocument();
  });

  it('laisse la charge vide sans historique', () => {
    start([ex('Squat')], []);
    expect(charges('Squat')).toEqual(['']);
  });

  it('signale aussi la série ratée dans un superset', () => {
    const pair = (name: string, role: 'A' | 'B') => ex(name, { sets: 2, supersetGroupId: 'g', supersetRole: role });
    start([pair('Squat', 'A'), pair('Curl', 'B')], [done('Squat', 60), done('Curl', 12), { ...done('Curl', 12, 2), failed: true, reps: 4 }]);
    expect(screen.getByText('Dernière fois : ratée (4 reps)')).toBeInTheDocument();
  });
});
