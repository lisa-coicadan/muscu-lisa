import { FORCE_ELIGIBLE_MOVEMENTS } from '@/lib/strengthStandards';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { DEFAULT_APP_DATA } from '@/lib/types';

const data = {
  ...DEFAULT_APP_DATA, forceExercises: [...FORCE_ELIGIBLE_MOVEMENTS],
  workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] }],
};

const startSession = () => {
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
  return screen.getByRole('button', { name: 'Jour de test — tester un 1RM' });
};

describe('« Jour de test » — lien discret', () => {
  it('est un lien souligné et gris, sans bannière ambre', () => {
    const link = startSession();
    expect(link).toHaveTextContent('Tester un 1RM');
    expect(link).toHaveClass('underline', 'text-muted-foreground', 'touch-target');
    expect(link.className).not.toMatch(/\bbg-warning|\bborder-warning|w-full/);
  });

  it("ouvre toujours la préparation du test", () => {
    fireEvent.click(startSession());
    expect(screen.queryByRole('button', { name: 'Jour de test — tester un 1RM' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /lancer le test/i })).toBeInTheDocument();
  });
});
