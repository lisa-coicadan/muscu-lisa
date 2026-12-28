import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import StatsTab from './StatsTab';
import { DEFAULT_APP_DATA, type CardioActivityType, type CardioSession } from '@/lib/types';

beforeAll(() => {
  Element.prototype.scrollTo ??= () => {};
  window.scrollTo = () => {};
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
const outing = (id: string, offset: number, km: number, min: number, activityType: CardioActivityType = 'Course à pied'): CardioSession =>
  ({ id, date: day(offset), activityType, distanceKm: km, durationMinutes: min });
const show = (cardioSessions: CardioSession[]) => {
  render(<StatsTab data={{ ...DEFAULT_APP_DATA, cardioSessions }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Cardio' }));
};
const bars = () => screen.getAllByRole('button', { name: / en .*(habitude|comparable)$/ });
const points = () => screen.getAllByRole('button', { name: /\/km$/ });
// 6:00 trois fois, puis 5:48 (plus vite), puis 6:20 (moins vite).
const RUNS = [outing('1', 20, 5, 30), outing('2', 16, 5, 30), outing('3', 12, 5, 30), outing('4', 8, 5, 29), outing('5', 2, 6, 38)];

describe('Cardio : distance et durée, liées à l\'allure', () => {
  it('le bout qui dépasse : vert plus vite, orange moins vite ; rien sans 3 sorties avant', () => {
    show(RUNS);
    expect(bars()).toHaveLength(5);
    expect(screen.getAllByTestId('plus-vite')).toHaveLength(1);
    expect(screen.getAllByTestId('moins-vite')).toHaveLength(1);
    expect(screen.getAllByTestId('barre-duree')).toHaveLength(2);
  });

  it('les points de l\'allure ont la couleur de leur barre, étoile comprise', () => {
    show(RUNS);
    const colors = points().map(b => b.querySelector('[data-dot]')?.getAttribute('data-dot'));
    expect(colors).toEqual(['--muted-foreground', '--muted-foreground', '--muted-foreground', '--success', '--warning'].map(v => `hsl(var(${v}))`));
  });

  it('toucher un graphique choisit la même sortie sur l\'autre, avec le détail en bas', () => {
    show(RUNS);
    expect(screen.getByText(/moins vite que d’habitude$/)).toBeInTheDocument();
    fireEvent.click(bars()[3]);
    expect(points().map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false', 'true', 'false']);
    expect(screen.getByText('12 s/km plus vite que d’habitude')).toBeInTheDocument();
    expect(screen.getByText('D’habitude').parentElement).toHaveTextContent('6min00/km3 sorties d’avant');
    fireEvent.click(points()[0]);
    expect(bars()[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('D’habitude').parentElement).toHaveTextContent('—il faut 3 sorties avant');
  });

  it('les sorties d\'avant la période comptent dans l\'habitude, sans être affichées', () => {
    show([outing('a', 60, 5, 30), outing('b', 55, 5, 30), outing('c', 50, 5, 30), outing('d', 1, 5, 29)]);
    expect(bars()).toHaveLength(1);
    expect(screen.getByText('12 s/km plus vite que d’habitude')).toBeInTheDocument();
  });

  it('les sports ne se mélangent pas', () => {
    show([...RUNS, outing('v', 5, 20, 50, 'Vélo')]);
    expect(bars()).toHaveLength(5);
    fireEvent.change(screen.getByLabelText('Activité'), { target: { value: 'Vélo' } });
    expect(bars()).toHaveLength(1);
    expect(screen.queryByText(/vite que d’habitude$/)).not.toBeInTheDocument();
  });
});
