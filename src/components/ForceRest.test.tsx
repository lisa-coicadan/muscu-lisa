import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { DEFAULT_APP_DATA } from '@/lib/types';

const openMenu = (exercise: string, extra = {}) => {
  const onUpdateData = vi.fn();
  const data = {
    ...DEFAULT_APP_DATA, ...extra,
    workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: exercise, sets: 3, reps: 8 }] }],
  };
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Options de la séance' }));
  return onUpdateData;
};

describe('repos par défaut des mouvements de force', () => {
  it('2 min 30 sur un mouvement de force', () => {
    openMenu('Développé couché');
    expect(screen.getByRole('group', { name: 'Repos en force' })).toHaveTextContent('2:30');
  });

  it('les autres exercices gardent le repos habituel', () => {
    openMenu('Curl biceps');
    expect(screen.getByRole('group', { name: 'Repos par défaut' })).toHaveTextContent('1:30');
  });

  it('un réglage en force est gardé à part, sans toucher au repos habituel', () => {
    const onUpdateData = openMenu('Squat', { forceRestDuration: 180 });
    expect(screen.getByRole('group', { name: 'Repos en force' })).toHaveTextContent('3:00');
    fireEvent.click(screen.getByRole('button', { name: '15 secondes de repos en plus' }));
    expect(onUpdateData).toHaveBeenCalledWith({ forceRestDuration: 195 });
  });
});
