import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const lift = (tm: number): Exercise =>
  ({ id: 'a', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: tm, currentCycle: 1, currentWeek: 1 } });
const dataWith = (tm: number) => ({
  ...DEFAULT_APP_DATA,
  workoutTypes: [{ id: 's', name: 'Squat lourd', color: '0 0% 0%', exercises: [lift(tm)] }],
}) as AppData;

const start = (tm: number) => {
  render(<WorkoutTab data={dataWith(tm)} onSaveSession={vi.fn()} onUpdateData={vi.fn()} selectedDate="2026-11-30" />);
  screen.getAllByRole('button', { expanded: false }).slice(0, 1).forEach(row => fireEvent.click(row)); // date passée : tout est replié
  fireEvent.click(screen.getAllByRole('button', { name: /démarrer la séance/i })[0]);
};

describe('rappel du Training Max dans la séance', () => {
  it('Training Max à 0 : un rappel avec un bouton vers les Réglages', () => {
    start(0);
    expect(screen.getByText(/Training Max à 0/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réglages' }));
    expect(screen.queryByText(/Training Max à 0/)).not.toBeInTheDocument();
  });

  it('Training Max renseigné : aucun rappel', () => {
    start(100);
    expect(screen.queryByText(/Training Max à 0/)).not.toBeInTheDocument();
  });
});
