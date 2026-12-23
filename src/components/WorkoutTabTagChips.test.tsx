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

  it('superset : les séries nomment les exercices, sans les lettres A et B', () => {
    const exercises = [
      { id: 'a', name: 'Curl banc', sets: 2, reps: 8, supersetGroupId: 'g', supersetRole: 'A' },
      { id: 'b', name: 'Dips', sets: 2, reps: 6, supersetGroupId: 'g', supersetRole: 'B' },
    ] as Exercise[];
    render(<WorkoutTab data={{ ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises }] }} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    expect(screen.queryByText(/^[AB]$/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Poids série 1, Curl banc (kg)')).toBeInTheDocument();
    expect(screen.getByLabelText('Répétitions série 2, Dips')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Supprimer la série 1 (Curl banc + Dips)' })).toBeInTheDocument();
  });

  it('superset : unilatéral et matériel sur une seule pastille, les disques juste à côté', () => {
    const exercises = [
      { id: 'a', name: 'Rowing', sets: 2, reps: 8, equipment: 'barre', unilateral: true, supersetGroupId: 'g', supersetRole: 'A' },
      { id: 'b', name: 'Curl marteau', sets: 2, reps: 8, equipment: 'halteres', unilateral: true, supersetGroupId: 'g', supersetRole: 'B' },
    ] as Exercise[];
    render(<WorkoutTab data={{ ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Pull', color: '189 94% 55%', exercises }] }} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    fireEvent.change(screen.getByLabelText('Poids série 1, Rowing (kg)'), { target: { value: '40' } });
    const left = within(screen.getByRole('group', { name: 'Rowing' })), right = within(screen.getByRole('group', { name: 'Curl marteau' }));
    expect(right.getByRole('button', { name: 'Matériel : Haltères, unilatéral, modifier' })).toHaveTextContent('Unilatéral · Haltères');
    expect(right.queryByRole('button', { name: /^Disques/ })).not.toBeInTheDocument();
    const chip = left.getByRole('button', { name: 'Matériel : Barre, unilatéral, modifier' });
    expect(chip.parentElement!.nextElementSibling).toContainElement(left.getByRole('button', { name: /^Disques à mettre, Rowing/ }));
  });

  it('superset : les pastilles apparaissent une fois par exercice, pas dans chaque série', () => {
    const exercises = [
      { id: 'a', name: 'Curl banc', sets: 3, reps: 8, equipment: 'halteres', supersetGroupId: 'g', supersetRole: 'A' },
      { id: 'b', name: 'Curl marteau', sets: 3, reps: 8, equipment: 'halteres', supersetGroupId: 'g', supersetRole: 'B' },
    ] as Exercise[];
    const data = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Bras', color: '189 94% 55%', exercises }] };
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    expect(screen.getAllByRole('button', { name: /^Matériel : Haltères, modifier/ })).toHaveLength(2);
  });
});
