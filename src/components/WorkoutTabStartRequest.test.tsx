import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { DEFAULT_APP_DATA } from '@/lib/types';

const data = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] }] };

describe('démarrage demandé par le Calendrier', () => {
  it('lance la séance prévue', () => {
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} startRequest={{ id: 'p', date: '2026-12-08', workoutTypeId: 'wt1' }} />);
    expect(screen.getByRole('button', { name: 'Quitter la séance' })).toBeInTheDocument();
  });
  it('ouvre la saisie du cardio prévu', () => {
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} startRequest={{ id: 'p', date: '2026-12-08', workoutTypeId: '', cardio: { activityType: 'Vélo' } }} />);
    expect(screen.getByRole('button', { name: 'Vélo' })).toHaveAttribute('aria-pressed', 'true');
  });
});
