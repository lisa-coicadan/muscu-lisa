import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import { DEFAULT_APP_DATA } from '@/lib/types';

const show = () => render(<CalendarTab data={DEFAULT_APP_DATA} onDaySelect={vi.fn()} onUpdateData={vi.fn()} onUpdateSession={vi.fn()} onDeleteSession={vi.fn()} />);

describe('Calendrier — objectifs de la semaine', () => {
  it('ils sont dans Statistiques, le compteur du mois reste', () => {
    show();
    expect(screen.queryByText('Cette semaine')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: /objectif du mois/i })).toBeInTheDocument();
  });
});
