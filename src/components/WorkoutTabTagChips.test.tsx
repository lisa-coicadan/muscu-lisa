import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { DEFAULT_APP_DATA, Exercise } from '@/lib/types';

// La pastille de matériel d'une carte en séance se touche pour corriger le matériel et
// l'unilatéral de CETTE séance : le menu s'ouvre sur la pastille.
const start = (ex: Partial<Exercise> = {}) => {
  const data = {
    ...DEFAULT_APP_DATA,
    workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'e1', name: 'Curl pupitre', sets: 2, reps: 10, equipment: 'barre', ...ex } as Exercise] }],
  };
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
};

describe('WorkoutTab — pastille de matériel cliquable', () => {
  it('ouvre un menu avec le matériel actuel coché', () => {
    start();
    fireEvent.click(screen.getByRole('button', { name: 'Matériel : Barre, modifier' }));
    const menu = screen.getByLabelText('Matériel de Curl pupitre pour cette séance');
    expect(within(menu).getByRole('button', { name: /Barre/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(menu).getByRole('button', { name: /Haltères/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('change le matériel pour la séance : la pastille suit', () => {
    start();
    fireEvent.click(screen.getByRole('button', { name: 'Matériel : Barre, modifier' }));
    fireEvent.click(within(screen.getByLabelText('Matériel de Curl pupitre pour cette séance')).getByRole('button', { name: /Haltères/ }));
    expect(screen.getByRole('button', { name: 'Matériel : Haltères, modifier', hidden: true })).toBeInTheDocument();
    expect(screen.getByText('(pour cette séance)')).toBeInTheDocument();
  });

  it('active puis désactive « Unilatéral » depuis le même menu', () => {
    start();
    fireEvent.click(screen.getByRole('button', { name: 'Matériel : Barre, modifier' }));
    const menu = () => screen.getByLabelText('Matériel de Curl pupitre pour cette séance');
    fireEvent.click(within(menu()).getByRole('checkbox', { name: /Unilatéral/ }));
    expect(screen.getByRole('button', { name: 'Unilatéral, modifier', hidden: true })).toBeInTheDocument();
    expect(within(menu()).getByRole('checkbox', { name: /Unilatéral/ })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(menu()).getByRole('checkbox', { name: /Unilatéral/ }));
    expect(screen.queryByRole('button', { name: 'Unilatéral, modifier', hidden: true })).not.toBeInTheDocument();
  });

  it('superset : pas de pastille de matériel sur la carte, le matériel se règle dans le menu « … »', () => {
    const exercises = [
      { id: 'a', name: 'Curl banc', sets: 3, reps: 8, equipment: 'halteres', supersetGroupId: 'g', supersetRole: 'A' },
      { id: 'b', name: 'Curl marteau', sets: 3, reps: 8, equipment: 'halteres', supersetGroupId: 'g', supersetRole: 'B' },
    ] as Exercise[];
    const data = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Bras', color: '189 94% 55%', exercises }] };
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    expect(screen.queryByRole('button', { name: /^Matériel : .*, modifier/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Options du superset Curl banc + Curl marteau' }));
    expect(screen.getByLabelText('Matériel de Curl banc')).toHaveValue('halteres');
    expect(screen.getByLabelText('Matériel de Curl marteau')).toHaveValue('halteres');
  });
});
