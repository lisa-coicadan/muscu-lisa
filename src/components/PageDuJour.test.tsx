import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import SessionDetailView from './SessionDetailView';
import { DEFAULT_APP_DATA, SessionLog, AppData } from '@/lib/types';
import { getLevel } from '@/lib/strengthStandards';
import { computeBodyweightAdjustedE1RM } from '@/lib/tonnage';

const today = new Date().toISOString().split('T')[0];
const push = (id: string, weight = 40, date = today): SessionLog => ({
  id, date, workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 0, duration: 60,
  sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight, completed: true }],
});
const showCal = (extra: Partial<AppData>) => {
  render(<CalendarTab data={{ ...DEFAULT_APP_DATA, ...extra }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /aujourd'hui/i }));
};

describe('Page du jour', () => {
  it('une seule séance : ouvre directement son récap', () => {
    showCal({ sessions: [push('a')] });
    expect(screen.getByRole('heading', { name: 'Push' })).toBeInTheDocument();
    expect(screen.getByText('Total kg')).toBeInTheDocument();
    expect(screen.getByText(/Modifier la séance/)).toBeInTheDocument();
  });

  it('plusieurs séances : liste, avec durée totale muscu + cardio et tonnage muscu seul', () => {
    showCal({
      sessions: [push('a', 40), push('b', 50)],
      cardioSessions: [{ id: 'c', date: today, activityType: 'Vélo', durationMinutes: 30 }],
    });
    expect(screen.getByText('Durée totale (min)').previousSibling).toHaveTextContent('150');
    // 8 × 40 + 8 × 50 = 720 kg, le cardio n'y compte pas
    expect(screen.getByText('Tonnage musculation (kg)').previousSibling).toHaveTextContent('720');
  });
});

describe('Modifier une séance passée', () => {
  const open = (session = push('a'), data: Partial<AppData> = {}) => {
    const onUpdate = vi.fn();
    render(<SessionDetailView session={session} data={{ ...DEFAULT_APP_DATA, sessions: [session], ...data }} onClose={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByText(/Modifier la séance/));
    return onUpdate;
  };

  it('met le nom de la séance en grand', () => {
    open();
    expect(screen.getByRole('heading', { name: 'Push' })).toHaveClass('text-3xl');
  });

  it('la date se choisit dans un calendrier', () => {
    const onUpdate = open(push('a', 40, '2026-03-10'));
    fireEvent.click(screen.getByRole('button', { name: /mardi 10 mars 2026/i }));
    expect(screen.getByRole('dialog', { name: 'Choisir la date' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('gridcell', { name: '12' }));
    expect(screen.queryByRole('dialog', { name: 'Choisir la date' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
    expect(onUpdate.mock.calls[0][0].date).toBe('2026-03-12');
  });

  it('on peut ajouter une méthode après coup', () => {
    const onUpdate = open();
    fireEvent.change(screen.getByLabelText('Méthode, Développé couché'), { target: { value: 'cluster' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
    expect(onUpdate.mock.calls[0][0].sets[0].methodUsed).toBe('cluster');
  });

  it('sans toucher à la méthode, rien n’est ajouté', () => {
    const onUpdate = open();
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
    expect(onUpdate.mock.calls[0][0].sets[0].methodUsed).toBeUndefined();
  });

  it('baisser une charge baisse le niveau lu ensuite dans les données (rien n’est stocké)', () => {
    const squat = (w: number): SessionLog => ({
      ...push('s'), sets: [{ exerciseId: 'sq', exerciseName: 'Squat', setNumber: 1, reps: 1, weight: w, completed: true }],
    });
    const level = (w: number) => getLevel('F', 'Squat', computeBodyweightAdjustedE1RM(squat(w).sets[0], 60)! / 60);
    expect(level(120)).not.toEqual(level(40));
  });
});
