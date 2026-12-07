import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import { DEFAULT_APP_DATA } from '@/lib/types';
import * as appChannel from '@/lib/appChannel';

const show = () => render(<CalendarTab data={DEFAULT_APP_DATA} onDaySelect={vi.fn()} onUpdateData={vi.fn()} onUpdateSession={vi.fn()} onDeleteSession={vi.fn()} />);

describe('Calendrier — objectifs de la semaine', () => {
  it('« Muscu DEV » : ils sont partis dans Statistiques, le compteur du mois reste', () => {
    vi.spyOn(appChannel, 'currentChannel').mockReturnValue('dev');
    show();
    expect(screen.queryByText('Cette semaine')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: /objectif du mois/i })).toBeInTheDocument();
    vi.restoreAllMocks();
  });
  it('production : toujours affichés, la nouvelle page Statistiques n\'y est pas', () => {
    show();
    expect(screen.getByText('Cette semaine')).toBeInTheDocument();
  });
});
