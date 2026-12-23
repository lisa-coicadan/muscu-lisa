import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, SessionLog } from '@/lib/types';

const past = (date: string, reps: number, rpe?: number, weight = 50): SessionLog => ({
  id: date, date, workoutTypeId: 'w', workoutTypeName: 'Push', startTime: 0,
  sets: [1, 2].map(n => ({ exerciseId: 'a', exerciseName: 'Rowing barre', setNumber: n, reps, weight, completed: true })),
  exerciseDifficulty: rpe === undefined ? {} : { a: rpe },
});
const extra = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, name: `Machine ${i}`, sets: 2, reps: 8, equipment: 'machine' as const }));
const start = (sessions: SessionLog[], more = 0) => {
  const data: AppData = {
    ...DEFAULT_APP_DATA, sessions,
    workoutTypes: [{ id: 'w', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'a', name: 'Rowing barre', sets: 2, reps: 8 }, ...extra(more)] }],
  };
  const onUpdateData = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);
  click(/démarrer la séance/i);
  return onUpdateData;
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const values = (label: RegExp) => screen.getAllByLabelText(label).map(i => (i as HTMLInputElement).value);
const programReps = (spy: ReturnType<typeof vi.fn>) =>
  spy.mock.calls.map(c => c[0].workoutTypes?.[0].exercises[0].reps).filter(Boolean);

describe('conseil sur la carte', () => {
  it('la pastille « Conseil » ouvre le choix ; « Monter » change les séries, « Annuler » les remet', () => {
    start([past('2026-01-01', 8, 8)]);
    expect(screen.queryByText(/D'après la dernière fois/)).not.toBeInTheDocument();
    // La charge conseillée se lit sans ouvrir la fenêtre.
    expect(screen.getByText(/^Conseil \d+(,\d+)? kg$/)).toBeInTheDocument();
    click(/Conseil pour Rowing/);
    expect(screen.getByText(/D'après la dernière fois, objectif atteint, RPE 8/)).toBeInTheDocument();
    click('Monter de 2,5 kg');
    expect(values(/^Poids .*Rowing/)).toEqual(['52.5', '52.5']);
    expect(screen.getByText('+2,5 kg appliqué')).toBeInTheDocument();
    click('Annuler');
    expect(values(/^Poids .*Rowing/)).toEqual(['50', '50']);
  });

  it('plus de « Ne rien changer » : la croix ferme la fenêtre et la pastille reste', () => {
    start([past('2026-01-01', 8, 7)]);
    click(/Conseil pour Rowing/);
    expect(screen.queryByRole('button', { name: 'Ne rien changer' })).not.toBeInTheDocument();
    click('Close');
    expect(screen.getByRole('button', { name: /Conseil pour Rowing/ })).toBeInTheDocument();
    expect(values(/^Poids .*Rowing/)).toEqual(['50', '50']);
  });

  it('les champs de répétitions ouvrent le pavé numérique', () => {
    start([past('2026-01-01', 8, 7)]);
    const reps = screen.getAllByLabelText(/^Répétitions .*Rowing/);
    expect(reps.length).toBeGreaterThan(0);
    reps.forEach(r => expect(r).toHaveAttribute('inputmode', 'numeric'));
  });

  it('« Passer le programme à 6 reps » modifie le programme, avec « Annuler » en bas', () => {
    const spy = start([past('2026-01-01', 6), past('2026-01-08', 6)]);
    click(/Conseil pour Rowing/);
    expect(screen.getByRole('button', { name: 'Baisser de 2,5 kg' })).toBeInTheDocument();
    click('Passer le programme à 6 reps');
    expect(programReps(spy)).toEqual([6]);
    expect(values(/^Répétitions .*Rowing/)).toEqual(['6', '6']);
    expect(screen.getByText('Programme modifié')).toBeInTheDocument();
    click('Annuler');
    expect(programReps(spy)).toEqual([6, 8]);
    expect(values(/^Répétitions .*Rowing/)).toEqual(['8', '8']);
  });

  it('un conseil par exercice concerné, sans plafond', () => {
    const sessions = [{
      ...past('2026-01-01', 8, 7),
      sets: [...past('2026-01-01', 8, 7).sets, ...extra(3).flatMap(e => [1, 2].map(n => ({ exerciseId: e.id, exerciseName: e.name, setNumber: n, reps: 8, weight: 40, completed: true })))],
      exerciseDifficulty: { a: 7, x0: 7, x1: 7, x2: 7 },
    }];
    start(sessions, 3);
    expect(screen.getAllByRole('button', { name: /Conseil pour/, hidden: true })).toHaveLength(4);
  });

  it('rien pour un nouvel utilisateur', () => {
    start([]);
    expect(screen.queryByRole('button', { name: /Conseil pour/ })).not.toBeInTheDocument();
  });
});
