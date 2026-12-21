import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Index from './Index';
import { goalForWeek } from '@/lib/goalHistory';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

// Le vrai chemin : onglet Moi, page Objectifs, curseur. La règle elle-même est testée dans goalHistory.test.ts.
describe('changer son objectif muscu dans les réglages', () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T12:00:00'));
    localStorage.setItem('fitness-tracker-data', JSON.stringify({ ...DEFAULT_APP_DATA, setupComplete: true, weeklyGoal: 3 }));
  });
  afterEach(() => vi.useRealTimers());

  it('les semaines passées gardent l’ancien objectif, le nouveau vaut dès cette semaine', () => {
    render(<Index />);
    fireEvent.click(screen.getByRole('button', { name: 'Moi' }));
    const settings = screen.queryByRole('button', { name: 'Réglages' });
    if (!screen.queryByRole('button', { name: 'Objectifs' })) fireEvent.click(settings!);
    fireEvent.click(screen.getByRole('button', { name: 'Objectifs' }));
    const slider = screen.getByRole('slider', { name: 'Objectif hebdomadaire de séances' });
    // Le curseur passe par 4 avant d'arriver à 5 : seul le dernier choix compte.
    for (const value of ['4', '5']) fireEvent.change(slider, { target: { value } });
    const saved = JSON.parse(localStorage.getItem('fitness-tracker-data')!) as AppData;
    expect(saved.weeklyGoal).toBe(5);
    expect(goalForWeek(saved, '2026-11-30')).toBe(3);
    expect(goalForWeek(saved, '2026-12-07')).toBe(5);
    expect(saved.weeklyGoalHistory).toHaveLength(2);
  });
});
