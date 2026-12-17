import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const start = (method: Exercise['method']) => {
  const data: AppData = {
    ...DEFAULT_APP_DATA,
    workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'a', name: 'Dips', sets: 3, reps: 5, method }] }],
  };
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
};
const hold = (box: HTMLElement) => {
  vi.useFakeTimers();
  fireEvent.pointerDown(box);
  act(() => { vi.advanceTimersByTime(600); });
  fireEvent.pointerUp(box);
  fireEvent.click(box);
  vi.useRealTimers();
};
afterEach(() => vi.useRealTimers());

describe('EMOM : moins de reps que prévu', () => {
  it('explique le geste, note les reps faites, et un toucher annule', () => {
    start({ type: 'emom', trainingMax: 100 });
    expect(screen.getByText('Moins de reps que prévu ? Appui long sur la case.')).toBeInTheDocument();
    const box = screen.getByRole('button', { name: /^Min 1 · / });
    const before = box.getAttribute('aria-label')!;
    hold(box);
    fireEvent.click(screen.getByRole('button', { name: '1' }));
    expect(box).toHaveAttribute('aria-pressed', 'true');
    expect(box.getAttribute('aria-label')).toMatch(/× 1$/);
    expect(box).toHaveTextContent(/1\/\d+ reps/);
    fireEvent.click(box);
    expect(box).toHaveAttribute('aria-pressed', 'false');
    expect(box.getAttribute('aria-label')).toBe(before);
  });
});

describe('Cluster : moins de reps que prévu', () => {
  it('note les reps faites sur la mini-série', () => {
    start({ type: 'cluster', trainingMax: 100 });
    const box = screen.getAllByRole('button', { name: /^\d+(\.\d+)?kg × \d+$/ })[0];
    hold(box);
    fireEvent.click(screen.getByRole('button', { name: '0' }));
    expect(box).toHaveTextContent(/× 0\/\d+$/);
    expect(box).toHaveAttribute('aria-pressed', 'true');
  });
});
