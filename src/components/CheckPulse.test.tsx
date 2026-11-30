import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import CheckPulse, { PULSE_MS } from './CheckPulse';
import SetDots from './SetDots';
import WorkoutTab from './WorkoutTab';
import { DEFAULT_APP_DATA } from '@/lib/types';

const pulsing = (root: HTMLElement) => root.querySelectorAll('.animate-set-pulse').length;

describe('CheckPulse — pulsation à la validation', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('pulse quand la série devient faite, puis retire la classe', () => {
    const { container, rerender } = render(<CheckPulse done={false} size={18} />);
    expect(pulsing(container)).toBe(0);

    rerender(<CheckPulse done size={18} />);
    expect(pulsing(container)).toBe(1);

    act(() => { vi.advanceTimersByTime(PULSE_MS); });
    expect(pulsing(container)).toBe(0);
  });

  it("ne pulse pas à l'affichage d'une série déjà faite", () => {
    const { container } = render(<CheckPulse done size={18} />);
    expect(pulsing(container)).toBe(0);
  });

  it('ne pulse pas quand on annule la validation', () => {
    const { container, rerender } = render(<CheckPulse done size={18} />);
    rerender(<CheckPulse done={false} size={18} />);
    expect(pulsing(container)).toBe(0);
  });

  it('fait pulser seulement le point de progression qui vient de passer au vert', () => {
    const { container, rerender } = render(<SetDots states={[true, false, false]} />);
    rerender(<SetDots states={[true, true, false]} />);
    expect(pulsing(container)).toBe(1);
  });

  it("en séance : valider une série fait pulser sa coche, l'annuler non", () => {
    const data = {
      ...DEFAULT_APP_DATA,
      workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 2, reps: 8 }] }],
    };
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    fireEvent.click(screen.getByLabelText('Valider Série 1'));
    const done = screen.getByLabelText('Série 1 validée');
    expect(pulsing(done)).toBe(1);

    fireEvent.click(done);
    expect(pulsing(screen.getByLabelText('Valider Série 1'))).toBe(0);
  });
});
