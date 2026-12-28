import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import { AppData, CardioSession, DEFAULT_APP_DATA } from '@/lib/types';

const today = new Date().toISOString().split('T')[0];
const cardio = (difficulty?: number): CardioSession => ({ id: 'c1', date: today, activityType: 'Vélo', durationMinutes: 30, difficulty });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

// Ouvre l'édition de l'activité du jour.
const edit = (difficulty?: number) => {
  const onUpdateCardioSession = vi.fn();
  const data = { ...DEFAULT_APP_DATA, cardioSessions: [cardio(difficulty)] } as AppData;
  render(<CalendarTab data={data} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateCardioSession={onUpdateCardioSession} onUpdateData={vi.fn()} />);
  click(/aujourd'hui/i);
  click('Modifier la séance');
  return onUpdateCardioSession;
};

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => vi.unstubAllGlobals());

describe('cardio — corriger à la main l’ancienne note de difficulté', () => {
  it('la baisse d’un cran et l’enregistre', () => {
    const save = edit(8);
    expect(screen.getByText(/difficulté 8\/10/)).toBeInTheDocument();
    click('Baisser l’ancienne note');
    click('Enregistrer');
    expect(save.mock.calls[0][0].difficulty).toBe(7);
  });

  it('la retire', () => {
    const save = edit(8);
    click('Retirer l’ancienne note');
    click('Enregistrer');
    expect(save.mock.calls[0][0].difficulty).toBeUndefined();
  });

  it('annuler la laisse intacte', () => {
    const save = edit(8);
    click('Retirer l’ancienne note');
    click('Annuler');
    click('Quitter sans enregistrer');
    expect(save).not.toHaveBeenCalled();
  });

  it('rien à corriger sans ancienne note', () => {
    edit(undefined);
    expect(screen.queryByRole('button', { name: 'Retirer l’ancienne note' })).not.toBeInTheDocument();
  });
});
