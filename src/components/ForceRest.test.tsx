import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { DEFAULT_APP_DATA } from '@/lib/types';

const openMenu = (exercises: string | string[], extra = {}) => {
  const onUpdateData = vi.fn();
  const data = {
    ...DEFAULT_APP_DATA, ...extra,
    workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [exercises].flat().map((name, i) => ({ id: `ex${i}`, name, sets: 3, reps: 8 })) }],
  };
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Options de la séance' }));
  return onUpdateData;
};

describe('repos par défaut des mouvements de force', () => {
  const row = (name: string) => screen.queryByRole('group', { name });

  it('séance mixte en mode Complet : les deux repos, réglables chacun', () => {
    const onUpdateData = openMenu(['Développé couché', 'Curl biceps']);
    expect(row('Repos par défaut')).toHaveTextContent('1:30');
    expect(row('Repos en force')).toHaveTextContent('2:30');
    fireEvent.click(screen.getByRole('button', { name: '15 secondes de repos en plus' }));
    expect(onUpdateData).toHaveBeenLastCalledWith({ restDuration: 105 });
    fireEvent.click(screen.getByRole('button', { name: '15 secondes de repos en force en plus' }));
    expect(onUpdateData).toHaveBeenLastCalledWith({ forceRestDuration: 165 });
  });

  it('mode Simple : une seule ligne, même sur une séance mixte', () => {
    openMenu(['Développé couché', 'Curl biceps'], { experienceMode: 'simple' });
    expect(row('Repos par défaut')).toHaveTextContent('2:30');
    expect(row('Repos en force')).toBeNull();
  });

  it('séance tout en force : une seule ligne, à 2 min 30, qui règle le repos en force', () => {
    const onUpdateData = openMenu('Squat');
    expect(row('Repos par défaut')).toHaveTextContent('2:30');
    expect(row('Repos en force')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '15 secondes de repos en plus' }));
    expect(onUpdateData).toHaveBeenCalledWith({ forceRestDuration: 165 });
  });

  it('séance sans force : une seule ligne, le repos habituel', () => {
    openMenu('Curl biceps');
    expect(row('Repos par défaut')).toHaveTextContent('1:30');
    expect(row('Repos en force')).toBeNull();
  });
});
