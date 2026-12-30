import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const today = new Date().toISOString().split('T')[0];
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const show = (extra: Partial<AppData> = {}) => {
  const onUpdateData = vi.fn();
  render(<CalendarTab data={{ ...DEFAULT_APP_DATA, ...extra }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={onUpdateData} />);
  click(/aujourd'hui/i);
  return onUpdateData;
};

describe('Calendrier — volet d’un jour', () => {
  it('prévoit un cardio avec durée (h et min, 0 par défaut) et distance visées', () => {
    const update = show();
    click('Cardio');
    expect(screen.getByLabelText('Heures')).toHaveValue(0);
    expect(screen.queryByLabelText('Secondes')).not.toBeInTheDocument();
    set('Heures', '1');
    set('Minutes', '15');
    fireEvent.change(screen.getByLabelText(/Distance visée/), { target: { value: '10' } });
    click('Prévoir ce cardio');
    expect(update.mock.calls[0][0].plannedSessions[0]).toMatchObject({
      date: today, workoutTypeId: '', cardio: { activityType: 'Course à pied', durationMinutes: 75, distanceKm: 10 },
    });
  });

  it('démarre directement la séance prévue aujourd’hui', () => {
    const onStart = vi.fn();
    const plan = { id: 'p', date: today, workoutTypeId: 'wt' };
    render(<CalendarTab data={{ ...DEFAULT_APP_DATA, plannedSessions: [plan] }} onDaySelect={vi.fn()} onStartPlanned={onStart} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    click(/aujourd'hui/i);
    click('Démarrer la séance');
    expect(onStart).toHaveBeenCalledWith(plan);
  });

  it('les séances prévues sont des crans cerclés, hors pourcentage', () => {
    render(<CalendarTab data={{ ...DEFAULT_APP_DATA, plannedSessions: [{ id: 'p', date: today, workoutTypeId: 'wt' }] }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    expect(document.querySelectorAll('[data-tick="planned"]')).toHaveLength(1);
    expect(screen.getByRole('group', { name: /0 séances sur/ })).toHaveTextContent('0%');
  });

  it('un jour qui a déjà un cardio permet d’enregistrer un autre cardio', () => {
    const update = show({ cardioSessions: [{ id: 'c', date: today, activityType: 'Vélo', durationMinutes: 30 }] });
    click('Ajouter une autre séance ce jour');
    click('Cardio');
    // Aujourd'hui, avec déjà quelque chose d'enregistré : le cardio est enregistré, un « prévu » ne se verrait pas.
    set('Minutes', '20');
    click('Enregistrer le cardio');
    expect(update.mock.calls[0][0].cardioSessions).toHaveLength(2);
    expect(update.mock.calls[0][0].cardioSessions[1]).toMatchObject({ date: today, durationMinutes: 20 });
  });

  it('muscu + cardio le même jour : couleur, contour cardio et icône', () => {
    render(<CalendarTab data={{ ...DEFAULT_APP_DATA,
      sessions: [{ id: 's', date: today, workoutTypeId: 'wt', workoutTypeName: 'Push', startTime: 0, sets: [] }],
      cardioSessions: [{ id: 'c', date: today, activityType: 'Vélo', durationMinutes: 30 }] }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    const cell = screen.getByRole('button', { name: /aujourd'hui/i });
    expect(cell).toHaveClass('border-2', 'border-accent-blue/70');
    expect(cell).toHaveTextContent('Push'); // le fond coloré n'est pas lisible par jsdom
    expect(cell.querySelector('svg')).toBeInTheDocument();
  });

  it('ne propose plus de planifier un test 1RM', () => {
    show();
    expect(screen.queryByText(/1RM/)).not.toBeInTheDocument();
  });

  it('jour prévu : texte court, et retirer', () => {
    const update = show({ plannedSessions: [{ id: 'p', date: today, workoutTypeId: '', cardio: { activityType: 'Vélo' } }] });
    expect(screen.getByText("Pas faite ce jour-là ? Elle s'efface.")).toBeInTheDocument();
    expect(screen.queryByText(/aucune série/)).not.toBeInTheDocument();
    click('Retirer du calendrier');
    expect(update).toHaveBeenCalledWith({ plannedSessions: [] });
  });
});

describe('« Ajouter une autre séance ce jour » depuis Moi', () => {
  it('ouvre ce jour, prêt à ajouter, une seule fois', () => {
    const onDayOpened = vi.fn();
    const session = { id: 's', date: '2026-12-01', workoutTypeId: 'w', workoutTypeName: 'Jambes', startTime: 0, sets: [] };
    render(<CalendarTab data={{ ...DEFAULT_APP_DATA, sessions: [session] }} addOnDay="2026-12-01" onDayOpened={onDayOpened} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Jambes' })).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onDayOpened).toHaveBeenCalledTimes(1);
  });
});
