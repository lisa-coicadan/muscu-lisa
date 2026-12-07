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
