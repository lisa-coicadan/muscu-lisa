import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, SessionLog } from '@/lib/types';

const past = (date: string, reps: number, rpe?: number): SessionLog => ({
  id: date, date, workoutTypeId: 'w', workoutTypeName: 'Push', startTime: 0,
  sets: [1, 2].map(n => ({ exerciseId: 'a', exerciseName: 'Rowing barre', setNumber: n, reps, weight: 50, completed: true })),
  plan: [{ exerciseId: 'a', name: 'Rowing barre', reps: [8, 8] }],
  exerciseDifficulty: rpe === undefined ? {} : { a: rpe },
});
const start = (sessions: SessionLog[]) => {
  const data: AppData = {
    ...DEFAULT_APP_DATA, sessions,
    workoutTypes: [{ id: 'w', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'a', name: 'Rowing barre', sets: 2, reps: 8 }] }],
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

describe('proposition sur la carte', () => {
  it('« Appliquer » monte les séries à faire, « Annuler » les remet', () => {
    start([past('2026-01-01', 8, 7)]);
    expect(screen.queryByText(/pense à augmenter/)).not.toBeInTheDocument();
    click('Appliquer');
    expect(values(/^Poids .*Rowing/)).toEqual(['52.5', '52.5']);
    expect(screen.getByText('+2,5 kg appliqué')).toBeInTheDocument();
    click('Annuler');
    expect(values(/^Poids .*Rowing/)).toEqual(['50', '50']);
  });

  it('ignorée, elle disparaît sans rien changer', () => {
    start([past('2026-01-01', 8, 7)]);
    click('Ignorer la proposition pour Rowing barre');
    expect(screen.queryByText(/Tout réussi/)).not.toBeInTheDocument();
    expect(values(/^Poids .*Rowing/)).toEqual(['50', '50']);
  });

  it('« Passer le programme à 6 reps » modifie le programme, avec « Annuler » en bas', () => {
    const spy = start([past('2026-01-01', 6), past('2026-01-08', 6)]);
    click('Passer le programme à 6 reps');
    expect(programReps(spy)).toEqual([6]);
    expect(values(/^Répétitions .*Rowing/)).toEqual(['6', '6']);
    expect(screen.getByText('Programme modifié')).toBeInTheDocument();
    click('Annuler');
    expect(programReps(spy)).toEqual([6, 8]);
    expect(values(/^Répétitions .*Rowing/)).toEqual(['8', '8']);
  });

  it('rien pour un nouvel utilisateur', () => {
    start([]);
    expect(screen.queryByText(/Tout réussi|2 séances/)).not.toBeInTheDocument();
  });
});
