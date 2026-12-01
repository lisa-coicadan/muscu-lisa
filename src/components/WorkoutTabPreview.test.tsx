import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const data: AppData = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [{
    id: 'wt1', name: 'Squat lourd', color: '189 94% 55%', exercises: [
      { id: 'a', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, week: 1 } },
      { id: 'b', name: 'Développé militaire', sets: 3, reps: 8, method: { type: 'cluster' } },
      { id: 'c', name: 'Leg press', sets: 4, reps: 12 },
    ],
  }],
} as AppData;

describe('aperçu de la séance — entièrement gris', () => {
  const openPreview = () => {
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
  };

  it('ne colore aucune ligne, 5/3/1 compris : rien ne s’y touche', () => {
    openPreview();
    expect(screen.getByText('Méthode 5-3-1')).toHaveClass('text-muted-foreground');
    expect(screen.getByText(/^Cluster \d+ × \d+$/)).toHaveClass('text-muted-foreground');
    expect(screen.getByText('4 × 12')).toHaveClass('text-muted-foreground');
  });

  it('nomme la méthode Cluster en toutes lettres (plus signalée par la seule couleur)', () => {
    openPreview();
    expect(screen.getByText(/^Cluster \d+ × \d+$/)).toBeInTheDocument();
  });
});
