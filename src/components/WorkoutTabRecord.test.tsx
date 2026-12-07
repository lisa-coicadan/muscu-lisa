import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, SetLog } from '@/lib/types';

const dips = (weight: number, reps: number, failed?: boolean): SetLog =>
  ({ exerciseId: 'd', exerciseName: 'Dips lestés', setNumber: 1, reps, weight, completed: true, failed });

describe('carte d’exercice en séance — « Dernière » et « Max »', () => {
  it('ignorent une tentative ratée, même plus lourde', () => {
    const data: AppData = {
      ...DEFAULT_APP_DATA,
      workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'd', name: 'Dips lestés', sets: 1, reps: 5 }] }],
      sessions: [{ id: 's1', date: '2026-09-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, sets: [dips(20, 3), dips(30, 1, true)] }],
    };
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    expect(screen.getByText(/^Dernière:/)).toHaveTextContent('Dernière: 20kg × 3');
    expect(screen.getByText(/^Max:/)).toHaveTextContent('Max: 20kg × 3');
    // Le Max est en vert, « Dernière » aussi quand elle l’égale.
    expect(screen.getByText(/^Max:/).querySelector('span')).toHaveClass('text-success');
    expect(screen.getByText(/^Dernière:/).querySelector('span')).toHaveClass('text-success');
  });

  it('« Dernière » reste neutre quand elle est sous le Max', () => {
    const data: AppData = {
      ...DEFAULT_APP_DATA,
      workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'd', name: 'Dips lestés', sets: 1, reps: 5 }] }],
      sessions: [
        { id: 's1', date: '2026-09-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, sets: [dips(25, 3)] },
        { id: 's2', date: '2026-09-08', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788883200000, sets: [dips(20, 3)] },
      ],
    };
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    expect(screen.getByText(/^Dernière:/).querySelector('span')).not.toHaveClass('text-success');
    expect(screen.getByText(/^Max:/).querySelector('span')).toHaveClass('text-success');
  });
});

describe('carte d’exercice en séance — à matériel égal', () => {
  it('ignore la barre et les échauffements quand on est aux haltères', () => {
    const dc = (weight: number, equipment: 'barre' | 'halteres', isWarmup?: boolean): SetLog =>
      ({ exerciseId: 'c', exerciseName: 'Développé couché', setNumber: 1, reps: 5, weight, equipment, isWarmup, completed: true });
    const data: AppData = {
      ...DEFAULT_APP_DATA,
      workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'c', name: 'Développé couché', sets: 1, reps: 5, equipment: 'halteres' }] }],
      sessions: [{ id: 's1', date: '2026-09-01', workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 1788278400000, sets: [dc(30, 'halteres', true), dc(22, 'halteres'), dc(60, 'barre')] }],
    };
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    expect(screen.getByText(/^Dernière:/)).toHaveTextContent('Dernière: 22kg × 5');
    expect(screen.getByText(/^Max:/)).toHaveTextContent('Max: 22kg × 5');
  });
});
