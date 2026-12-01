import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const data = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [{ id: 'wt1', name: 'Squat lourd', color: '189 94% 55%', exercises: [
    { id: 'a', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 62.5, currentWeek: 1, currentCycle: 5 } },
  ] }],
} as AppData;
const open = () => render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
const start = () => { open(); fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i })); };

describe('état des programmes — dans la carte de l’exercice uniquement', () => {
  it('ne montre plus les cartes de programme sur l’onglet Séance, seulement les séances', () => {
    open();
    expect(screen.queryByText(/Semaine \d —/)).not.toBeInTheDocument();
    expect(screen.queryByText(/TM/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cycle 5/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /démarrer la séance/i })).toBeInTheDocument();
  });

  it('dit la phase en cours et le TM sur la carte', () => {
    start();
    expect(screen.getByText('Cycle 5 - semaine 1')).toBeInTheDocument();
    expect(screen.getByText('TM 62.5 kg')).toBeInTheDocument();
  });

  it('place la phase au bout de la ligne des séries, plus sous le nom', () => {
    start();
    const phase = screen.getByText('Cycle 5 - semaine 1');
    expect(phase).toHaveClass('ml-auto');
    expect(phase.previousElementSibling).not.toBeNull(); // les points des séries, à sa gauche
    expect(screen.getByRole('heading', { name: 'Squat' }).closest('button')!.parentElement).not.toContainElement(phase);
  });

  it('n’a plus de boutons pour changer de semaine : elle avance toute seule', () => {
    start();
    expect(screen.queryByRole('button', { name: /^(S[123]|Semaine [1-4]|Deload)$/ })).not.toBeInTheDocument();
  });

  it('affiche la semaine où en est le mouvement, deload compris', () => {
    const deload = structuredClone(data);
    (deload.workoutTypes[0].exercises[0].method as { currentWeek: number }).currentWeek = 4;
    render(<WorkoutTab data={deload} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    expect(screen.getByText('Cycle 5 - deload')).toBeInTheDocument();
  });
});
