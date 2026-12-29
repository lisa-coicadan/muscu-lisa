import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import { dotStyle } from './yearDot';
import { DEFAULT_APP_DATA, type AppData, type SessionLog } from '@/lib/types';

const session = (id: string, date: string) => ({ id, date, workoutTypeId: 'p', workoutTypeName: 'Push', sets: [] }) as SessionLog;
const data: AppData = {
  ...DEFAULT_APP_DATA,
  sessions: [session('a', '2026-05-11'), session('b', '2026-12-28'), session('c', '2025-06-02')],
  cardioSessions: [{ id: 'k', date: '2026-12-26', activityType: 'Course à pied', durationMinutes: 30 }],
};
const open = (d: AppData = data) => {
  render(<CalendarTab data={d} onDaySelect={vi.fn()} onUpdateData={vi.fn()} onUpdateSession={vi.fn()} onDeleteSession={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /Voir l'année/ }));
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const dot = (date: string) => screen.getByTestId('bande').querySelector<HTMLElement>(`[data-day="${date}"]`)!;

describe('Calendrier : Mon année', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10)); });
  afterEach(() => vi.useRealTimers());

  it('la vue Mois garde Cardio, Prévu et Deload en légende, sans les séances', () => {
    render(<CalendarTab data={data} onDaySelect={vi.fn()} onUpdateData={vi.fn()} onUpdateSession={vi.fn()} onDeleteSession={vi.fn()} />);
    ['Cardio', 'Prévu', 'Deload'].forEach(t => expect(screen.getByText(t)).toBeInTheDocument());
    DEFAULT_APP_DATA.workoutTypes.forEach(w => expect(screen.queryByText(w.name)).not.toBeInTheDocument());
  });

  it('s’ouvre sur cette année : séances, jours, et jours passés', () => {
    open();
    expect(screen.getByText('séances en 2026').parentElement!.textContent).toBe("séances en 20263 jours d'entraînementsur 363 jours cette année");
    expect(dot('2026-12-28').dataset.trained).toBe('muscu');
    expect(dot('2026-12-26').dataset.trained).toBe('cardio');
    expect(screen.queryByText(/plus actif/)).not.toBeInTheDocument();
  });

  it('les flèches vont jusqu’à la première année, sans « sur X jours » pour une année finie', () => {
    open();
    expect(button('Année suivante')).toBeDisabled();
    fireEvent.click(button('Année précédente'));
    expect(screen.getByText('séance en 2025')).toBeInTheDocument();
    expect(screen.queryByText(/cette année/)).not.toBeInTheDocument();
    expect(button('Année précédente')).toBeDisabled();
  });

  it('Muscu et Cardio filtrent les points et les chiffres', () => {
    open();
    fireEvent.click(button('Cardio'));
    expect(screen.getByText('séance en 2026')).toBeInTheDocument();
    expect(dot('2026-12-28').dataset.trained).toBe('');
    fireEvent.click(button('Muscu'));
    expect(screen.getByText('séances en 2026').parentElement).toHaveTextContent('2 jours');
  });

  it('toucher un mois l’ouvre dans la vue Mois', () => {
    open();
    fireEvent.click(button('Ouvrir mai 2026'));
    expect(screen.getByRole('heading', { name: 'Calendrier' })).toBeInTheDocument();
    expect(screen.getByText('mai 2026')).toBeInTheDocument();
  });

  it('dézoomé sur l’année entière, toucher un mois zoome d’abord dessus', () => {
    open();
    fireEvent.click(button('Dézoomer'));
    fireEvent.click(button('Dézoomer'));
    expect(button('Dézoomer')).toBeDisabled();
    fireEvent.click(button('Zoomer sur mai 2026'));
    expect(button('Ouvrir mai 2026')).toBeInTheDocument();
    fireEvent.click(button('Zoomer'));
    expect(button('Zoomer')).toBeDisabled();
  });

  it('deux doigts qui s’écartent agrandissent les points', () => {
    open();
    const strip = screen.getByTestId('bande');
    const size = () => parseFloat((strip.parentElement as HTMLElement).style.getPropertyValue('--c'));
    const touches = (gap: number) => ({ touches: [{ clientX: 100, clientY: 0 }, { clientX: 100 + gap, clientY: 0 }] });
    fireEvent.touchStart(strip, touches(100));
    fireEvent.touchMove(strip, touches(50));
    expect(size()).toBe(11);
    fireEvent.touchMove(strip, touches(1000));
    expect(size()).toBe(32);
  });

  it('plein écran : toucher l’écran cache puis remontre les boutons ; Partager ouvre l’image Année', () => {
    open();
    fireEvent.click(button('Plein écran'));
    const full = screen.getByRole('dialog', { name: 'Mon année 2026' });
    expect(within(full).getByText('2 muscu')).toBeInTheDocument();
    expect(within(full).getByText('1 cardio')).toBeInTheDocument();
    const actions = within(full).getByText('Partager').parentElement!;
    fireEvent.click(full);
    expect(actions).toHaveClass('invisible');
    fireEvent.click(full);
    expect(actions).not.toHaveClass('invisible');
    fireEvent.click(within(full).getByText('Partager'));
    const share = screen.getByRole('dialog', { name: 'Partager mon année' });
    expect(within(share).getByLabelText('Image Année')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Partager mon année' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Mon année 2026' })).toBeInTheDocument();
  });

  it('couleurs d’un point : les deux moitié-moitié, deload en jaune, prévu en contour', () => {
    expect(dotStyle({ strength: 1, cardio: 1 }, false).background).toMatch(/--primary\).*--accent-blue\)/);
    expect(dotStyle({ strength: 1, cardio: 0, deload: true }, false).backgroundColor).toContain('--warning');
    expect(dotStyle({ strength: 0, cardio: 0, planned: 'cardio' }, true)).toMatchObject({ background: 'none', boxShadow: expect.stringContaining('--accent-blue') });
    expect(dotStyle(undefined, false)).toEqual({});
  });

  it('en mode Simple, pas de deload', () => {
    open({ ...data, experienceMode: 'simple' });
    expect(screen.queryByText('Deload')).not.toBeInTheDocument();
  });
});
