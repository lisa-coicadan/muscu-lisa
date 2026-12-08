import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SessionHomeList from './SessionHomeList';
import { SessionLog, WorkoutType } from '@/lib/types';

const type = (id: string, name: string) => ({ id, name, color: '322 100% 60%', exercises: [{ id: `${id}-e`, name: `Exo ${name}`, sets: 3, reps: 8 }] }) as WorkoutType;
const types = [type('push', 'Push'), type('pull', 'Pull')];
const sessions = [{ workoutTypeId: 'push', date: '2020-01-02' }, { workoutTypeId: 'pull', date: '2020-01-01' }] as SessionLog[];
const today = new Date().toISOString().split('T')[0];

const show = (props: Partial<Parameters<typeof SessionHomeList>[0]> = {}) => {
  const onStart = vi.fn();
  const onStartCardio = vi.fn();
  render(<SessionHomeList types={types} sessions={sessions} pastDate={null} simple={false} onStart={onStart} onStartCardio={onStartCardio} {...props} />);
  return { onStart, onStartCardio };
};
const opened = () => screen.queryAllByRole('button', { expanded: true }).map(b => b.textContent);

describe('SessionHomeList', () => {
  it('ouvre la séance prévue', () => {
    show({ plannedToday: { id: 'p', date: today, workoutTypeId: 'push' } });
    expect(opened()).toHaveLength(1);
    expect(opened()[0]).toContain("Prévue aujourd'huiPush");
  });
  it('sans plan, ouvre la plus ancienne ; en toucher une autre la déroule à sa place', () => {
    const { onStart } = show();
    expect(opened()[0]).toContain('À faire ensuitePull');
    fireEvent.click(screen.getByRole('button', { name: /^Push/ }));
    expect(opened()).toHaveLength(1);
    expect(opened()[0]).toContain('Push');
    expect(screen.getByRole('button', { name: /^Pull/ })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Démarrer la séance' }));
    expect(onStart).toHaveBeenCalledWith(types[0]);
  });
  it('met le cardio prévu en grand', () => {
    const cardio = { activityType: 'Course à pied' as const, durationMinutes: 45, distanceKm: 8 };
    const { onStartCardio } = show({ plannedToday: { id: 'p', date: today, workoutTypeId: '', cardio } });
    expect(opened()[0]).toContain('Course à pied');
    expect(screen.queryByRole('button', { name: 'Démarrer la séance' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Noter mon activité' }));
    expect(onStartCardio).toHaveBeenCalledWith(cardio);
  });
  it('replie tout pour une date passée', () => {
    show({ pastDate: '2020-02-01', plannedToday: { id: 'p', date: today, workoutTypeId: 'push' } });
    expect(opened()).toHaveLength(0);
    expect(screen.queryByText('Prévue')).toBeNull();
  });
});
