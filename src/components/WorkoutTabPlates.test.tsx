import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const start = (exercises: Exercise[]) => {
  const data: AppData = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises }] };
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
};

describe('calculateur de disques en séance', () => {
  it('s\'ouvre sur un exercice à la barre et donne les disques par côté', () => {
    start([{ id: 'ex1', name: 'Développé couché', sets: 2, reps: 5, equipment: 'barre', weight: 70 } as Exercise]);
    fireEvent.change(screen.getAllByLabelText(/poids/i)[0], { target: { value: '70' } });
    expect(screen.queryByRole('dialog', { name: 'Disques à mettre' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Disques à mettre, Développé couché' }));
    expect(screen.getByRole('dialog', { name: 'Disques à mettre' })).toHaveTextContent('20 + 5');
    fireEvent.click(screen.getByRole('button', { name: 'Barre de 10 kg' }));
    expect(screen.getByRole('dialog', { name: 'Disques à mettre' })).toHaveTextContent('20 + 10');
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog', { name: 'Disques à mettre' })).not.toBeInTheDocument();
  }, 20_000);

  it('n\'apparaît pas sur un exercice sans barre', () => {
    start([{ id: 'ex1', name: 'Curl pupitre', sets: 2, reps: 10, equipment: 'halteres' }]);
    fireEvent.change(screen.getAllByLabelText(/poids/i)[0], { target: { value: '12' } });
    expect(screen.queryByRole('button', { name: /disques à mettre/i })).not.toBeInTheDocument();
  });
});
