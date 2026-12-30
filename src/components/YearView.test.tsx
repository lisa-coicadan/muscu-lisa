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
  fireEvent.click(screen.getByRole('button', { name: 'Année' }));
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

  it('s’ouvre sur cette année : le nombre de séances, sans les jours d’entraînement', () => {
    open();
    expect(screen.getByText('séances en 2026').parentElement!.textContent).toBe('3séances en 2026');
    expect(screen.queryByText(/jours/)).not.toBeInTheDocument();
    expect(dot('2026-12-28').dataset.trained).toBe('muscu');
    expect(dot('2026-12-26').dataset.trained).toBe('cardio');
    expect(screen.queryByText(/plus actif/)).not.toBeInTheDocument();
  });

  it('Mois et Année, à côté du titre, passent d’une vue à l’autre', () => {
    open();
    expect(screen.getByRole('heading', { name: 'Calendrier' })).toBeInTheDocument();
    expect(button('Année')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Mois')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button('Mois'));
    expect(button('Mois')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('bande')).not.toBeInTheDocument();
    expect(screen.getByText('décembre 2026')).toBeInTheDocument();
  });

  it('les flèches vont jusqu’à la première année', () => {
    open();
    expect(button('Année suivante')).toBeDisabled();
    fireEvent.click(button('Année précédente'));
    expect(screen.getByText('séance en 2025')).toBeInTheDocument();
    expect(button('Année précédente')).toBeDisabled();
  });

  it('Muscu et Cardio filtrent les points et les chiffres', () => {
    open();
    fireEvent.click(button('Cardio'));
    expect(screen.getByText('séance en 2026')).toBeInTheDocument();
    expect(dot('2026-12-28').dataset.trained).toBe('');
    fireEvent.click(button('Muscu'));
    expect(screen.getByText('séances en 2026').parentElement).toHaveTextContent('2séances');
  });

  it('les mois ne s’ouvrent pas ; celui en cours est d’une autre couleur, seulement cette année', () => {
    open();
    expect(screen.queryByRole('button', { name: /mai|déc/i })).not.toBeInTheDocument();
    expect(screen.getByText('Déc')).toHaveClass('text-primary');
    expect(screen.getByText('Mai')).not.toHaveClass('text-primary');
    fireEvent.click(button('Année précédente'));
    expect(screen.getByText('Déc')).not.toHaveClass('text-primary');
  });

  it('− va jusqu’à l’année entière, + jusqu’aux gros points', () => {
    open();
    fireEvent.click(button('Dézoomer'));
    fireEvent.click(button('Dézoomer'));
    expect(button('Dézoomer')).toBeDisabled();
    [1, 2, 3].forEach(() => fireEvent.click(button('Zoomer')));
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

  it('plein écran : toucher l’écran cache puis remontre les boutons ; Partager propose la bande et les 12 mois', () => {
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
    fireEvent.click(within(share).getByRole('button', { name: '12 mois' }));
    expect(within(share).getByRole('heading', { name: '12 mois' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Partager mon année' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Mon année 2026' })).toBeInTheDocument();
  });

  it('Partager, à côté du plein écran, ouvre directement les deux images et revient à l’année', () => {
    open();
    fireEvent.click(button('Partager'));
    const share = screen.getByRole('dialog', { name: 'Partager mon année' });
    expect(within(share).getByLabelText('Image Année')).toBeInTheDocument();
    expect(within(share).getByLabelText('Image 12 mois')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Mon année 2026' })).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('bande')).toBeInTheDocument();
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
